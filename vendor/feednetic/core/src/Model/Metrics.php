<?php

declare(strict_types=1);

namespace Feednetic\Core\Model;

final class Metrics
{
    public ?int $likes;
    public ?int $comments;
    public ?int $views;
    public ?int $shares;

    public function __construct(?int $likes, ?int $comments, ?int $views, ?int $shares)
    {
        $this->likes = $likes;
        $this->comments = $comments;
        $this->views = $views;
        $this->shares = $shares;
    }
}
