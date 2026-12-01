<?php

declare(strict_types=1);

namespace Feednetic\Core\Contract;

use Feednetic\Core\Adapter\SourceConfig;
use Feednetic\Core\Model\Token;

/**
 * Optional interface for adapters that can fetch account profile info
 * (identity, avatar, follower counts) used by the profile refresh job.
 */
interface ProfileFetcherInterface
{
    /**
     * Calls the network's profile endpoint (/me or equivalent) to validate the token
     * and retrieve account identity. Returns at minimum:
     *   external_id (string), name (string), username (string), avatar_url (?string)
     *
     * @param  SourceConfig        $config A temporary SourceConfig with the token to validate.
     * @return array<string, mixed>        Associative array of profile fields.
     * @throws \RuntimeException           On API failure or invalid/expired token.
     */
    public function fetchProfile(SourceConfig $config): array;
}
