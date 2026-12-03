# Written by scripts/unasync.py from tests/_async/test_knowledge_base.py. Edit that file, then run the script.
from typing import Any

import httpx

from naiuz.types import KnowledgeUsage
from tests.helpers import MockAPI, envelope, json_response
from tests.spec import read_spec

from .clients import client_for


def item_of(operation_id: str) -> dict[str, Any]:
    """The first item of an operation's basic fixture: a whole, valid one."""
    item: dict[str, Any] = read_spec(f"fixtures/{operation_id}/basic.json")["response"]["body"]["json"]["data"][0]
    return item


def two_pages(operation_id: str, second_id: str) -> tuple[MockAPI, list[str]]:
    """Two pages of one item each: the first points at `c2`, the second is the last."""
    first = item_of(operation_id)
    second = {**first, "id": second_id}

    def page(item: dict[str, Any], next_cursor: str | None, request_id: str) -> httpx.Response:
        return json_response(200, {"data": [item], "next_cursor": next_cursor, "request_id": request_id})

    return MockAPI(page(first, "c2", "r1"), page(second, None, "r2")), [first["id"], second_id]


def paths_of(api: MockAPI) -> list[str]:
    return [f"{request.url.path}?{request.url.query.decode()}" for request in api.requests]


def test_list_pages_through_the_documents() -> None:
    api, ids = two_pages("listDocuments", "doc_01JDJV0XRA8K4Q2W6M3T9Z5B7D")
    seen = [document.id for document in client_for(api).knowledge_base.list(limit=1)]
    assert seen == ids
    assert paths_of(api) == ["/api/v1/knowledge-base?limit=1", "/api/v1/knowledge-base?limit=1&cursor=c2"]


def test_folders_list_pages_through_the_folders() -> None:
    api, ids = two_pages("listFolders", "fld_01JDJV0W9R3T5V7X1Z2B4D6F8H")
    first = client_for(api).knowledge_base.folders.list(limit=1)
    assert ([folder.id for folder in first.data], first.has_next_page()) == ([ids[0]], True)
    second = first.next_page()
    assert ([folder.id for folder in second.data], second.has_next_page()) == ([ids[1]], False)
    assert paths_of(api) == [
        "/api/v1/knowledge-base/folders?limit=1",
        "/api/v1/knowledge-base/folders?limit=1&cursor=c2",
    ]


def test_usage_reads_how_much_of_its_room_the_organization_has_used() -> None:
    api = MockAPI(envelope({"used": 184200, "limit": 5000000, "always_limit": 8000}, "req-usage"))
    usage = client_for(api).knowledge_base.usage()
    assert isinstance(usage, KnowledgeUsage)
    assert (usage.used, usage.limit, usage.always_limit, usage.request_id) == (184200, 5000000, 8000, "req-usage")
    assert (api.requests[0].method, api.requests[0].url.path) == ("GET", "/api/v1/knowledge-base/usage")


def test_a_document_and_a_folder_are_addressed_by_their_public_ids() -> None:
    document, folder = item_of("listDocuments"), item_of("listFolders")
    api = MockAPI(envelope(document), envelope(folder))
    client = client_for(api)
    client.knowledge_base.retrieve(document["id"])
    client.knowledge_base.folders.retrieve(folder["id"])
    assert [request.url.path for request in api.requests] == [
        f"/api/v1/knowledge-base/{document['id']}",
        f"/api/v1/knowledge-base/folders/{folder['id']}",
    ]


def test_tools_list_pages_through_the_tools() -> None:
    api, ids = two_pages("listTools", "tool_01JDJV1F3M7N2P8Q4R6S9T0V5X")
    assert [tool.id for tool in client_for(api).tools.list(limit=1)] == ids
    assert paths_of(api) == ["/api/v1/tools?limit=1", "/api/v1/tools?limit=1&cursor=c2"]


def test_webhooks_list_pages_through_the_endpoints() -> None:
    api, ids = two_pages("listWebhookEndpoints", "whe_01JDJV2C5D7E9F1G3H6J8K0M2P")
    assert [endpoint.id for endpoint in client_for(api).webhooks.list(limit=1)] == ids
    assert paths_of(api) == ["/api/v1/webhooks?limit=1", "/api/v1/webhooks?limit=1&cursor=c2"]
