<?php
/**
 * Job: fetch posts for one source.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Jobs;

defined( 'ABSPATH' ) || exit;

use Feednetic\Auth\TokenEncryption;
use Feednetic\Core\Adapter\SourceAdapterInterface;
use Feednetic\ErrorSanitizer;
use Feednetic\Core\Adapter\SourceConfig;
use Feednetic\Core\Contract\LoggerInterface;
use Feednetic\Core\Exception\AuthExpiredException;
use Feednetic\Core\Exception\RateLimitedException;
use Feednetic\Media\AvatarFile;
use Feednetic\Repository\FeedRepository;
use Feednetic\Repository\MediaRepository;
use Feednetic\Repository\PostRepository;
use Feednetic\Repository\SourceRepository;

/**
 * Calls the network adapter, upserts posts, syncs media, and handles errors.
 *
 * Registered on the feednetic/fetch_source action hook.
 * Action Scheduler passes 'source_id' arg as the first positional parameter.
 */
final class FetchSourceJob {

	/** @var SourceRepository */
	private $sourceRepo;

	/** @var PostRepository */
	private $postRepo;

	/** @var MediaRepository */
	private $mediaRepo;

	/** @var FeedRepository */
	private $feedRepo;

	/** @var Scheduler */
	private $scheduler;

	/** @var TokenEncryption */
	private $encryption;

	/** @var LoggerInterface */
	private $logger;

	public function __construct(
		SourceRepository $sourceRepo,
		PostRepository $postRepo,
		MediaRepository $mediaRepo,
		FeedRepository $feedRepo,
		Scheduler $scheduler,
		TokenEncryption $encryption,
		LoggerInterface $logger
	) {
		$this->sourceRepo = $sourceRepo;
		$this->postRepo   = $postRepo;
		$this->mediaRepo  = $mediaRepo;
		$this->feedRepo   = $feedRepo;
		$this->scheduler  = $scheduler;
		$this->encryption = $encryption;
		$this->logger     = $logger;
	}

	/**
	 * Registers the WordPress action hook.
	 */
	public function register(): void {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- slash-namespaced hook per project convention
		add_action( 'feednetic/fetch_source', [ $this, 'handle' ] );
	}

	/**
	 * Handles one execution of the job.
	 *
	 * @param int $sourceId Source row primary key.
	 */
	public function handle( int $sourceId ): void {
		$source = $this->sourceRepo->findById( $sourceId );
		if ( null === $source || 'expired' === $source['status'] ) {
			return;
		}

		// Skip if we're inside a rate-limit backoff window.
		$meta = $this->decodeMeta( $source );
		if ( ! empty( $meta['next_fetch_at'] ) && (int) $meta['next_fetch_at'] > time() ) {
			$this->logger->info(
				'Skipping fetch: rate limit window active',
				[
					'source_id'     => $sourceId,
					'next_fetch_at' => (int) $meta['next_fetch_at'],
				]
			);
			return;
		}

		/** @var array<string,SourceAdapterInterface> $adapters */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$adapters = apply_filters( 'feednetic/adapters', [] );
		$adapter  = $adapters[ (string) $source['network'] ] ?? null;
		if ( ! $adapter instanceof SourceAdapterInterface ) {
			$this->logger->warning( 'No adapter for network', [ 'network' => $source['network'] ] );
			return;
		}

		$config = $this->buildConfig( $source );

		try {
			$result = $adapter->fetch( $config, null, 50 );

			$fetchedIds  = [];
			$windowStart = PHP_INT_MAX;
			$windowEnd   = 0;
			$anyInserted = false;

			foreach ( $result->posts as $post ) {
				$postId = $this->postRepo->upsert( $sourceId, 'timeline', $post );

				if ( $this->postRepo->wasLastUpsertInsert() ) {
					$anyInserted = true;
				}

				$fetchedIds[] = $post->externalId;
				$ts           = $post->publishedAt->getTimestamp();
				if ( $ts < $windowStart ) {
					$windowStart = $ts;
				}
				if ( $ts > $windowEnd ) {
					$windowEnd = $ts;
				}

				if ( ! empty( $post->media ) ) {
					$this->mediaRepo->syncForPost( $postId, $post->media );
					if ( ! empty( $this->mediaRepo->findPendingByPostId( $postId ) ) ) {
						$this->scheduler->enqueueProcessMedia( $postId );
					}
				}
			}

			// Reconcile: remove stored posts that the network no longer returns.
			// A complete response (the adapter got the whole list: no next
			// page) covers every stored post, older ones included; zero posts
			// then means the account has none. Otherwise only the date range
			// the response covers can be compared. Errors, rate limits and
			// auth failures throw before this point and remove nothing.
			$removed = [];
			if ( $result->complete ) {
				$removed = $this->postRepo->findIdsNotFetched( $sourceId, 'timeline', $fetchedIds );
			} elseif ( ! empty( $fetchedIds ) && $windowStart <= $windowEnd ) {
				$removed = $this->postRepo->findIdsNotFetched( $sourceId, 'timeline', $fetchedIds, $windowStart, $windowEnd );
			}
			$deleted = $this->removePosts( $sourceId, $removed );

			$this->sourceRepo->updateLastFetched( $sourceId );
			$this->scheduler->alignAfterFetch( $sourceId );

			// Self-heal: the stored avatar file is gone (e.g. removed from the
			// uploads folder) — a profile refresh downloads it again.
			if ( AvatarFile::isMissing( $source ) ) {
				$this->scheduler->enqueueRefreshProfileNow( $sourceId );
			}

			// Only fire cache-purge when the feed's content actually changed.
			if ( $anyInserted || $deleted > 0 ) {
				foreach ( $this->feedRepo->findBySourceId( $sourceId ) as $feed ) {
					// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
					do_action( 'feednetic/feed_updated', (int) $feed['id'] );
				}
			}

			$this->sourceRepo->clearLastError( $sourceId );

			// Clear any stored rate-limit marker.
			if ( ! empty( $meta['next_fetch_at'] ) ) {
				$this->sourceRepo->updateMeta( $sourceId, [ 'next_fetch_at' => null ] );
			}

			if ( 'active' !== (string) $source['status'] ) {
				$this->sourceRepo->updateStatus( $sourceId, 'active' );
			}
		} catch ( AuthExpiredException $e ) {
			$this->sourceRepo->updateStatus( $sourceId, 'expired', ErrorSanitizer::sanitize( $e->getMessage() ) );
			$this->scheduler->unscheduleFetchSource( $sourceId );
			$this->notifyAuthExpired( $sourceId, $source );
		} catch ( RateLimitedException $e ) {
			$retryAfter  = $e->getRetryAfterSeconds();
			$nextFetchAt = time() + ( $retryAfter > 0 ? $retryAfter : 3600 );
			$this->sourceRepo->updateMeta( $sourceId, [ 'next_fetch_at' => $nextFetchAt ] );
			$this->logger->warning(
				'Rate limited; will retry on next scheduled run',
				[
					'source_id'     => $sourceId,
					'retry_after'   => $retryAfter,
					'next_fetch_at' => $nextFetchAt,
				]
			);
		} catch ( \Exception $e ) {
			$this->sourceRepo->updateStatus( $sourceId, 'error', ErrorSanitizer::sanitize( $e->getMessage() ) );
			$this->logger->error(
				'Fetch failed',
				[
					'source_id' => $sourceId,
					'error'     => $e->getMessage(),
				]
			);
		}
	}

	/**
	 * Deletes posts removed on the network. Before the rows go,
	 * feednetic/before_posts_delete lets listeners remove what is tied to
	 * them: the local media files (FileCleanup) and add-on data such as
	 * per-feed hide / pin overrides.
	 *
	 * @param int[] $postIds Post row ids.
	 */
	private function removePosts( int $sourceId, array $postIds ): int {
		if ( empty( $postIds ) ) {
			return 0;
		}
		/**
		 * Fires before posts removed on the network are deleted.
		 *
		 * @param int[] $postIds  Post row ids.
		 * @param int   $sourceId Source row id.
		 */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		do_action( 'feednetic/before_posts_delete', $postIds, $sourceId );
		return $this->postRepo->deleteByIds( $postIds );
	}

	/**
	 * Builds a SourceConfig from a raw DB row, decrypting the access token.
	 *
	 * @param array<string,mixed> $source
	 */
	private function buildConfig( array $source ): SourceConfig {
		$token = '';
		if ( ! empty( $source['token_encrypted'] ) ) {
			$token = $this->encryption->decrypt( (string) $source['token_encrypted'] ) ?? '';
		}

		$expiresAt = null;
		if ( ! empty( $source['token_expires_at'] ) ) {
			try {
				$expiresAt = new \DateTimeImmutable(
					(string) $source['token_expires_at'],
					new \DateTimeZone( 'UTC' )
				);
			} catch ( \Exception $e ) {
				unset( $e ); // Malformed date; proceed with $expiresAt = null.
			}
		}

		return new SourceConfig(
			(int) $source['id'],
			(string) $source['network'],
			(string) $source['external_id'],
			$token,
			$expiresAt,
			(string) $source['auth_type'],
			$this->decodeMeta( $source ),
			isset( $source['name'] ) ? (string) $source['name'] : null
		);
	}

	/**
	 * @param array<string,mixed> $source
	 * @return array<string,mixed>
	 */
	private function decodeMeta( array $source ): array {
		if ( empty( $source['meta'] ) ) {
			return [];
		}
		$decoded = json_decode( (string) $source['meta'], true );
		return is_array( $decoded ) ? $decoded : [];
	}

	/**
	 * Sends a one-time admin email when authentication expires on a source.
	 *
	 * @param array<string,mixed> $source
	 */
	private function notifyAuthExpired( int $sourceId, array $source ): void {
		$optionKey = 'feednetic_auth_notified_' . $sourceId;
		if ( get_option( $optionKey ) ) {
			return;
		}
		update_option( $optionKey, '1', false );

		$adminEmail = (string) get_option( 'admin_email' );
		$name       = ! empty( $source['name'] ) ? (string) $source['name'] : "Source #{$sourceId}";
		$siteName   = (string) get_bloginfo( 'name' );

		wp_mail(
			$adminEmail,
			// translators: 1: site name, 2: source name.
			sprintf( '[%s] Feednetic: Re-connect required for %s', $siteName, $name ),
			sprintf(
				'The connection to %s (%s) has expired and posts are no longer being fetched.' . "\n\n" .
				'Please re-connect this account in the Feednetic admin panel.' . "\n\n" .
				'Your existing posts continue to display on your site.',
				esc_html( $name ),
				esc_html( (string) $source['network'] )
			)
		);
	}
}
