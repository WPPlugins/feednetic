<?php
/**
 * Action Scheduler job dispatcher.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Jobs;

defined( 'ABSPATH' ) || exit;

/**
 * Central point for enqueuing and scheduling all Feednetic background jobs.
 * All methods are idempotent: calling them when a job is already pending is a no-op.
 */
final class Scheduler {

	/** Action Scheduler group shared by all Feednetic jobs. */
	public const GROUP = 'feednetic';

	/** Hook names — must match the add_action() calls in each job handler. */
	public const HOOK_FETCH           = 'feednetic/fetch_source';
	public const HOOK_MEDIA           = 'feednetic/process_media';
	public const HOOK_REFRESH         = 'feednetic/refresh_token';
	public const HOOK_CLEANUP         = 'feednetic/cleanup';
	public const HOOK_REFRESH_PROFILE = 'feednetic/refresh_profile';

	/** Default recurring fetch interval in seconds (1 hour). */
	public const FETCH_INTERVAL = 3600;

	/** Effective fetch interval the existing recurring fetches were last aligned to. */
	public const OPTION_APPLIED_INTERVAL = 'feednetic_fetch_interval_applied';

	/**
	 * Schedules the recurring hourly fetch for a source.
	 * No-op if already scheduled.
	 */
	public function scheduleFetchSource( int $sourceId ): void {
		if ( $this->isScheduled( self::HOOK_FETCH, [ 'source_id' => $sourceId ] ) ) {
			return;
		}
		as_schedule_recurring_action(
			time(),
			\Feednetic\Limits::effectiveFetchInterval(),
			self::HOOK_FETCH,
			[ 'source_id' => $sourceId ],
			self::GROUP
		);
	}

	/**
	 * Cancels all pending/scheduled fetch actions for a source.
	 * Called when a source expires or is deleted.
	 */
	public function unscheduleFetchSource( int $sourceId ): void {
		as_unschedule_all_actions( self::HOOK_FETCH, [ 'source_id' => $sourceId ], self::GROUP );
	}

	/**
	 * Cancels the existing recurring fetch for a source and schedules a new one
	 * at the given interval. Used when the global fetch_interval setting changes.
	 */
	public function rescheduleFetchSource( int $sourceId, int $interval ): void {
		$interval = max( \Feednetic\Limits::minFetchInterval(), $interval );
		as_unschedule_all_actions( self::HOOK_FETCH, [ 'source_id' => $sourceId ], self::GROUP );
		as_schedule_recurring_action(
			time() + $interval,
			$interval,
			self::HOOK_FETCH,
			[ 'source_id' => $sourceId ],
			self::GROUP
		);
	}

	/**
	 * Re-aligns existing schedules when the effective interval changed since the
	 * last run (settings changed, or a schedule left from an older version).
	 * Cheap no-op otherwise; safe to call on every request.
	 */
	public function maybeReconcileFetchSchedules(): void {
		if ( (int) get_option( self::OPTION_APPLIED_INTERVAL, 0 ) === \Feednetic\Limits::effectiveFetchInterval() ) {
			return;
		}
		$this->reconcileFetchSchedules();
	}

	/**
	 * Reschedules every pending recurring fetch whose recurrence differs from
	 * Limits::effectiveFetchInterval() (e.g. a schedule left by an older version)
	 * and records the interval that was applied.
	 *
	 * @return int Number of sources rescheduled.
	 */
	public function reconcileFetchSchedules(): int {
		$target  = \Feednetic\Limits::effectiveFetchInterval();
		$actions = as_get_scheduled_actions(
			[
				'hook'     => self::HOOK_FETCH,
				'group'    => self::GROUP,
				'status'   => \ActionScheduler_Store::STATUS_PENDING,
				'per_page' => -1,
			],
			'objects'
		);

		$seen        = [];
		$rescheduled = 0;
		foreach ( $actions as $action ) {
			$schedule = $action->get_schedule();
			if ( ! $schedule->is_recurring() ) {
				continue; // One-off "fetch now" actions keep their time.
			}
			$args     = $action->get_args();
			$sourceId = (int) ( $args['source_id'] ?? 0 );
			if ( $sourceId <= 0 || isset( $seen[ $sourceId ] ) ) {
				continue;
			}
			$seen[ $sourceId ] = true;

			$current = method_exists( $schedule, 'get_recurrence' ) ? $schedule->get_recurrence() : null;
			if ( is_numeric( $current ) && (int) $current === $target ) {
				continue;
			}
			$this->rescheduleFetchSource( $sourceId, $target );
			++$rescheduled;
		}

		update_option( self::OPTION_APPLIED_INTERVAL, $target, false );
		return $rescheduled;
	}

	/**
	 * Next run of the source's recurring sync job (the scheduled sync only:
	 * no retry time, no one-off "Sync now"), or null when none is scheduled.
	 */
	public function nextScheduledSync( int $sourceId ): ?int {
		$next = null;
		foreach ( as_get_scheduled_actions(
			[
				'hook'     => self::HOOK_FETCH,
				'args'     => [ 'source_id' => $sourceId ],
				'group'    => self::GROUP,
				'status'   => \ActionScheduler_Store::STATUS_PENDING,
				'per_page' => 10,
			],
			'objects'
		) as $action ) {
			$schedule = $action->get_schedule();
			if ( ! $schedule->is_recurring() ) {
				continue;
			}
			$date = $schedule->get_date();
			$ts   = $date instanceof \DateTime ? $date->getTimestamp() : null;
			if ( null !== $ts && ( null === $next || $ts < $next ) ) {
				$next = $ts;
			}
		}
		return $next;
	}

	/**
	 * After a successful fetch outside the recurring slot (e.g. "Sync now" or
	 * the fetch on connect), moves the recurring sync to one interval from
	 * now, so the next sync is always one interval after the last one and no
	 * extra API call follows a manual sync. A run of the recurring job itself
	 * is already one interval away: no change.
	 */
	public function alignAfterFetch( int $sourceId ): void {
		$interval = \Feednetic\Limits::effectiveFetchInterval();
		$next     = $this->nextScheduledSync( $sourceId );
		if ( null !== $next && $next < time() + $interval - 60 ) {
			$this->rescheduleFetchSource( $sourceId, $interval );
		}
	}

	/**
	 * Immediately queues a one-off fetch for a source.
	 * No-op if a pending fetch already exists for this source.
	 */
	public function enqueueFetchNow( int $sourceId ): void {
		if ( $this->isScheduled( self::HOOK_FETCH, [ 'source_id' => $sourceId ] ) ) {
			return;
		}
		as_enqueue_async_action( self::HOOK_FETCH, [ 'source_id' => $sourceId ], self::GROUP );
	}

	/**
	 * Queues a media-processing job for a post.
	 * No-op if a pending job already exists for this post.
	 */
	public function enqueueProcessMedia( int $postId ): void {
		if ( $this->isScheduled( self::HOOK_MEDIA, [ 'post_id' => $postId ] ) ) {
			return;
		}
		as_enqueue_async_action( self::HOOK_MEDIA, [ 'post_id' => $postId ], self::GROUP );
	}

	/**
	 * Schedules (or reschedules) a single token-refresh action ~7 days before expiry.
	 */
	public function scheduleRefreshToken( int $sourceId, \DateTimeImmutable $expiresAt ): void {
		as_unschedule_all_actions( self::HOOK_REFRESH, [ 'source_id' => $sourceId ], self::GROUP );

		$at = $expiresAt->getTimestamp() - ( 7 * 86400 );
		if ( $at <= time() ) {
			$at = time() + self::FETCH_INTERVAL;
		}

		as_schedule_single_action( $at, self::HOOK_REFRESH, [ 'source_id' => $sourceId ], self::GROUP );
	}

	/**
	 * Schedules the token refresh only when none is pending (cheap; safe on
	 * every request). Use scheduleRefreshToken() to replace an existing one.
	 */
	public function ensureRefreshToken( int $sourceId, \DateTimeImmutable $expiresAt ): void {
		if ( $this->isScheduled( self::HOOK_REFRESH, [ 'source_id' => $sourceId ] ) ) {
			return;
		}
		$this->scheduleRefreshToken( $sourceId, $expiresAt );
	}

	/**
	 * Immediately queues a profile-refresh job for a source.
	 * No-op if a pending job already exists for this source.
	 */
	public function enqueueRefreshProfileNow( int $sourceId ): void {
		if ( $this->isScheduled( self::HOOK_REFRESH_PROFILE, [ 'source_id' => $sourceId ] ) ) {
			return;
		}
		as_enqueue_async_action( self::HOOK_REFRESH_PROFILE, [ 'source_id' => $sourceId ], self::GROUP );
	}

	/**
	 * Schedules the daily cleanup job if not already scheduled.
	 */
	public function scheduleCleanup(): void {
		if ( $this->isScheduled( self::HOOK_CLEANUP, [] ) ) {
			return;
		}
		as_schedule_recurring_action(
			time() + 86400,
			86400,
			self::HOOK_CLEANUP,
			[],
			self::GROUP
		);
	}

	/**
	 * Returns true when a future occurrence of the action is already scheduled.
	 *
	 * @param array<mixed> $args
	 */
	private function isScheduled( string $hook, array $args ): bool {
		return false !== as_next_scheduled_action( $hook, $args, self::GROUP );
	}
}
