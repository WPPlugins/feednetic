<?php

declare(strict_types=1);

namespace Feednetic\Core\Contract;

interface ClockInterface
{
    public function now(): \DateTimeImmutable;
}
