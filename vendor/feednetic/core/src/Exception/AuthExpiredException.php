<?php

declare(strict_types=1);

namespace Feednetic\Core\Exception;

class AuthExpiredException extends ApiException
{
    public function __construct(string $message = 'Authentication token has expired', ?\Throwable $previous = null)
    {
        parent::__construct($message, 0, $previous);
    }
}
