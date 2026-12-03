<?php

declare(strict_types=1);

namespace Naiuz\Resources;

use Naiuz\Core\HttpClient;
use Naiuz\Core\Raw;
use Naiuz\Core\RequestOptions;
use Naiuz\Page;
use Naiuz\RawResponse;
use Naiuz\Types\KnowledgeDocument;
use Naiuz\Types\KnowledgeUsage;

/**
 * The documents agents answer from: these methods, each returning a RawResponse: the result with its answer's status and headers.
 *
 * @phpstan-import-type ListDocumentsParams from KnowledgeBase
 * @phpstan-import-type CreateTextDocumentRequest from KnowledgeBase
 * @phpstan-import-type CreateQaDocumentRequest from KnowledgeBase
 * @phpstan-import-type CreateLinkDocumentRequest from KnowledgeBase
 * @phpstan-import-type CreateFileDocumentRequest from KnowledgeBase
 * @phpstan-import-type UpdateDocumentRequest from KnowledgeBase
 * @phpstan-import-type DeleteDocumentParams from KnowledgeBase
 * @phpstan-import-type CallOptions from RequestOptions
 */
readonly class KnowledgeBaseWithRawResponse
{
    /** The folders the documents sit in. */
    public KnowledgeBaseFoldersWithRawResponse $folders;

    /** @internal */
    public function __construct(private HttpClient $http)
    {
        $this->folders = new KnowledgeBaseFoldersWithRawResponse($http);
    }

    /**
     * @param ListDocumentsParams $query
     * @param CallOptions $options
     *
     * @return RawResponse<Page<KnowledgeDocument>>
     */
    public function list(array $query = [], array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): Page => (new KnowledgeBase($http))->list($query, $options));
    }

    /**
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeUsage>
     */
    public function usage(array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeUsage => (new KnowledgeBase($http))->usage($options));
    }

    /**
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeDocument>
     */
    public function retrieve(string $document, array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeDocument => (new KnowledgeBase($http))->retrieve($document, $options));
    }

    /**
     * @param CreateTextDocumentRequest $params
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeDocument>
     */
    public function createText(array $params, array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeDocument => (new KnowledgeBase($http))->createText($params, $options));
    }

    /**
     * @param CreateQaDocumentRequest $params
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeDocument>
     */
    public function createQa(array $params, array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeDocument => (new KnowledgeBase($http))->createQa($params, $options));
    }

    /**
     * @param CreateLinkDocumentRequest $params
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeDocument>
     */
    public function createLink(array $params, array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeDocument => (new KnowledgeBase($http))->createLink($params, $options));
    }

    /**
     * @param CreateFileDocumentRequest $params
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeDocument>
     */
    public function createFile(array $params, array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeDocument => (new KnowledgeBase($http))->createFile($params, $options));
    }

    /**
     * @param UpdateDocumentRequest $params
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeDocument>
     */
    public function update(string $document, array $params = [], array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeDocument => (new KnowledgeBase($http))->update($document, $params, $options));
    }

    /**
     * @param CallOptions $options
     *
     * @return RawResponse<null>
     */
    public function refresh(string $document, array $options = []): RawResponse
    {
        return Raw::capture($this->http, static function (HttpClient $http) use ($document, $options): null {
            (new KnowledgeBase($http))->refresh($document, $options);

            return null;
        });
    }

    /**
     * @param DeleteDocumentParams $query
     * @param CallOptions $options
     *
     * @return RawResponse<null>
     */
    public function delete(string $document, array $query = [], array $options = []): RawResponse
    {
        return Raw::capture($this->http, static function (HttpClient $http) use ($document, $query, $options): null {
            (new KnowledgeBase($http))->delete($document, $query, $options);

            return null;
        });
    }
}
