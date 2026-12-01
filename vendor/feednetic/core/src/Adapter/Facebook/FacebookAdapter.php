<?php

declare(strict_types=1);

namespace Feednetic\Core\Adapter\Facebook;

use Feednetic\Core\Adapter\MetaGraphApi;
use Feednetic\Core\Adapter\SourceAdapterInterface;
use Feednetic\Core\Adapter\SourceConfig;
use Feednetic\Core\Contract\HttpClientInterface;
use Feednetic\Core\Contract\HttpResponse;
use Feednetic\Core\Contract\ProfileFetcherInterface;
use Feednetic\Core\Exception\ApiException;
use Feednetic\Core\Exception\AuthExpiredException;
use Feednetic\Core\Exception\RateLimitedException;
use Feednetic\Core\Model\FetchResult;
use Feednetic\Core\Model\Token;

/**
 * Facebook Page adapter.
 *
 * Fetches published posts from a Page timeline via /{page-id}/published_posts
 * with a single-request field expansion so each page of results costs
 * exactly one HTTP call.
 *
 * Page access tokens issued through the relay do not expire
 * (unless the page admin revokes them), so refreshToken() is a no-op.
 */
final class FacebookAdapter implements SourceAdapterInterface, ProfileFetcherInterface
{
    private const BASE_URL = 'https://graph.facebook.com/' . MetaGraphApi::VERSION;

    /**
     * All fields fetched in one call. Reactions and comments use .summary() so
     * we get counts without pulling individual items. Shares count is returned
     * as {"count": N} from the shares sub-field.
     *
     * "from" identifies the author of each post. /feed returns everything
     * visible on the timeline, including visitor posts and posts by other Pages.
     * We request "from" so we can skip anything not posted by the Page itself.
     * On New Page Experience (NPE) pages "from" may be absent for the Page's
     * own posts; absence is treated as "authored by this Page" (include).
     */
    private const POST_FIELDS =
        'from,message,created_time,permalink_url,full_picture,' .
        'attachments{media_type,type,url,media,subattachments},' .
        'reactions.summary(total_count),' .
        'comments.summary(total_count),' .
        'shares';

    /** OAuth token expired or revoked. */
    private const AUTH_ERROR_CODES = [190];

    /** Application- or user-level rate limiting. */
    private const RATE_LIMIT_ERROR_CODES = [4, 17, 32, 613, 80001];

    /** Permission errors — API call is not allowed for this token/page. */
    private const PERMISSION_ERROR_CODES = [10, 200];

    /** @var HttpClientInterface */
    private $http;

    /** @var FacebookNormalizer */
    private $normalizer;

    public function __construct(HttpClientInterface $http, ?FacebookNormalizer $normalizer = null)
    {
        $this->http       = $http;
        $this->normalizer = $normalizer ?? new FacebookNormalizer();
    }

    public function network(): string
    {
        return 'facebook';
    }

    public function fetch(SourceConfig $source, ?string $cursor, int $limit): FetchResult
    {
        $params = [
            'fields'       => self::POST_FIELDS,
            'limit'        => $limit,
            'access_token' => $source->accessToken,
        ];

        if ($cursor !== null) {
            $params['after'] = $cursor;
        }

        // /feed works for both classic Pages and New Page Experience (NPE) pages.
        // /published_posts is unsupported on NPE pages (Graph API error #100).
        $url      = self::BASE_URL . '/' . $source->externalId . '/feed';
        $response = $this->http->get($url, [], $params);
        $this->assertSuccessful($response);

        $data = json_decode($response->body, true);
        if (!is_array($data) || !isset($data['data'])) {
            throw new ApiException('Unexpected Facebook API response format');
        }

        $pageName      = $source->name !== null ? $source->name : '';
        $pageAvatarUrl = isset($source->meta['page_picture_url'])
            ? (string) $source->meta['page_picture_url']
            : null;

        $posts = [];
        foreach ($data['data'] as $item) {
            // Skip posts not authored by this Page (visitor posts, other Pages).
            // When "from" is absent the post is the Page's own content (NPE pages
            // do not always populate this field for Page-authored items).
            $fromId = isset($item['from']['id']) ? (string) $item['from']['id'] : null;
            if ($fromId !== null && $fromId !== $source->externalId) {
                continue;
            }
            $posts[] = $this->normalizer->normalizePost($item, $pageName, $pageAvatarUrl);
        }

        $nextCursor = $this->normalizer->extractNextCursor($data['paging'] ?? null);

        // The whole list only when the response has no next page at all
        // (a "next" link without a usable cursor is not treated as the end).
        $complete = !isset($data['paging']['next']);

        return new FetchResult($posts, $nextCursor, [], $complete);
    }

    /**
     * Page access tokens do not expire; this method is a no-op that returns
     * the existing token unchanged.
     */
    public function refreshToken(SourceConfig $source): Token
    {
        // Page tokens issued via the relay are permanent. Nothing to refresh.
        return new Token((string) $source->accessToken, null, 'page');
    }

    public function capabilities(): array
    {
        return [
            'timeline', 'image', 'video', 'carousel', 'text', 'link',
            'metrics.likes', 'metrics.comments', 'metrics.shares',
            'profile.about',
        ];
    }

    public function fetchProfile(SourceConfig $config): array
    {
        $response = $this->http->get(self::BASE_URL . '/' . $config->externalId, [], [
            'fields'       => 'id,name,followers_count,about,picture{url},link',
            'access_token' => $config->accessToken,
        ]);
        $this->assertSuccessful($response);

        $data = json_decode($response->body, true);
        if (!is_array($data) || !isset($data['id'])) {
            throw new \RuntimeException('Unexpected Facebook page profile response format');
        }

        $name     = isset($data['name']) ? (string) $data['name'] : '';
        $username = $name !== ''
            ? (string) preg_replace('/[^a-z0-9]/', '', strtolower($name))
            : '';

        return [
            'external_id'         => (string) $data['id'],
            'name'                => $name,
            'username'            => $username,
            'biography'           => isset($data['about']) ? (string) $data['about'] : null,
            'profile_picture_url' => isset($data['picture']['data']['url'])
                ? (string) $data['picture']['data']['url']
                : null,
            'followers_count'     => isset($data['followers_count']) ? (int) $data['followers_count'] : null,
            'media_count'         => null,
            'profile_url'         => isset($data['link']) ? (string) $data['link'] : null,
        ];
    }

    // ── Private helpers ────────────────────────────────────────────────────────

    /**
     * Checks the response for Facebook error payloads and rate-limit headers.
     * Facebook often returns 200 OK even for errors, with the error object in body.
     */
    private function assertSuccessful(HttpResponse $response): void
    {
        // Rate-limit signal from headers takes priority — check before body error.
        $this->checkRateLimitHeaders($response);

        $body = json_decode($response->body, true);
        if (is_array($body) && isset($body['error'])) {
            $code    = (int) ($body['error']['code'] ?? 0);
            $message = (string) ($body['error']['message'] ?? 'Facebook API error');

            if ($response->statusCode === 401 || in_array($code, self::AUTH_ERROR_CODES, true)) {
                throw new AuthExpiredException($message);
            }

            if (in_array($code, self::RATE_LIMIT_ERROR_CODES, true)) {
                $retryAfter = isset($response->headers['retry-after'])
                    ? (int) $response->headers['retry-after']
                    : 3600;
                throw new RateLimitedException($message, $retryAfter);
            }

            if (in_array($code, self::PERMISSION_ERROR_CODES, true)) {
                throw new ApiException(
                    'Your app lacks permission to read this Page\'s posts (code ' . $code . '). '
                    . 'The token may be missing pages_read_engagement. '
                    . 'Reconnect the account and grant all requested permissions. '
                    . '(API: ' . $message . ')',
                    $code
                );
            }

            throw new ApiException($message, $code);
        }

        if ($response->statusCode === 401) {
            throw new AuthExpiredException('Facebook access token expired or revoked');
        }

        if ($response->statusCode === 429) {
            $retryAfter = isset($response->headers['retry-after'])
                ? (int) $response->headers['retry-after']
                : 3600;
            throw new RateLimitedException('Facebook rate limit exceeded', $retryAfter);
        }

        if (!$response->isSuccessful()) {
            throw new ApiException('Facebook API error', $response->statusCode);
        }
    }

    /**
     * Parses X-Business-Use-Case-Usage and X-App-Usage headers.
     * Either header with estimated_time_to_regain_access > 0 means the app is
     * currently throttled; throw RateLimitedException with the wait in seconds.
     */
    private function checkRateLimitHeaders(HttpResponse $response): void
    {
        $retrySeconds = $this->parseRateLimitHeader(
            $response->headers['x-business-use-case-usage'] ?? ''
        );

        if ($retrySeconds === null) {
            $retrySeconds = $this->parseRateLimitHeader(
                $response->headers['x-app-usage'] ?? ''
            );
        }

        if ($retrySeconds !== null && $retrySeconds > 0) {
            throw new RateLimitedException(
                'Facebook rate limit active; wait ' . $retrySeconds . 's',
                $retrySeconds
            );
        }
    }

    /**
     * Returns the maximum estimated_time_to_regain_access (in seconds) found
     * in the header value, or null if the header is absent / not throttled.
     *
     * X-Business-Use-Case-Usage value structure (JSON):
     *   {"<object-id>": [{"estimated_time_to_regain_access": <minutes>, ...}]}
     *
     * X-App-Usage value structure (JSON):
     *   {"estimated_time_to_regain_access": <minutes>, ...}
     */
    private function parseRateLimitHeader(string $headerValue): ?int
    {
        if ('' === $headerValue) {
            return null;
        }

        $decoded = json_decode($headerValue, true);
        if (!is_array($decoded)) {
            return null;
        }

        $maxMinutes = 0;

        // X-App-Usage: flat object
        if (isset($decoded['estimated_time_to_regain_access'])) {
            $maxMinutes = (int) $decoded['estimated_time_to_regain_access'];
        }

        // X-Business-Use-Case-Usage: {"<page_id>": [<usage_object>, ...]}
        foreach ($decoded as $value) {
            if (!is_array($value)) {
                continue;
            }
            foreach ($value as $entry) {
                if (is_array($entry) && isset($entry['estimated_time_to_regain_access'])) {
                    $maxMinutes = max($maxMinutes, (int) $entry['estimated_time_to_regain_access']);
                }
            }
        }

        return $maxMinutes > 0 ? $maxMinutes * 60 : null;
    }
}
