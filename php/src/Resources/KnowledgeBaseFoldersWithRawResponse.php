<?php

declare(strict_types=1);

namespace Naiuz\Resources;

use Naiuz\Core\HttpClient;
use Naiuz\Core\Raw;
use Naiuz\Core\RequestOptions;
use Naiuz\Page;
use Naiuz\RawResponse;
use Naiuz\Types\KnowledgeFolder;

/**
 * The folders the knowledge base's documents sit in: these methods, each returning a RawResponse: the result with its answer's status and headers.
 *
 * @phpstan-import-type ListFoldersParams from KnowledgeBaseFolders
 * @phpstan-import-type CreateFolderRequest from KnowledgeBaseFolders
 * @phpstan-import-type UpdateFolderRequest from KnowledgeBaseFolders
 * @phpstan-import-type DeleteFolderParams from KnowledgeBaseFolders
 * @phpstan-import-type CallOptions from RequestOptions
 */
readonly class KnowledgeBaseFoldersWithRawResponse
{
    /** @internal */
    public function __construct(private HttpClient $http) {}

    /**
     * @param ListFoldersParams $query
     * @param CallOptions $options
     *
     * @return RawResponse<Page<KnowledgeFolder>>
     */
    public function list(array $query = [], array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): Page => (new KnowledgeBaseFolders($http))->list($query, $options));
    }

    /**
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeFolder>
     */
    public function retrieve(string $folder, array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeFolder => (new KnowledgeBaseFolders($http))->retrieve($folder, $options));
    }

    /**
     * @param CreateFolderRequest $params
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeFolder>
     */
    public function create(array $params, array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeFolder => (new KnowledgeBaseFolders($http))->create($params, $options));
    }

    /**
     * @param UpdateFolderRequest $params
     * @param CallOptions $options
     *
     * @return RawResponse<KnowledgeFolder>
     */
    public function update(string $folder, array $params = [], array $options = []): RawResponse
    {
        return Raw::capture($this->http, static fn(HttpClient $http): KnowledgeFolder => (new KnowledgeBaseFolders($http))->update($folder, $params, $options));
    }

    /**
     * @param DeleteFolderParams $query
     * @param CallOptions $options
     *
     * @return RawResponse<null>
     */
    public function delete(string $folder, array $query = [], array $options = []): RawResponse
    {
        return Raw::capture($this->http, static function (HttpClient $http) use ($folder, $query, $options): null {
            (new KnowledgeBaseFolders($http))->delete($folder, $query, $options);

            return null;
        });
    }
}
