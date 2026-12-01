<?php

declare(strict_types=1);

namespace Feednetic\Core\Contract;

interface HttpClientInterface
{
    /**
     * @param array<string,string>  $headers
     * @param array<string,mixed>   $queryParams
     */
    public function get(string $url, array $headers = [], array $queryParams = []): HttpResponse;

    /**
     * @param array<string,string>  $headers
     * @param array<string,mixed>   $body
     */
    public function post(string $url, array $headers = [], array $body = []): HttpResponse;
}
