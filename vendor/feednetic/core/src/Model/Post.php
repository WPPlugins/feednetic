<?php

declare(strict_types=1);

namespace Feednetic\Core\Model;

final class Post
{
    public string $network;
    public string $externalId;
    /** @var string One of: image, video, carousel, text, link */
    public string $type;
    public ?string $text;
    public string $permalink;
    public \DateTimeImmutable $publishedAt;
    public Author $author;
    public ?Metrics $metrics;
    /** @var Media[] */
    public array $media;
    /** @var array<string,mixed>|null */
    public ?array $extra;
    /** @var array<string,mixed>|null */
    public ?array $raw;

    /**
     * @param Media[]                  $media
     * @param array<string,mixed>|null $extra
     * @param array<string,mixed>|null $raw
     */
    public function __construct(
        string $network,
        string $externalId,
        string $type,
        ?string $text,
        string $permalink,
        \DateTimeImmutable $publishedAt,
        Author $author,
        ?Metrics $metrics = null,
        array $media = [],
        ?array $extra = null,
        ?array $raw = null
    ) {
        $this->network = $network;
        $this->externalId = $externalId;
        $this->type = $type;
        $this->text = $text;
        $this->permalink = $permalink;
        $this->publishedAt = $publishedAt;
        $this->author = $author;
        $this->metrics = $metrics;
        $this->media = $media;
        $this->extra = $extra;
        $this->raw = $raw;
    }
}
