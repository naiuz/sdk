<?php

declare(strict_types=1);

namespace Naiuz\Resources;

use Naiuz\Core\APIRequest;
use Naiuz\Core\HttpClient;
use Naiuz\Core\Params;
use Naiuz\Core\Readers;
use Naiuz\Core\RequestOptions;
use Naiuz\Core\RetryClass;
use Naiuz\Page;
use Naiuz\Types\KnowledgeFolder;

/**
 * The folders the knowledge base's documents sit in.
 *
 * @phpstan-type ListFoldersParams array{limit?: int|null, cursor?: string|null}
 * @phpstan-type CreateFolderRequest array{name: string, parent_id?: string|null}
 * @phpstan-type UpdateFolderRequest array{name?: string, parent_id?: string|null}
 * @phpstan-type DeleteFolderParams array{detach?: bool|null}
 * @phpstan-import-type CallOptions from RequestOptions
 */
readonly class KnowledgeBaseFolders
{
    private const LIST_FOLDERS_PARAMS = ['limit', 'cursor'];
    private const CREATE_FOLDER_REQUEST = ['name', 'parent_id'];
    private const UPDATE_FOLDER_REQUEST = ['name', 'parent_id'];
    private const DELETE_FOLDER_PARAMS = ['detach'];

    /** @internal */
    public function __construct(private HttpClient $http) {}

    /**
     * Your organization's folders, the newest first. A folder with no `parent_id` sits at the top; `path` runs from the top down to the folder itself. Loop over the result for every folder, each page fetched when the loop reaches it.
     *
     * @param ListFoldersParams $query
     *     - limit: How many, from 1 to 100 (50 when left out).
     *     - cursor: A page's `next_cursor`, to start from the page after it.
     * @param CallOptions $options
     *
     * @return Page<KnowledgeFolder>
     */
    public function list(array $query = [], array $options = []): Page
    {
        $query = Params::check('knowledgeBase->folders->list', $query, self::LIST_FOLDERS_PARAMS);
        $request = new APIRequest('GET', '/knowledge-base/folders', RetryClass::Safe, query: $query, options: RequestOptions::from($options));

        return Page::fetch($this->http, $request, KnowledgeFolder::from(...));
    }

    /**
     * One folder: where it sits, how many documents and folders it holds itself, and the agents that search it.
     *
     * @param CallOptions $options
     */
    public function retrieve(string $folder, array $options = []): KnowledgeFolder
    {
        $request = new APIRequest('GET', '/knowledge-base/folders/{folder}', RetryClass::Safe, ['folder' => $folder], options: RequestOptions::from($options));

        return $this->http->request($request, Readers::envelope(KnowledgeFolder::from(...)));
    }

    /**
     * Adds a folder at the top of the knowledge base, or inside another. Two folders in one place can't share a name, whatever its case, and folders sit up to 10 deep.
     *
     * @param CreateFolderRequest $params
     *     - name: The folder's name, up to 255 characters.
     *     - parent_id: The folder it goes in, `fld_…`. Leave it out, or send null, for the top.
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
     *     - parent_id: The folder it moves into, `fld_…`, or null for the top. Leave it out to keep it where it is.
     * @param CallOptions $options
     */
    public function update(string $folder, array $params = [], array $options = []): KnowledgeFolder
    {
        $body = Params::check('knowledgeBase->folders->update', $params, self::UPDATE_FOLDER_REQUEST);
        $request = new APIRequest('PUT', '/knowledge-base/folders/{folder}', RetryClass::Safe, ['folder' => $folder], body: $body, options: RequestOptions::from($options));

        return $this->http->request($request, Readers::envelope(KnowledgeFolder::from(...)));
    }

    /**
     * Deletes a folder with every document and folder in it. One that agents search, or whose documents they use, raises a conflict naming them, unless `detach` takes it all off them.
     *
     * @param DeleteFolderParams $query
     *     - detach: Take the folder and its documents off the agents that use them. Without this, one in use raises a conflict naming them.
     * @param CallOptions $options
     */
    public function delete(string $folder, array $query = [], array $options = []): void
    {
        $query = Params::check('knowledgeBase->folders->delete', $query, self::DELETE_FOLDER_PARAMS);
        $request = new APIRequest('DELETE', '/knowledge-base/folders/{folder}', RetryClass::Safe, ['folder' => $folder], query: $query, options: RequestOptions::from($options));

        $this->http->request($request, Readers::nothing());
    }
}
