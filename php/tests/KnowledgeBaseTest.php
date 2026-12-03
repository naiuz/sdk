<?php

declare(strict_types=1);

namespace Naiuz\Tests;

use Naiuz\Tests\Support\Clients;
use Naiuz\Tests\Support\MockClient;
use Naiuz\Tests\Support\Replies;
use Naiuz\Tests\Support\Spec;

final class KnowledgeBaseTest extends TestCase
{
    public function test_list_pages_through_the_documents(): void
    {
        [$api, $ids] = self::twoPages('listDocuments', 'doc_01JDJV0XRA8K4Q2W6M3T9Z5B7D');
        $seen = [];
        foreach (Clients::on($api)->knowledgeBase->list(['limit' => 1]) as $document) {
            $seen[] = $document->id;
        }
        self::assertSame($ids, $seen);
        self::assertSame(['/api/v1/knowledge-base?limit=1', '/api/v1/knowledge-base?limit=1&cursor=c2'], self::paths($api));
    }

    public function test_folders_list_pages_through_the_folders(): void
    {
        [$api, $ids] = self::twoPages('listFolders', 'fld_01JDJV0W9R3T5V7X1Z2B4D6F8H');
        $first = Clients::on($api)->knowledgeBase->folders->list(['limit' => 1]);
        self::assertSame([[$ids[0]], true], [array_map(static fn($folder): string => $folder->id, $first->data), $first->hasNextPage()]);
        $second = $first->nextPage();
        self::assertSame([[$ids[1]], false], [array_map(static fn($folder): string => $folder->id, $second->data), $second->hasNextPage()]);
        self::assertSame(['/api/v1/knowledge-base/folders?limit=1', '/api/v1/knowledge-base/folders?limit=1&cursor=c2'], self::paths($api));
    }

    public function test_usage_reads_how_much_of_its_room_the_organization_has_used(): void
    {
        $api = new MockClient(Replies::envelope(['used' => 184200, 'limit' => 5000000, 'always_limit' => 8000], 'req-usage'));
        $usage = Clients::on($api)->knowledgeBase->usage();
        self::assertSame([184200, 5000000, 8000, 'req-usage'], [$usage->used, $usage->limit, $usage->always_limit, $usage->request_id]);
        self::assertSame(['GET', '/api/v1/knowledge-base/usage'], [$api->requests[0]->getMethod(), $api->requests[0]->getUri()->getPath()]);
    }

    public function test_a_document_and_a_folder_are_addressed_by_their_public_ids(): void
    {
        $document = self::itemOf('listDocuments');
        $folder = self::itemOf('listFolders');
        $api = new MockClient(Replies::envelope($document), Replies::envelope($folder));
        $client = Clients::on($api);
        $client->knowledgeBase->retrieve(self::idOf($document));
        $client->knowledgeBase->folders->retrieve(self::idOf($folder));
        self::assertSame(
            ['/api/v1/knowledge-base/' . self::idOf($document), '/api/v1/knowledge-base/folders/' . self::idOf($folder)],
            array_map(static fn($request): string => $request->getUri()->getPath(), $api->requests),
        );
    }

    public function test_tools_list_pages_through_the_tools(): void
    {
        [$api, $ids] = self::twoPages('listTools', 'tool_01JDJV1F3M7N2P8Q4R6S9T0V5X');
        $seen = [];
        foreach (Clients::on($api)->tools->list(['limit' => 1]) as $tool) {
            $seen[] = $tool->id;
        }
        self::assertSame($ids, $seen);
        self::assertSame(['/api/v1/tools?limit=1', '/api/v1/tools?limit=1&cursor=c2'], self::paths($api));
    }

    public function test_webhooks_list_pages_through_the_endpoints(): void
    {
        [$api, $ids] = self::twoPages('listWebhookEndpoints', 'whe_01JDJV2C5D7E9F1G3H6J8K0M2P');
        $seen = [];
        foreach (Clients::on($api)->webhooks->list(['limit' => 1]) as $endpoint) {
            $seen[] = $endpoint->id;
        }
        self::assertSame($ids, $seen);
        self::assertSame(['/api/v1/webhooks?limit=1', '/api/v1/webhooks?limit=1&cursor=c2'], self::paths($api));
    }

    /**
     * The first item of an operation's basic fixture: a whole, valid one.
     *
     * @return array<mixed>
     */
    private static function itemOf(string $operationId): array
    {
        $item = Spec::at(Spec::read("fixtures/{$operationId}/basic.json"), 'response', 'body', 'json', 'data', '0');
        self::assertIsArray($item);

        return $item;
    }

    /** @param array<mixed> $item */
    private static function idOf(array $item): string
    {
        self::assertIsString($item['id']);

        return $item['id'];
    }

    /**
     * Two pages of one item each: the first points at `c2`, the second is the last.
     *
     * @return array{MockClient, list<string>}
     */
    private static function twoPages(string $operationId, string $secondId): array
    {
        $first = self::itemOf($operationId);
        $second = ['id' => $secondId] + $first;
        $api = new MockClient(
            Replies::json(200, ['data' => [$first], 'next_cursor' => 'c2', 'request_id' => 'r1']),
            Replies::json(200, ['data' => [$second], 'next_cursor' => null, 'request_id' => 'r2']),
        );

        return [$api, [self::idOf($first), $secondId]];
    }

    /** @return list<string> */
    private static function paths(MockClient $api): array
    {
        return array_map(static fn($request): string => $request->getUri()->getPath() . '?' . $request->getUri()->getQuery(), $api->requests);
    }
}
