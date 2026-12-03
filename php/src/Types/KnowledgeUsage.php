<?php

declare(strict_types=1);

namespace Naiuz\Types;

use Naiuz\Core\Fields;

/**
 * How much of its room for documents an organization has used, in characters.
 */
final readonly class KnowledgeUsage extends ApiObject
{
    /**
     * @param int $used The characters its documents hold.
     * @param int $limit The characters its documents may hold.
     * @param int $always_limit The characters of documents an agent can use with `always`, which are in its prompt on every turn.
     * @param string|null $request_id The request's ID, to quote to support: the answer's `request_id`, else its
     *     `X-Request-Id` header. It isn't a field: toArray() and json_encode() leave it out.
     */
    private function __construct(
        \stdClass $sent,
        public int $used,
        public int $limit,
        public int $always_limit,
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
            $fields->int('used'),
            $fields->int('limit'),
            $fields->int('always_limit'),
            $request_id,
        );
    }
}
