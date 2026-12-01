<?php

declare(strict_types=1);

namespace Feednetic\Core\Adapter\Instagram;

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

final class InstagramAdapter implements SourceAdapterInterface, ProfileFetcherInterface
{
    /** Long-lived token refresh (Instagram API with Instagram Login). */
    private const REFRESH_URL = 'https://graph.instagram.com/refresh_access_token';

    private const BASE_URL = 'https://graph.instagram.com/' . MetaGraphApi::VERSION;

    /**
     * Children are fetched inline via field expansion so every page costs exactly one HTTP call,
     * regardless of how many carousels it contains.
     */
    private const MEDIA_FIELDS =
        'id,caption,media_type,media_url,thumbnail_url,' .
        'permalink,timestamp,like_count,comments_count,username,' .
        'children{id,media_type,media_url,thumbnail_url}';

    /** @var int[] Token expired / invalid. */
    private const AUTH_ERROR_CODES = [100, 102, 190, 210, 212, 216, 217, 219];

    /** @var int[] Application- or user-level rate limiting. */
    private const RATE_LIMIT_ERROR_CODES = [4, 17, 32, 613];

    private HttpClientInterface $http;
    private InstagramNormalizer $normalizer;

    public function __construct(HttpClientInterface $http, ?InstagramNormalizer $normalizer = null)
    {
        $this->http = $http;
        $this->normalizer = $normalizer ?? new InstagramNormalizer();
    }

    public function network(): string
    {
        return 'instagram';
    }

    public function fetch(SourceConfig $source, ?string $cursor, int $limit): FetchResult
    {
        $params = [
            'fields' => self::MEDIA_FIELDS,
            'limit' => $limit,
            'access_token' => $source->accessToken,
        ];

        if ($cursor !== null) {
            $params['after'] = $cursor;
        }

        $url = self::BASE_URL . '/' . $source->externalId . '/media';
        $response = $this->http->get($url, [], $params);
        $this->assertSuccessful($response);

        $data = json_decode($response->body, true);
        if (!is_array($data) || !isset($data['data'])) {
            throw new ApiException('Unexpected Instagram API response format');
        }

        $avatarUrl = isset($source->meta['profile_picture_url'])
            ? (string) $source->meta['profile_picture_url']
            : null;

        $posts = [];
        foreach ($data['data'] as $item) {
            // Children arrive inline via field expansion — no extra HTTP call.
            $children = isset($item['children']['data']) ? (array) $item['children']['data'] : [];
            $posts[] = $this->normalizer->normalizePost($item, $children, $avatarUrl);
        }

        $nextCursor = $this->normalizer->extractNextCursor($data['paging'] ?? null);

        // The whole list only when the response has no next page at all
        // (a "next" link without a usable cursor is not treated as the end).
        $complete = !isset($data['paging']['next']);

        return new FetchResult($posts, $nextCursor, [], $complete);
    }

    public function refreshToken(SourceConfig $source): Token
    {
        // Documented unversioned endpoint; needs no app secret. The token must
        // be at least 24 h old and unexpired; the refreshed one lasts 60 days.
        $response = $this->http->get(self::REFRESH_URL, [], [
            'grant_type' => 'ig_refresh_token',
            'access_token' => $source->accessToken,
        ]);
        $this->assertSuccessful($response);

        $data = json_decode($response->body, true);
        if (!is_array($data) || !isset($data['access_token'])) {
            throw new ApiException('Unexpected token refresh response from Instagram');
        }

        $expiresAt = null;
        if (isset($data['expires_in'])) {
            $expiresAt = (new \DateTimeImmutable())->add(
                new \DateInterval('PT' . (int) $data['expires_in'] . 'S')
            );
        }

        return new Token((string) $data['access_token'], $expiresAt, 'long_lived');
    }

    public function capabilities(): array
    {
        return ['timeline', 'image', 'video', 'carousel', 'metrics.likes', 'metrics.comments', 'profile.biography'];
    }

    public function fetchProfile(SourceConfig $config): array
    {
        // Meta Instagram Login API (instagram_business_basic scope):
        // biography is available for Business and Creator accounts, but some
        // accounts may have it blocked by permission level. Error code 100 with
        // the word "biography" in the message indicates the field is unavailable;
        // retry once without it and persist can_biography=false so the UI adapts.
        $response = $this->http->get(self::BASE_URL . '/me', [], [
            'fields'       => 'id,name,username,biography,profile_picture_url,followers_count,media_count',
            'access_token' => $config->accessToken,
        ]);

        $body = json_decode($response->body, true);
        if (is_array($body) && isset($body['error'])) {
            $code    = (int) ($body['error']['code'] ?? 0);
            $message = (string) ($body['error']['message'] ?? '');
            if ($code === 100 && stripos($message, 'biography') !== false) {
                return $this->fetchProfileWithoutBiography($config);
            }
        }

        $this->assertSuccessful($response);

        $data = json_decode($response->body, true);
        if (!is_array($data) || !isset($data['id'])) {
            throw new \RuntimeException('Unexpected Instagram profile response format');
        }

        $username   = isset($data['username']) ? (string) $data['username'] : '';
        $profileUrl = $username !== '' ? 'https://www.instagram.com/' . $username . '/' : null;

        return [
            'external_id'         => (string) $data['id'],
            'name'                => isset($data['name']) ? (string) $data['name'] : '',
            'username'            => $username,
            'biography'           => isset($data['biography']) ? (string) $data['biography'] : null,
            'profile_picture_url' => isset($data['profile_picture_url']) ? (string) $data['profile_picture_url'] : null,
            'followers_count'     => isset($data['followers_count']) ? (int) $data['followers_count'] : null,
            'media_count'         => isset($data['media_count']) ? (int) $data['media_count'] : null,
            'profile_url'         => $profileUrl,
            'can_biography'       => true,
        ];
    }

    /**
     * @return array<string,mixed>
     */
    private function fetchProfileWithoutBiography(SourceConfig $config): array
    {
        $response = $this->http->get(self::BASE_URL . '/me', [], [
            'fields'       => 'id,name,username,profile_picture_url,followers_count,media_count',
            'access_token' => $config->accessToken,
        ]);
        $this->assertSuccessful($response);

        $data = json_decode($response->body, true);
        if (!is_array($data) || !isset($data['id'])) {
            throw new \RuntimeException('Unexpected Instagram profile response format');
        }

        $username   = isset($data['username']) ? (string) $data['username'] : '';
        $profileUrl = $username !== '' ? 'https://www.instagram.com/' . $username . '/' : null;

        return [
            'external_id'         => (string) $data['id'],
            'name'                => isset($data['name']) ? (string) $data['name'] : '',
            'username'            => $username,
            'biography'           => null,
            'profile_picture_url' => isset($data['profile_picture_url']) ? (string) $data['profile_picture_url'] : null,
            'followers_count'     => isset($data['followers_count']) ? (int) $data['followers_count'] : null,
            'media_count'         => isset($data['media_count']) ? (int) $data['media_count'] : null,
            'profile_url'         => $profileUrl,
            'can_biography'       => false,
        ];
    }

    private function assertSuccessful(HttpResponse $response): void
    {
        // Instagram sometimes surfaces errors as 200 OK with an error payload in the body.
        $body = json_decode($response->body, true);
        if (is_array($body) && isset($body['error'])) {
            $code = (int) ($body['error']['code'] ?? 0);
            $message = (string) ($body['error']['message'] ?? 'Instagram API error');

            if ($response->statusCode === 401 || in_array($code, self::AUTH_ERROR_CODES, true)) {
                throw new AuthExpiredException($message);
            }

            if (in_array($code, self::RATE_LIMIT_ERROR_CODES, true)) {
                $retryAfter = isset($response->headers['retry-after'])
                    ? (int) $response->headers['retry-after']
                    : 3600;
                throw new RateLimitedException($message, $retryAfter);
            }

            throw new ApiException($message, $code);
        }

        if ($response->statusCode === 401) {
            throw new AuthExpiredException('Instagram access token expired or invalid');
        }

        if ($response->statusCode === 429) {
            $retryAfter = isset($response->headers['retry-after'])
                ? (int) $response->headers['retry-after']
                : 3600;
            throw new RateLimitedException('Instagram rate limit exceeded', $retryAfter);
        }

        if (!$response->isSuccessful()) {
            throw new ApiException('Instagram API error', $response->statusCode);
        }
    }
}
