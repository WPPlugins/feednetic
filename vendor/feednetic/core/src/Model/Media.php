<?php

declare(strict_types=1);

namespace Feednetic\Core\Model;

final class Media
{
    /** @var string One of: image, video_thumb */
    public string $kind;
    public string $url;
    public ?int $width;
    public ?int $height;
    public int $position;

    public function __construct(
        string $kind,
        string $url,
        ?int $width,
        ?int $height,
        int $position
    ) {
        $this->kind = $kind;
        $this->url = $url;
        $this->width = $width;
        $this->height = $height;
        $this->position = $position;
    }
}
