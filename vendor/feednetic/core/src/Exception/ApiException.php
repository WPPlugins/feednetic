<?php

declare(strict_types=1);

namespace Feednetic\Core\Exception;

class ApiException extends \RuntimeException
{
    public function __construct(string $message, int $code = 0, ?\Throwable $previous = null)
    {
        parent::__construct($message, $code, $previous);
    }
}
