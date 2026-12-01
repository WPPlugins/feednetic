<?php
/**
 * Contract for OAuth/token auth providers.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Auth;

defined( 'ABSPATH' ) || exit;

use Feednetic\Core\Adapter\SourceConfig;
use Feednetic\Core\Model\Token;

/**
 * Abstracts how the plugin obtains and refreshes access tokens.
 *
 * Accounts are connected only through Feednetic's hosted OAuth relay
 * (RelayAuthProvider); the plugin never sees Meta app secrets.
 *
 * Implementing behind this interface means the relay contract can evolve without
 * touching adapters, jobs, or rendering code.
 */
interface AuthProviderInterface {

	/**
	 * Returns the auth provider type slug ('relay').
	 */
	public function type(): string;

	/**
	 * Builds the URL to redirect the admin to in order to start the OAuth flow.
	 *
	 * Implementations must create a short-lived state transient before returning so
	 * that handleCallback() can verify the response is not forged.
	 *
	 * @param string $network   Network slug, e.g. 'instagram'.
	 * @param string $returnUrl The callback URL the relay or network should redirect to.
	 */
	public function getConnectUrl( string $network, string $returnUrl ): string;

	/**
	 * Processes the OAuth callback and returns a ready-to-persist ConnectedSource.
	 *
	 * Must only accept a payload received over an authenticated channel (for the
	 * relay: verified HTTPS) and validate it before returning.
	 *
	 * @param array<string,string> $params Raw GET/POST parameters from the callback request.
	 * @throws \RuntimeException On invalid state, an insecure or failed exchange, or a malformed payload.
	 */
	public function handleCallback( array $params ): ConnectedSource;

	/**
	 * Refreshes the access token for a source.
	 *
	 * When a refresh requires the app secret, this calls the relay's refresh
	 * endpoint; the secret stays on the relay.
	 *
	 * @throws \Feednetic\Core\Exception\AuthExpiredException If the token cannot be refreshed.
	 */
	public function refreshToken( SourceConfig $config ): Token;
}
