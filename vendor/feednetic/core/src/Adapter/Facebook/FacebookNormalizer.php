<?php

declare(strict_types=1);

namespace Feednetic\Core\Adapter\Facebook;

use Feednetic\Core\Model\Author;
use Feednetic\Core\Model\Media;
use Feednetic\Core\Model\Metrics;
use Feednetic\Core\Model\Post;

final class FacebookNormalizer
{
    /**
     * @param array<string,mixed> $item     Raw item from /published_posts endpoint.
     * @param string              $pageName Page display name (used as author name + handle).
     * @param string|null         $pageAvatarUrl Page picture URL from source meta.
     */
    public function normalizePost(
        array $item,
        string $pageName,
        ?string $pageAvatarUrl
    ): Post {
        $type      = $this->mapType($item);
        $media     = $this->normalizeMedia($item, $type);
        $isPageUpd = $this->isPageAdminUpdate($item);

        $likes   = isset($item['reactions']['summary']['total_count'])
            ? (int) $item['reactions']['summary']['total_count']
            : null;
        $comments = isset($item['comments']['summary']['total_count'])
            ? (int) $item['comments']['summary']['total_count']
            : null;
        $shares  = isset($item['shares']['count'])
            ? (int) $item['shares']['count']
            : null;

        $metrics = new Metrics($likes, $comments, null, $shares);
        $author  = new Author($pageName, $pageName, $pageAvatarUrl);

        $extra = $isPageUpd ? ['fb_post_subtype' => 'page_update'] : null;

        // A link share with no image is a text post.
        if ('link' === $type && empty($media)) {
            $type  = 'text';
            $atts0 = isset($item['attachments']['data'][0]) && is_array($item['attachments']['data'][0])
                ? $item['attachments']['data'][0] : [];
            $extra = [
                'fb_post_subtype' => 'link',
                'fb_link_url'     => (string) ($atts0['url'] ?? ''),
                'fb_link_title'   => (string) ($atts0['title'] ?? $atts0['name'] ?? ''),
            ];
        }

        return new Post(
            'facebook',
            (string) ($item['id'] ?? ''),
            $type,
            array_key_exists('message', $item) ? (string) $item['message'] : null,
            (string) ($item['permalink_url'] ?? ''),
            $this->parseTimestamp((string) ($item['created_time'] ?? '')),
            $author,
            $metrics,
            $media,
            $extra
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

    // ── Private helpers ────────────────────────────────────────────────────────

    /** @param array<string,mixed> $item */
    private function mapType(array $item): string
    {
        $attachments = isset($item['attachments']['data']) && is_array($item['attachments']['data'])
            ? $item['attachments']['data']
            : [];

        if (empty($attachments)) {
            return 'text';
        }

        $mediaType = (string) ($attachments[0]['media_type'] ?? '');
        switch ($mediaType) {
            case 'photo':
            case 'photo_experience':
            case 'animated_image_share':  // GIF/animated image
            case 'profile_media':         // page profile-picture update
            case 'cover_photo':           // page cover-photo update
                return 'image';
            case 'album':
                return 'carousel';
            case 'video_inline':
            case 'video':
            case 'video_autoplay':        // auto-playing video
            case 'video_share_youtube':   // YouTube embed
                return 'video';
            case 'share':
            case 'link':
            case 'event':                 // Facebook Event link
                return 'link';
            default:
                // Unknown attachment type: fall back gracefully.
                // If there's a message it can render as text; otherwise as link.
                return array_key_exists('message', $item) && '' !== (string) $item['message']
                    ? 'text'
                    : 'link';
        }
    }

    /**
     * @param  array<string,mixed> $item
     * @return Media[]
     */
    private function normalizeMedia(array $item, string $type): array
    {
        if ($type === 'text') {
            return [];
        }

        $attachments = isset($item['attachments']['data']) && is_array($item['attachments']['data'])
            ? $item['attachments']['data']
            : [];

        if (empty($attachments)) {
            return [];
        }

        $att = $attachments[0];

        if ($type === 'carousel') {
            return $this->normalizeAlbumMedia($att);
        }

        $kind = ($type === 'video') ? 'video_thumb' : 'image';
        $src  = (string) ($att['media']['image']['src']
            ?? $item['full_picture']
            ?? '');
        if ('' === $src) {
            return [];
        }

        // Proxy URLs (safe_image.php) cannot be downloaded without a Facebook session.
        if ($type === 'link' && $this->isProxyImageUrl($src)) {
            return [];
        }

        $w = isset($att['media']['image']['width'])  ? (int) $att['media']['image']['width']  : null;
        $h = isset($att['media']['image']['height']) ? (int) $att['media']['image']['height'] : null;

        return [new Media($kind, $src, $w, $h, 0)];
    }

    /**
     * @param  array<string,mixed> $att
     * @return Media[]
     */
    private function normalizeAlbumMedia(array $att): array
    {
        $subs = isset($att['subattachments']['data']) && is_array($att['subattachments']['data'])
            ? $att['subattachments']['data']
            : [];

        $media = [];
        foreach ($subs as $i => $sub) {
            $src = (string) ($sub['media']['image']['src'] ?? '');
            if ('' === $src) {
                continue;
            }
            $w = isset($sub['media']['image']['width'])  ? (int) $sub['media']['image']['width']  : null;
            $h = isset($sub['media']['image']['height']) ? (int) $sub['media']['image']['height'] : null;
            $media[] = new Media('image', $src, $w, $h, $i);
        }
        return $media;
    }

    /**
     * Returns true when the post is a page admin activity update
     * (profile picture or cover photo change) that should be optionally hidden.
     *
     * @param array<string,mixed> $item
     */
    private function isPageAdminUpdate(array $item): bool
    {
        $atts = isset($item['attachments']['data']) && is_array($item['attachments']['data'])
            ? $item['attachments']['data']
            : [];
        if (empty($atts)) {
            return false;
        }
        $t = (string) ($atts[0]['media_type'] ?? '');
        return in_array($t, ['profile_media', 'cover_photo'], true);
    }

    /**
     * Returns true for Facebook proxy image URLs that cannot be downloaded
     * without an active session (e.g. safe_image.php CDN URLs).
     */
    private function isProxyImageUrl(string $url): bool
    {
        if (strpos($url, '/safe_image.php') !== false) {
            return true;
        }
        return (bool) preg_match('#^https://external\.f[^/]+\.fna\.fbcdn\.net/#', $url);
    }

    private function parseTimestamp(string $timestamp): \DateTimeImmutable
    {
        if ('' === $timestamp) {
            return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        }
        $dt = \DateTimeImmutable::createFromFormat(\DateTime::ATOM, $timestamp);
        if ($dt === false) {
            return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
        }
        return $dt->setTimezone(new \DateTimeZone('UTC'));
    }
}
