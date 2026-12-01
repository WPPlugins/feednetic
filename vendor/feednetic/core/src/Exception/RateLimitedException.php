<?php

declare(strict_types=1);

namespace Feednetic\Core\Exception;

class RateLimitedException extends ApiException
{
    private int $retryAfterSeconds;

    public function __construct(
        string $message = 'Rate limit exceeded',
        int $retryAfterSeconds = 3600,
        ?\Throwable $previous = null
    ) {
        parent::__construct($message, 429, $previous);
        $this->retryAfterSeconds = $retryAfterSeconds;
    }

    public function getRetryAfterSeconds(): int
    {
        return $this->retryAfterSeconds;
    }
}
