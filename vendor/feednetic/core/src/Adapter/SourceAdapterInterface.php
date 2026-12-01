<?php

declare(strict_types=1);

namespace Feednetic\Core\Adapter;

use Feednetic\Core\Model\FetchResult;
use Feednetic\Core\Model\Token;

interface SourceAdapterInterface
{
    /**
     * Network slug, e.g. "instagram".
     */
    public function network(): string;

    /**
     * Fetch posts newer than $cursor, or the latest page when null.
     *
     * Must not throw on empty results.
     *
     * @throws \Feednetic\Core\Exception\AuthExpiredException
     * @throws \Feednetic\Core\Exception\RateLimitedException
     * @throws \Feednetic\Core\Exception\ApiException
     */
    public function fetch(SourceConfig $source, ?string $cursor, int $limit): FetchResult;

    /**
     * Refresh a token that is close to expiry. Returns the new Token.
     *
     * @throws \Feednetic\Core\Exception\AuthExpiredException
     * @throws \Feednetic\Core\Exception\ApiException
     */
    public function refreshToken(SourceConfig $source): Token;

    /**
     * Capabilities of this adapter, e.g. ['timeline', 'video', 'carousel', 'metrics.likes'].
     *
     * @return string[]
     */
    public function capabilities(): array;
}
