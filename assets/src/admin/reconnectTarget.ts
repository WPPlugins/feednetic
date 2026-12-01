/**
 * The account a "Reconnect" button was clicked for. It is kept in
 * sessionStorage for the OAuth round trip (the browser leaves for the relay
 * and comes back with a pages token), so the Facebook Pages picker can
 * preselect that account's Page. Expires after 30 minutes.
 */
const KEY = 'feednetic_reconnect';
const TTL_MS = 30 * 60 * 1000;

export interface ReconnectTarget {
	network: string;
	sourceId: number;
}

export function rememberReconnect( target: ReconnectTarget | null ): void {
	try {
		if ( target ) {
			window.sessionStorage.setItem(
				KEY,
				JSON.stringify( { ...target, at: Date.now() } )
			);
		} else {
			window.sessionStorage.removeItem( KEY );
		}
	} catch {
		// Storage unavailable: no preselection after the redirect.
	}
}

export function reconnectTarget(): ReconnectTarget | null {
	try {
		const raw = window.sessionStorage.getItem( KEY );
		if ( ! raw ) {
			return null;
		}
		const parsed = JSON.parse( raw ) as Partial<
			ReconnectTarget & { at: number }
		>;
		if (
			typeof parsed.sourceId !== 'number' ||
			typeof parsed.network !== 'string' ||
			Date.now() - Number( parsed.at ?? 0 ) > TTL_MS
		) {
			return null;
		}
		return { network: parsed.network, sourceId: parsed.sourceId };
	} catch {
		return null;
	}
}

/**
 * The ReconnectTarget for a "connect" target that names one account (from
 * its Reconnect button), or undefined for a plain "Connect account".
 * @param target
 */
export function reconnectOf(
	target: { network?: string; sourceId?: number } | null
): ReconnectTarget | undefined {
	return target && target.network && target.sourceId
		? { network: target.network, sourceId: target.sourceId }
		: undefined;
}
