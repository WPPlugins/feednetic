import { __, _n, _x, sprintf } from '@wordpress/i18n';

/**
 * DB timestamps are UTC "Y-m-d H:i:s"; parse them as UTC, not local time.
 * @param value
 */
export function parseUtc( value: string ): Date {
	return new Date(
		value.includes( 'T' ) ? value : value.replace( ' ', 'T' ) + 'Z'
	);
}

/** A UTC DB string ("Y-m-d H:i:s" or ISO), a Unix timestamp in seconds, or a Date. */
export type When = string | number | Date;

export function toDate( when: When ): Date {
	if ( when instanceof Date ) {
		return when;
	}
	return typeof when === 'number'
		? new Date( when * 1000 )
		: parseUtc( when );
}

const MINUTE = 60_000;
const DAY_MINUTES = 1440;

/**
 * "Oct 3" (this year) / "Oct 3, 2025" (other years), in the viewer's locale.
 * @param date
 * @param now
 */
export function formatShortDate(
	date: Date,
	now: number = Date.now()
): string {
	const sameYear = date.getFullYear() === new Date( now ).getFullYear();
	return date.toLocaleDateString( undefined, {
		month: 'short',
		day: 'numeric',
		...( sameYear ? {} : { year: 'numeric' } ),
	} );
}

/**
 * Past time: "just now", "12 min ago", "3 h ago", "1 day ago", "6 days ago";
 * more than 7 days back → a short date ("Oct 3").
 * Never shows 60+ minutes or 24+ hours.
 * @param when
 * @param now
 */
export function formatAgo( when: When, now: number = Date.now() ): string {
	const date = toDate( when );
	const min = Math.max( 0, Math.round( ( now - date.getTime() ) / MINUTE ) );
	if ( min < 1 ) {
		return __( 'just now', 'feednetic' );
	}
	if ( min < 60 ) {
		return sprintf(
			/* translators: %d: number of minutes */
			_n( '%d min ago', '%d min ago', min, 'feednetic' ),
			min
		);
	}
	const hours = Math.round( min / 60 );
	if ( hours < 24 ) {
		return sprintf(
			/* translators: %d: number of hours */
			_n( '%d h ago', '%d h ago', hours, 'feednetic' ),
			hours
		);
	}
	const days = Math.max( 1, Math.round( min / DAY_MINUTES ) );
	if ( days <= 7 ) {
		return sprintf(
			/* translators: %d: number of days */
			_n( '%d day ago', '%d days ago', days, 'feednetic' ),
			days
		);
	}
	return formatShortDate( date, now );
}

/**
 * Future time: "in 12 min", "in 3 h", "in 2 days"; more than 7 days ahead →
 * "on Nov 20". Anything due now or overdue reads "in 1 min".
 * Never shows 60+ minutes or 24+ hours.
 * @param when
 * @param now
 */
export function formatIn( when: When, now: number = Date.now() ): string {
	const date = toDate( when );
	const min = Math.max( 1, Math.round( ( date.getTime() - now ) / MINUTE ) );
	if ( min < 60 ) {
		return sprintf(
			/* translators: %d: number of minutes */
			_n( 'in %d min', 'in %d min', min, 'feednetic' ),
			min
		);
	}
	const hours = Math.round( min / 60 );
	if ( hours < 24 ) {
		return sprintf(
			/* translators: %d: number of hours */
			_n( 'in %d h', 'in %d h', hours, 'feednetic' ),
			hours
		);
	}
	const days = Math.max( 1, Math.round( min / DAY_MINUTES ) );
	if ( days <= 7 ) {
		return sprintf(
			/* translators: %d: number of days */
			_n( 'in %d day', 'in %d days', days, 'feednetic' ),
			days
		);
	}
	return sprintf(
		/* translators: %s: a future date, e.g. "Nov 20" */
		_x( 'on %s', 'future date', 'feednetic' ),
		formatShortDate( date, now )
	);
}

/**
 * "38 MB" / "1.2 GB" / "< 1 MB".
 * @param bytes
 */
export function formatMegabytes( bytes: number ): string {
	const mb = bytes / ( 1024 * 1024 );
	if ( mb < 1 ) {
		return __( '< 1 MB', 'feednetic' );
	}
	if ( mb >= 1024 ) {
		return sprintf(
			/* translators: %s: size in gigabytes */
			__( '%s GB', 'feednetic' ),
			( mb / 1024 ).toFixed( 1 )
		);
	}
	return sprintf(
		/* translators: %d: size in megabytes */
		__( '%d MB', 'feednetic' ),
		Math.round( mb )
	);
}
