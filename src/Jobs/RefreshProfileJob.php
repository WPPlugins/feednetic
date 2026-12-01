<?php
/**
 * Job: refresh profile data for one source.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Jobs;

defined( 'ABSPATH' ) || exit;

use Feednetic\Auth\TokenEncryption;
use Feednetic\Core\Adapter\SourceAdapterInterface;
use Feednetic\Core\Adapter\SourceConfig;
use Feednetic\Core\Contract\LoggerInterface;
use Feednetic\Core\Contract\ProfileFetcherInterface;
use Feednetic\Media\AvatarFile;
use Feednetic\Media\AvatarProcessor;
use Feednetic\Repository\SourceRepository;
use Feednetic\Repository\SourceStatsRepository;

/**
 * Fetches the profile (bio, follower count, avatar) from the network adapter
 * and stores it in the sources table. Throttled to at most once per 24 h per
 * source to stay within API rate limits.
 *
 * Registered on the feednetic/refresh_profile action hook.
 */
final class RefreshProfileJob {

	private const THROTTLE_SECONDS = 86400; // 24 h

	/** @var SourceRepository */
	private $sourceRepo;

	/** @var SourceStatsRepository */
	private $statsRepo;

	/** @var AvatarProcessor */
	private $avatarProcessor;

	/** @var TokenEncryption */
	private $encryption;

	/** @var LoggerInterface */
	private $logger;

	public function __construct(
		SourceRepository $sourceRepo,
		SourceStatsRepository $statsRepo,
		AvatarProcessor $avatarProcessor,
		TokenEncryption $encryption,
		LoggerInterface $logger
	) {
		$this->sourceRepo      = $sourceRepo;
		$this->statsRepo       = $statsRepo;
		$this->avatarProcessor = $avatarProcessor;
		$this->encryption      = $encryption;
		$this->logger          = $logger;
	}

	/**
	 * Registers the WordPress action hook.
	 */
	public function register(): void {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- slash-namespaced hook per project convention
		add_action( 'feednetic/refresh_profile', [ $this, 'handle' ] );
	}

	/**
	 * @param int $sourceId Source row primary key.
	 */
	public function handle( int $sourceId ): void {
		$source = $this->sourceRepo->findById( $sourceId );
		if ( null === $source || 'expired' === $source['status'] ) {
			return;
		}

		// Throttle: skip if profile was fetched within the last 24 h — unless
		// the stored avatar file is missing, which is downloaded again now.
		if ( ! empty( $source['profile_fetched_at'] ) && ! AvatarFile::isMissing( $source ) ) {
			try {
				$lastFetched = new \DateTimeImmutable( (string) $source['profile_fetched_at'], new \DateTimeZone( 'UTC' ) );
				if ( $lastFetched->getTimestamp() > time() - self::THROTTLE_SECONDS ) {
					return;
				}
			} catch ( \Exception $e ) {
				unset( $e );
			}
		}

		/** @var array<string,SourceAdapterInterface> $adapters */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$adapters = apply_filters( 'feednetic/adapters', [] );
		$adapter  = $adapters[ (string) $source['network'] ] ?? null;
		if ( ! $adapter instanceof ProfileFetcherInterface ) {
			return;
		}

		$config = $this->buildConfig( $source );

		try {
			$profile = $adapter->fetchProfile( $config );
		} catch ( \Exception $e ) {
			$this->logger->warning(
				'Profile fetch failed',
				[
					'source_id' => $sourceId,
					'error'     => $e->getMessage(),
				]
			);
			return;
		}

		$update = [
			'name'            => isset( $profile['name'] ) ? (string) $profile['name'] : null,
			'username'        => isset( $profile['username'] ) ? (string) $profile['username'] : null,
			'biography'       => isset( $profile['biography'] ) ? (string) $profile['biography'] : null,
			'profile_url'     => isset( $profile['profile_url'] ) ? (string) $profile['profile_url'] : null,
			'followers_count' => isset( $profile['followers_count'] ) ? (int) $profile['followers_count'] : null,
			'media_count'     => isset( $profile['media_count'] ) ? (int) $profile['media_count'] : null,
		];

		// Download and store the avatar locally; never expose the CDN URL.
		$avatarUrl = isset( $profile['profile_picture_url'] ) ? (string) $profile['profile_picture_url'] : null;
		if ( null !== $avatarUrl && '' !== $avatarUrl ) {
			$avatarPath = $this->avatarProcessor->process( $sourceId, $avatarUrl );
			if ( null !== $avatarPath ) {
				$update['avatar_path'] = $avatarPath;
			}
		}

		$this->sourceRepo->updateProfile( $sourceId, $update );

		// If the adapter signalled that biography is unavailable for this account,
		// persist that in meta so GET /sources can report can_biography correctly.
		if ( array_key_exists( 'can_biography', $profile ) ) {
			$this->sourceRepo->updateMeta( $sourceId, [ 'can_biography' => (bool) $profile['can_biography'] ] );
		}

		// Upsert today's stats row.
		$this->statsRepo->upsertToday(
			$sourceId,
			isset( $profile['followers_count'] ) ? (int) $profile['followers_count'] : null,
			isset( $profile['media_count'] ) ? (int) $profile['media_count'] : null
		);

		$this->logger->info(
			'Profile refreshed',
			[
				'source_id'       => $sourceId,
				'followers_count' => $update['followers_count'] ?? null,
			]
		);
	}

	/**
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
				unset( $e );
			}
		}

		$meta = [];
		if ( ! empty( $source['meta'] ) ) {
			$decoded = json_decode( (string) $source['meta'], true );
			$meta    = is_array( $decoded ) ? $decoded : [];
		}

		return new SourceConfig(
			(int) $source['id'],
			(string) $source['network'],
			(string) $source['external_id'],
			$token,
			$expiresAt,
			(string) $source['auth_type'],
			$meta,
			isset( $source['name'] ) ? (string) $source['name'] : null
		);
	}
}
