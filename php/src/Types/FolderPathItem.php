<?php

declare(strict_types=1);

namespace Naiuz\Types;

use Naiuz\Core\Fields;

/**
 * One folder on the way to a folder.
 */
final readonly class FolderPathItem extends ApiObject
{
    /**
     * @param int $id The folder's id.
     * @param string $name Its name.
     */
    private function __construct(
        \stdClass $sent,
        public int $id,
        public string $name,
    ) {
        parent::__construct($sent);
    }

    /**
     * @param \stdClass|array<string, mixed> $data
     *
     * @throws \UnexpectedValueException when a field the API always sends is missing or has another type
     */
    public static function from(\stdClass|array $data): self
    {
        $fields = Fields::of($data);

        return new self(
            $fields->object(),
            $fields->int('id'),
            $fields->string('name'),
        );
    }
}
