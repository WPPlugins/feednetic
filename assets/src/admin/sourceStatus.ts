/**
 * One status mapping for every place that shows an account's status:
 * Dashboard Accounts card, Connected Accounts, dashboard alerts, feed editor
 * and the account picker. Label, colour and action always come from here.
 *
 * | ui_status  | Label      | Tone   | Action    | Detail             |
 * |------------|------------|--------|-----------|--------------------|
 * | active     | Active     | green  | —         |                    |
 * | retrying   | Retrying   | amber  | —         | "Next try in 12 min" |
 * | sync_issue | Sync issue | amber  | Retry now |                    |
 * | expired    | Disconnected | red  | Reconnect |                    |
 *
 * Rate limits: a healthy account that hits a rate limit stays **Active**.
 * FetchSourceJob stores the backoff in meta.next_fetch_at and skips fetches
 * until then, but leaves status = active, and posts keep showing. "Retrying"
 * only applies to an account that was already failing (status = error) and
 * has a future next_fetch_at. This is intended: a temporary rate limit is not
 * something the site owner needs to see or act on.
 */
import { __, sprintf } from '@wordpress/i18n';
import { formatIn, type When } from './time';
import type { Source } from './types';

export type SourceUiStatus = Source[ 'ui_status' ];
export type SourcePillVariant = 'success' | 'warning' | 'danger' | 'neutral';
export type SourceStatusTone = 'green' | 'amber' | 'red';
export type SourceStatusAction = 'reconnect' | 'retry' | null;

export interface SourceStatusView {
	status: SourceUiStatus;
	label: string;
	tone: SourceStatusTone;
	variant: SourcePillVariant;
	action: SourceStatusAction;
	/** Button text for the action, or null when there is none. */
	actionLabel: string | null;
	/** Secondary text, e.g. "Next try in 12 min" while retrying. */
	detail: string | null;
}

const TONE: Record< SourceUiStatus, SourceStatusTone > = {
	active: 'green',
	retrying: 'amber',
	sync_issue: 'amber',
	expired: 'red',
};

const VARIANT: Record< SourceStatusTone, SourcePillVariant > = {
	green: 'success',
	amber: 'warning',
	red: 'danger',
};

const ACTION: Record< SourceUiStatus, SourceStatusAction > = {
	active: null,
	retrying: null,
	sync_issue: 'retry',
	expired: 'reconnect',
};

export function sourceStatusLabel( status: SourceUiStatus ): string {
	switch ( status ) {
		case 'retrying':
			return __( 'Retrying', 'feednetic' );
		case 'sync_issue':
			return __( 'Sync issue', 'feednetic' );
		case 'expired':
			return __( 'Disconnected', 'feednetic' );
		default:
			return __( 'Active', 'feednetic' );
	}
}

export function sourceActionLabel( action: SourceStatusAction ): string | null {
	if ( action === 'retry' ) {
		return __( 'Retry now', 'feednetic' );
	}
	if ( action === 'reconnect' ) {
		return __( 'Reconnect', 'feednetic' );
	}
	return null;
}

/**
 * Status view for an account.
 * @param source               Anything carrying ui_status (+ next_fetch_at while retrying).
 * @param source.ui_status
 * @param source.next_fetch_at
 * @param now                  Current time in ms (tests).
 */
export function sourceStatus(
	source: { ui_status: SourceUiStatus; next_fetch_at?: When | null },
	now: number = Date.now()
): SourceStatusView {
	const status: SourceUiStatus = TONE[ source.ui_status ]
		? source.ui_status
		: 'active';
	const tone = TONE[ status ];
	const action = ACTION[ status ];
	const detail =
		status === 'retrying' &&
		source.next_fetch_at !== null &&
		source.next_fetch_at !== undefined
			? sprintf(
					/* translators: %s: relative time, e.g. "in 12 min", "on Nov 20" */
					__( 'Next try %s', 'feednetic' ),
					formatIn( source.next_fetch_at, now )
				)
			: null;
	return {
		status,
		label: sourceStatusLabel( status ),
		tone,
		variant: VARIANT[ tone ],
		action,
		actionLabel: sourceActionLabel( action ),
		detail,
	};
}
