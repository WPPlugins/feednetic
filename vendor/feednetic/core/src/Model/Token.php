<?php

declare(strict_types=1);

namespace Feednetic\Core\Model;

final class Token
{
    public string $value;
    public ?\DateTimeImmutable $expiresAt;
    /** @var string One of: long_lived, short_lived */
    public string $type;

    public function __construct(string $value, ?\DateTimeImmutable $expiresAt, string $type)
    {
        $this->value = $value;
        $this->expiresAt = $expiresAt;
        $this->type = $type;
    }

    public function isExpired(\DateTimeImmutable $now): bool
    {
        return $this->expiresAt !== null && $this->expiresAt <= $now;
    }

    public function isExpiringSoon(\DateTimeImmutable $now, int $thresholdDays = 7): bool
    {
        if ($this->expiresAt === null) {
            return false;
        }
        $threshold = $now->add(new \DateInterval('P' . $thresholdDays . 'D'));
        return $this->expiresAt <= $threshold;
    }
}
