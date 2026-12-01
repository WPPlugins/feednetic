import { __ } from '@wordpress/i18n';

/**
 * The handle shown under an account's name, the same everywhere (accounts
 * table, feed editor, Facebook Page picker): "@username" only when the
 * account has a real username. Facebook gives a Page without a username its
 * numeric Page ID instead — that is never shown as a handle; such a Page
 * reads "Facebook Page". Other networks without a username show nothing.
 * Mirrors feednetic_header_handle() in templates/header.php.
 * @param account
 * @param account.username
 * @param account.network  Network slug ("facebook", "fake_facebook", "instagram", …).
 */
export function accountHandle( account: {
	username?: string | null;
	network?: string | null;
} ): string {
	const username = ( account.username ?? '' ).trim().replace( /^@/, '' );
	if ( username !== '' && ! /^\d+$/.test( username ) ) {
		return '@' + username;
	}
	return ( account.network ?? '' ).includes( 'facebook' )
		? __( 'Facebook Page', 'feednetic' )
		: '';
}
