<?php

declare(strict_types=1);

namespace Feednetic\Core\Adapter\Instagram;

use Feednetic\Core\Model\Author;
use Feednetic\Core\Model\Media;
use Feednetic\Core\Model\Metrics;
use Feednetic\Core\Model\Post;

final class InstagramNormalizer
{
    /**
     * @param array<string,mixed>   $item              Raw item from /media endpoint.
     * @param array<string,mixed>[] $children          Inline children (CAROUSEL_ALBUM only).
     * @param string|null           $profilePictureUrl Account-level avatar, not per-post.
     */
    public function normalizePost(
        array $item,
        array $children = [],
        ?string $profilePictureUrl = null
    ): Post {
        $type = $this->mapMediaType((string) ($item['media_type'] ?? ''));
        $media = $this->normalizeMedia($item, $children, $type);

        $metrics = new Metrics(
            array_key_exists('like_count', $item) ? (int) $item['like_count'] : null,
            array_key_exists('comments_count', $item) ? (int) $item['comments_count'] : null,
            null,
            null
        );

        $handle = (string) ($item['username'] ?? '');
        $author = new Author($handle, $handle, $profilePictureUrl);

        return new Post(
            'instagram',
            (string) ($item['id'] ?? ''),
            $type,
            array_key_exists('caption', $item) ? (string) $item['caption'] : null,
            (string) ($item['permalink'] ?? ''),
            $this->parseTimestamp((string) ($item['timestamp'] ?? '')),
            $author,
            $metrics,
            $media
        );
    }

    /**
     * Returns the "after" cursor only when a next page actually exists.
     *
     * @param array<string,mixed>|null $paging
     */
    public function extractNextCursor(?array $paging): ?string
    {
        if ($paging === null || !isset($paging['next'])) {
            return null;
        }
        $after = $paging['cursors']['after'] ?? null;
        return is_string($after) ? $after : null;
    }

    private function mapMediaType(string $mediaType): string
    {
        switch ($mediaType) {
            case 'VIDEO':
                return 'video';
            case 'CAROUSEL_ALBUM':
                return 'carousel';
            default:
                return 'image';
        }
    }

    /**
     * @param array<string,mixed>   $item
     * @param array<string,mixed>[] $children
     * @return Media[]
     */
    private function normalizeMedia(array $item, array $children, string $type): array
    {
        if ($type === 'carousel') {
            return $this->normalizeCarouselMedia($children);
        }

        if ($type === 'video') {
            // Prefer thumbnail_url; fall back to media_url.
            // If neither is present (e.g. Reel with restricted audio) return empty — don't crash.
            $url = (string) ($item['thumbnail_url'] ?? $item['media_url'] ?? '');
            return $url !== '' ? [new Media('video_thumb', $url, null, null, 0)] : [];
        }

        $url = (string) ($item['media_url'] ?? '');
        return $url !== '' ? [new Media('image', $url, null, null, 0)] : [];
    }

    /**
     * @param array<string,mixed>[] $children
     * @return Media[]
     */
    private function normalizeCarouselMedia(array $children): array
    {
        $media = [];
        foreach ($children as $i => $child) {
            if (($child['media_type'] ?? '') === 'VIDEO') {
                // Same priority as top-level video: thumbnail first, then media_url.
                $url = (string) ($child['thumbnail_url'] ?? $child['media_url'] ?? '');
                if ($url !== '') {
                    $media[] = new Media('video_thumb', $url, null, null, $i);
                }
            } else {
                $url = (string) ($child['media_url'] ?? '');
                if ($url !== '') {
                    $media[] = new Media('image', $url, null, null, $i);
                }
            }
        }
        return $media;
    }

    private function parseTimestamp(string $timestamp): \DateTimeImmutable
    {
        if ($timestamp === '') {
            return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        }
        $dt = \DateTimeImmutable::createFromFormat(\DateTime::ATOM, $timestamp);
        if ($dt === false) {
            return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        }
        return $dt->setTimezone(new \DateTimeZone('UTC'));
    }
}
