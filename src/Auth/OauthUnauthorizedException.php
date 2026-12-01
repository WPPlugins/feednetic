<?php
/**
 * The OAuth callback reached WordPress without the admin who started it.
 *
 * @package Feednetic
 */

declare(strict_types=1);

namespace Feednetic\Auth;

defined( 'ABSPATH' ) || exit;

/**
 * Thrown before anything is consumed when the callback request is not made by
 * a logged-in user with manage_options who also started this connect attempt.
 */
final class OauthUnauthorizedException extends \RuntimeException {
}
