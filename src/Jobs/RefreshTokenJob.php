<?php
/**
 * Job: refresh an expiring access token.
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
use Feednetic\Repository\SourceRepository;

/**
 * Calls the adapter's refreshToken(), stores the new encrypted token, and
 * reschedules the next refresh. On auth failure the source is marked expired.
 *
 * Registered on the feednetic/refresh_token action hook.
 */
final class RefreshTokenJob {

	/** @var SourceRepository */
	private $sourceRepo;

	/** @var Scheduler */
	private $scheduler;

	/** @var TokenEncryption */
	private $encryption;

	/** @var LoggerInterface */
	private $logger;

	public function __construct(
		SourceRepository $sourceRepo,
		Scheduler $scheduler,
		TokenEncryption $encryption,
		LoggerInterface $logger
	) {
		$this->sourceRepo = $sourceRepo;
		$this->scheduler  = $scheduler;
		$this->encryption = $encryption;
		$this->logger     = $logger;
	}

	/**
	 * Registers the WordPress action hook.
	 */
	public function register(): void {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- slash-namespaced hook per project convention
		add_action( 'feednetic/refresh_token', [ $this, 'handle' ] );
	}

	/**
	 * @param int $sourceId Source row primary key.
	 */
	public function handle( int $sourceId ): void {
		$source = $this->sourceRepo->findById( $sourceId );
		if ( null === $source ) {
			return;
		}

		// Instagram long-lived tokens must not be refreshed more than once per 24 hours.
		if ( 'instagram' === (string) $source['network'] ) {
			$meta = $this->decodeMeta( $source );
			if ( ! empty( $meta['token_refreshed_at'] ) ) {
				$secondsSinceRefresh = time() - (int) $meta['token_refreshed_at'];
				if ( $secondsSinceRefresh < 86400 ) {
					$this->logger->info(
						'Token refresh skipped: refreshed within last 24h',
						[
							'source_id'             => $sourceId,
							'token_refreshed_at'    => (int) $meta['token_refreshed_at'],
							'seconds_since_refresh' => $secondsSinceRefresh,
						]
					);
					return;
				}
			}
		}

		/** @var array<string,SourceAdapterInterface> $adapters */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$adapters = apply_filters( 'feednetic/adapters', [] );
		$adapter  = $adapters[ (string) $source['network'] ] ?? null;
		if ( ! $adapter instanceof SourceAdapterInterface ) {
			return;
		}

		$config = $this->buildConfig( $source );

		try {
			$token   = $adapter->refreshToken( $config );
			$updates = [
				'token_encrypted' => $this->encryption->encrypt( $token->value ),
				'status'          => 'active',
			];

			if ( null !== $token->expiresAt ) {
				$updates['token_expires_at'] = $token->expiresAt->format( 'Y-m-d H:i:s' );
				$this->scheduler->scheduleRefreshToken( $sourceId, $token->expiresAt );
			}

			$this->sourceRepo->update( $sourceId, $updates );
			$this->sourceRepo->updateMeta( $sourceId, [ 'token_refreshed_at' => time() ] );
			$this->sourceRepo->clearLastError( $sourceId );

			$this->logger->info( 'Token refreshed successfully', [ 'source_id' => $sourceId ] );
		} catch ( AuthExpiredException $e ) {
			$this->sourceRepo->updateStatus( $sourceId, 'expired', ErrorSanitizer::sanitize( $e->getMessage() ) );
			$this->scheduler->unscheduleFetchSource( $sourceId );
			$this->logger->error( 'Token refresh: auth expired', [ 'source_id' => $sourceId ] );
		} catch ( \Exception $e ) {
			$this->sourceRepo->updateStatus( $sourceId, 'error', ErrorSanitizer::sanitize( $e->getMessage() ) );
			$this->logger->error(
				'Token refresh failed',
				[
					'source_id' => $sourceId,
					'error'     => $e->getMessage(),
				]
			);
		}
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
				unset( $e ); // Malformed date; proceed with $expiresAt = null.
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
}
