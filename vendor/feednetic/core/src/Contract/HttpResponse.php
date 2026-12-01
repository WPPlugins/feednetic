<?php

declare(strict_types=1);

namespace Feednetic\Core\Contract;

final class HttpResponse
{
    public int $statusCode;
    public string $body;
    /** @var array<string,string> */
    public array $headers;

    /**
     * @param array<string,string> $headers
     */
    public function __construct(int $statusCode, string $body, array $headers = [])
    {
        $this->statusCode = $statusCode;
        $this->body = $body;
        $this->headers = $headers;
    }

    public function isSuccessful(): bool
    {
        return $this->statusCode >= 200 && $this->statusCode < 300;
    }
}
