<?php

declare(strict_types=1);

namespace Naiuz\Types;

use Naiuz\Core\Fields;

/**
 * A folder of documents.
 */
final readonly class KnowledgeFolder extends ApiObject
{
    /**
     * @param string $id The folder's id, `fld_…`.
     * @param string $name Its name.
     * @param string|null $parent_id The folder it sits in, `fld_…`, or null at the top of the knowledge base.
     * @param list<FolderPathItem> $path The folders from the top down to this one, itself included.
     * @param int $document_count The documents it holds itself, not those in its folders.
     * @param int $folder_count The folders it holds itself, not those inside them.
     * @param string|null $created_at When it was added.
     * @param string|null $updated_at When it last changed.
     * @param list<FolderUser> $used_by The agents that search it.
     * @param string|null $request_id The request's ID, to quote to support: the answer's `request_id` or
     *     `X-Request-Id` header; null inside a list. It isn't a field: toArray() and json_encode() leave it out.
     */
    private function __construct(
        \stdClass $sent,
        public string $id,
        public string $name,
        public ?string $parent_id,
        public array $path,
        public int $document_count,
        public int $folder_count,
        public ?string $created_at,
        public ?string $updated_at,
        public array $used_by,
        public ?string $request_id,
    ) {
        parent::__construct($sent);
    }

    /**
     * @param \stdClass|array<string, mixed> $data
     *
     * @throws \UnexpectedValueException when a field the API always sends is missing or has another type
     */
    public static function from(\stdClass|array $data, ?string $request_id = null): self
    {
        $fields = Fields::of($data);

        return new self(
            $fields->object(),
            $fields->string('id'),
            $fields->string('name'),
            $fields->nullableString('parent_id'),
            $fields->listOf('path', FolderPathItem::from(...)),
            $fields->int('document_count'),
            $fields->int('folder_count'),
            $fields->nullableString('created_at'),
            $fields->nullableString('updated_at'),
            $fields->listOf('used_by', FolderUser::from(...)),
            $request_id,
        );
    }
}
