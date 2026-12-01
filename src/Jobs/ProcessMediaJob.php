<?php
/**
 * Job: download and resize media for one post.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Jobs;

defined( 'ABSPATH' ) || exit;

use Feednetic\Core\Contract\LoggerInterface;
use Feednetic\Media\MediaProcessor;
use Feednetic\Repository\MediaRepository;
use Feednetic\Repository\PostRepository;

/**
 * Processes pending media rows for a post.
 *
 * The actual download and resize logic is implemented in Step 5 (Media pipeline).
 * This class provides the retry scaffolding: attempts are incremented on failure;
 * rows that reach MAX_ATTEMPTS are marked failed and skipped on future runs.
 *
 * Registered on the feednetic/process_media action hook.
 */
final class ProcessMediaJob {

	private const MAX_ATTEMPTS = 3;

	/** @var MediaRepository */
	private $mediaRepo;

	/** @var PostRepository */
	private $postRepo;

	/** @var MediaProcessor */
	private $processor;

	/** @var LoggerInterface */
	private $logger;

	public function __construct(
		MediaRepository $mediaRepo,
		PostRepository $postRepo,
		MediaProcessor $processor,
		LoggerInterface $logger
	) {
		$this->mediaRepo = $mediaRepo;
		$this->postRepo  = $postRepo;
		$this->processor = $processor;
		$this->logger    = $logger;
	}

	/**
	 * Registers the WordPress action hook.
	 */
	public function register(): void {
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- slash-namespaced hook per project convention
		add_action( 'feednetic/process_media', [ $this, 'handle' ] );
	}

	/**
	 * @param int $postId Post row primary key.
	 */
	public function handle( int $postId ): void {
		foreach ( $this->mediaRepo->findPendingByPostId( $postId ) as $item ) {
			$id       = (int) $item['id'];
			$attempts = (int) $item['attempts'];

			if ( $attempts >= self::MAX_ATTEMPTS ) {
				$this->mediaRepo->markFailed( $id );
				$this->logger->warning( 'Media item exceeded max attempts; marking failed', [ 'media_id' => $id ] );
				continue;
			}

			try {
				$this->downloadAndStore( $postId, $item );
			} catch ( \Throwable $e ) {
				$this->mediaRepo->incrementAttempts( $id );
				$this->logger->error(
					'Media processing failed',
					[
						'media_id' => $id,
						'attempt'  => $attempts + 1,
						'error'    => $e->getMessage(),
					]
				);
			}
		}
	}

	/**
	 * Downloads the original, resizes to 320/640/1080, converts to WebP, and stores variants.
	 *
	 * @param int                 $postId Post row primary key.
	 * @param array<string,mixed> $item   Media row.
	 * @throws \RuntimeException If the post row no longer exists.
	 */
	private function downloadAndStore( int $postId, array $item ): void {
		$post = $this->postRepo->findById( $postId );
		if ( null === $post ) {
			$errMsg = "Post {$postId} not found";
			// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped
			throw new \RuntimeException( $errMsg );
		}
		$this->processor->process( (int) $post['source_id'], (int) $item['id'], (string) $item['original_url'] );
	}
}
