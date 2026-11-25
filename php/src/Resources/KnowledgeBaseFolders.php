<?php

declare(strict_types=1);

namespace Naiuz\Resources;

use Naiuz\Core\APIRequest;
use Naiuz\Core\HttpClient;
use Naiuz\Core\Params;
use Naiuz\Core\Readers;
use Naiuz\Core\RequestOptions;
use Naiuz\Core\RetryClass;
use Naiuz\Types\KnowledgeFolder;
use Naiuz\Types\KnowledgeFolders;

/**
 * The folders the knowledge base's documents sit in.
 *
 * @phpstan-type CreateFolderRequest array{name: string, parent_id?: int|null}
 * @phpstan-type UpdateFolderRequest array{name?: string, parent_id?: int|null}
 * @phpstan-type DeleteFolderParams array{detach?: bool|null}
 * @phpstan-import-type CallOptions from RequestOptions
 */
readonly class KnowledgeBaseFolders
{
    private const CREATE_FOLDER_REQUEST = ['name', 'parent_id'];
    private const UPDATE_FOLDER_REQUEST = ['name', 'parent_id'];
    private const DELETE_FOLDER_PARAMS = ['detach'];

    /** @internal */
    public function __construct(private HttpClient $http) {}

    /**
     * Every folder your organization has, by name. A folder with no `parent_id` sits at the top; `path` runs from the top down to the folder itself.
     *
     * @param CallOptions $options
     */
    public function list(array $options = []): KnowledgeFolders
    {
        $request = new APIRequest('GET', '/knowledge-base/folders', RetryClass::Safe, options: RequestOptions::from($options));

        return $this->http->request($request, Readers::envelope(KnowledgeFolders::from(...)));
    }

    /**
     * One folder: where it sits, how many documents and folders it holds itself, and the agents that search it.
     *
     * @param CallOptions $options
     */
    public function retrieve(int|string $folder, array $options = []): KnowledgeFolder
    {
        $request = new APIRequest('GET', '/knowledge-base/folders/{folder}', RetryClass::Safe, ['folder' => (string) $folder], options: RequestOptions::from($options));

        return $this->http->request($request, Readers::envelope(KnowledgeFolder::from(...)));
    }

    /**
     * Adds a folder at the top of the knowledge base, or inside another. Two folders in one place can't share a name, whatever its case, and folders sit up to 10 deep.
     *
     * @param CreateFolderRequest $params
     *     - name: The folder's name, up to 255 characters.
     *     - parent_id: The folder it goes in. Leave it out, or send null, for the top.
     * @param CallOptions $options
     */
    public function create(array $params, array $options = []): KnowledgeFolder
    {
        $body = Params::check('knowledgeBase->folders->create', $params, self::CREATE_FOLDER_REQUEST);
        $request = new APIRequest('POST', '/knowledge-base/folders', RetryClass::Once, body: $body, options: RequestOptions::from($options));

        return $this->http->request($request, Readers::envelope(KnowledgeFolder::from(...)));
    }

    /**
     * Renames a folder, or moves it with everything in it: into another folder, or to the top with `parent_id` null. Leaving `parent_id` out keeps it where it is. A folder can't move into itself or a folder inside it.
     *
     * @param UpdateFolderRequest $params
     *     - name: The folder's name, up to 255 characters.
     *     - parent_id: The folder it moves into, or null for the top. Leave it out to keep it where it is.
     * @param CallOptions $options
     */
    public function update(int|string $folder, array $params = [], array $options = []): KnowledgeFolder
    {
        $body = Params::check('knowledgeBase->folders->update', $params, self::UPDATE_FOLDER_REQUEST);
        $request = new APIRequest('PUT', '/knowledge-base/folders/{folder}', RetryClass::Safe, ['folder' => (string) $folder], body: $body, options: RequestOptions::from($options));

        return $this->http->request($request, Readers::envelope(KnowledgeFolder::from(...)));
    }

    /**
     * Deletes a folder with every document and folder in it. One that agents search, or whose documents they use, raises a conflict naming them, unless `detach` takes it all off them.
     *
     * @param DeleteFolderParams $query
     *     - detach: Take the folder and its documents off the agents that use them. Without this, one in use raises a conflict naming them.
     * @param CallOptions $options
     */
    public function delete(int|string $folder, array $query = [], array $options = []): void
    {
        $query = Params::check('knowledgeBase->folders->delete', $query, self::DELETE_FOLDER_PARAMS);
        $request = new APIRequest('DELETE', '/knowledge-base/folders/{folder}', RetryClass::Safe, ['folder' => (string) $folder], query: $query, options: RequestOptions::from($options));

        $this->http->request($request, Readers::nothing());
    }
}
