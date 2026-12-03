import {describe, expect, it} from "vitest";
import {testClient} from "../helpers/client";
import {envelope, json, mockFetch} from "../helpers/mock-fetch";

const doc = {id: "doc_01JDJV0XRA8K4Q2W6M3T9Z5B7C", folder_id: null, name: "Yetkazib berish"};
const folder = {id: "fld_01JDJV0Y4E2G6H8J0K3M5N7P9Q", name: "Narxlar", parent_id: null, path: []};
const tool = {id: "tool_01JDJV1F3M7N2P8Q4R6S9T0V5W", name: "check_order"};
const endpoint = {id: "whe_01JDJV2C5D7E9F1G3H6J8K0M2N", url: "https://shop.uz/hooks"};

/** Two pages of one item each: the first points at `c2`, the second is the last. */
function twoPages<T extends {id: string}>(first: T, second: T) {
    return mockFetch(json(200, {data: [first], next_cursor: "c2", request_id: "r1"}), json(200, {data: [second], next_cursor: null, request_id: "r2"}));
}

describe("knowledgeBase", () => {
    it("list() pages through the documents", async () => {
        const {fetch, requests} = twoPages(doc, {...doc, id: "doc_01JDJV0XRA8K4Q2W6M3T9Z5B7D"});
        const ids: string[] = [];
        for await (const item of testClient(fetch).knowledgeBase.list({limit: 1})) ids.push(item.id);
        expect(ids).toEqual([doc.id, "doc_01JDJV0XRA8K4Q2W6M3T9Z5B7D"]);
        expect(requests.map((request) => `${request.url.pathname}${request.url.search}`)).toEqual(["/api/v1/knowledge-base?limit=1", "/api/v1/knowledge-base?limit=1&cursor=c2"]);
    });

    it("folders.list() pages through the folders", async () => {
        const {fetch, requests} = twoPages(folder, {...folder, id: "fld_01JDJV0W9R3T5V7X1Z2B4D6F8H"});
        const page = await testClient(fetch).knowledgeBase.folders.list({limit: 1});
        expect(page.data.map((item) => item.id)).toEqual([folder.id]);
        expect(page.hasNextPage()).toBe(true);
        const next = await page.nextPage();
        expect(next.data.map((item) => item.id)).toEqual(["fld_01JDJV0W9R3T5V7X1Z2B4D6F8H"]);
        expect(next.hasNextPage()).toBe(false);
        expect(requests.map((request) => `${request.url.pathname}${request.url.search}`)).toEqual(["/api/v1/knowledge-base/folders?limit=1", "/api/v1/knowledge-base/folders?limit=1&cursor=c2"]);
    });

    it("usage() reads how much of its room the organization has used", async () => {
        const {fetch, requests} = mockFetch(envelope({used: 184200, limit: 5000000, always_limit: 8000}, "req-usage"));
        const usage = await testClient(fetch).knowledgeBase.usage();
        expect(usage).toMatchObject({used: 184200, limit: 5000000, always_limit: 8000, request_id: "req-usage"});
        expect(`${String(requests[0]?.method)} ${String(requests[0]?.url.pathname)}`).toBe("GET /api/v1/knowledge-base/usage");
    });

    it("addresses a document and a folder by their public ids", async () => {
        const {fetch, requests} = mockFetch(envelope(doc), envelope(folder));
        const client = testClient(fetch);
        await client.knowledgeBase.retrieve(doc.id);
        await client.knowledgeBase.folders.retrieve(folder.id);
        expect(requests.map((request) => request.url.pathname)).toEqual([`/api/v1/knowledge-base/${doc.id}`, `/api/v1/knowledge-base/folders/${folder.id}`]);
    });
});

describe("tools and webhooks", () => {
    it("tools.list() pages through the tools", async () => {
        const {fetch, requests} = twoPages(tool, {...tool, id: "tool_01JDJV1F3M7N2P8Q4R6S9T0V5X"});
        const ids: string[] = [];
        for await (const item of testClient(fetch).tools.list({limit: 1})) ids.push(item.id);
        expect(ids).toEqual([tool.id, "tool_01JDJV1F3M7N2P8Q4R6S9T0V5X"]);
        expect(requests.map((request) => request.url.search)).toEqual(["?limit=1", "?limit=1&cursor=c2"]);
    });

    it("webhooks.list() pages through the endpoints", async () => {
        const {fetch, requests} = twoPages(endpoint, {...endpoint, id: "whe_01JDJV2C5D7E9F1G3H6J8K0M2P"});
        const ids: string[] = [];
        for await (const item of testClient(fetch).webhooks.list({limit: 1})) ids.push(item.id);
        expect(ids).toEqual([endpoint.id, "whe_01JDJV2C5D7E9F1G3H6J8K0M2P"]);
        expect(requests.map((request) => request.url.search)).toEqual(["?limit=1", "?limit=1&cursor=c2"]);
    });
});
