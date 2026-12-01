<?php

declare(strict_types=1);

namespace Feednetic\Core\Adapter;

final class SourceConfig
{
    public int $id;
    public string $network;
    public string $externalId;
    public string $accessToken;
    public ?\DateTimeImmutable $tokenExpiresAt;
    /** @var string How the account was connected: 'relay'. */
    public string $authType;
    /** @var array<string,mixed> */
    public array $meta;
    /** Display name of the account / page (e.g. Facebook page name, Instagram handle). */
    public ?string $name;

    /**
     * @param array<string,mixed> $meta
     */
    public function __construct(
        int $id,
        string $network,
        string $externalId,
        string $accessToken,
        ?\DateTimeImmutable $tokenExpiresAt,
        string $authType,
        array $meta = [],
        ?string $name = null
    ) {
        $this->id = $id;
        $this->network = $network;
        $this->externalId = $externalId;
        $this->accessToken = $accessToken;
        $this->tokenExpiresAt = $tokenExpiresAt;
        $this->authType = $authType;
        $this->meta = $meta;
        $this->name = $name;
    }
}
