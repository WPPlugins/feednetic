<?php

declare(strict_types=1);

namespace Feednetic\Core\Model;

final class FetchResult
{
    /** @var Post[] */
    public array $posts;
    public ?string $nextCursor;
    /** @var array<string,mixed> */
    public array $rateLimitHints;

    /**
     * True only when the adapter got a successful response that is the whole
     * list: it has no next page. The caller may then treat every stored post
     * that is not in $posts as removed on the network (zero posts = none
     * left). False (the default) when there may be more pages or the adapter
     * cannot tell: only posts inside the fetched date range are reconciled.
     */
    public bool $complete;

    /**
     * @param Post[]               $posts
     * @param array<string,mixed>  $rateLimitHints
     */
    public function __construct(array $posts, ?string $nextCursor, array $rateLimitHints = [], bool $complete = false)
    {
        $this->posts = $posts;
        $this->nextCursor = $nextCursor;
        $this->rateLimitHints = $rateLimitHints;
        $this->complete = $complete && $nextCursor === null;
    }
}
