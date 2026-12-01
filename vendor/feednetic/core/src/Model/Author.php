<?php

declare(strict_types=1);

namespace Feednetic\Core\Model;

final class Author
{
    public string $name;
    public string $handle;
    public ?string $avatarUrl;

    public function __construct(string $name, string $handle, ?string $avatarUrl)
    {
        $this->name = $name;
        $this->handle = $handle;
        $this->avatarUrl = $avatarUrl;
    }
}
