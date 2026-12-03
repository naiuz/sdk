# Written by scripts/unasync.py from src/naiuz/_async/resources/tools.py. Edit that file, then run the script.
"""The tools agents can use."""

from __future__ import annotations

from collections.abc import Mapping

from ..._request import NOT_GIVEN, APIRequest, NotGiven, RequestOptions, given
from ..._response import read_envelope, read_nothing
from ...types.tools import Tool
from .._io import Page, paginate, to_raw
from .._resource import APIResource


class Tools(APIResource):
    """The tools agents can use."""

    @property
    def with_raw_response(self) -> ToolsWithRawResponse:
        """These methods, each returning a RawResponse: the result with its answer's status and headers."""
        return ToolsWithRawResponse(self)

    def list(
        self,
        *,
        limit: int | None = None,
        cursor: str | None = None,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> Page[Tool]:
        """Your organization's tools, the newest first, a page at a time.

        Loop over the result for every tool, each page fetched when the loop reaches it.

        Args:
            limit: How many, from 1 to 100 (50 when left out).
            cursor: A page's `next_cursor`, to start from the page after it.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        query = {"limit": limit, "cursor": cursor}
        return paginate(self._http, APIRequest("GET", "/tools", "safe", query=query, options=options), Tool)

    def retrieve(
        self,
        tool: str,
        *,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> Tool:
        """One tool, with its config.

        Secrets appear by id, never by value.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        request = APIRequest("GET", "/tools/{tool}", "safe", path_params={"tool": tool}, options=options)
        return self._http.request(request, read_envelope(Tool))

    def create(
        self,
        *,
        kind: str,
        name: str,
        description: str,
        config: Mapping[str, object],
        last_test_status: str | NotGiven | None = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> Tool:
        """Creates a webhook tool, which calls your systems, or a client tool, which runs in your page.

        Args:
            kind: A `webhook` our servers call, or a `client` tool your page runs.
            name: Its name: small letters, digits and `_`.
            description: What it does and when to use it, for the model to read.
            config: For `webhook`: `method` and `url`, with `parameters` holding `path`, `query` and `body` lists, each
                parameter a `name`, a `source` (`model` for what the agent fills in, `fixed`, `variable` or `secret`),
                and its `type`, `required` and `description`. Also `headers`, `auth`, `response` and `timeout_s`, from 5
                to 120. For `client`: `parameters`, a list of `name`, `type`, `required` and `description`, with
                `wait_for_result` and `timeout_s`, from 1 to 120. A `client` tool can send `{}`.
            last_test_status: The result of a test this config passed.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(kind=kind, name=name, description=description, config=config, last_test_status=last_test_status)
        request = APIRequest("POST", "/tools", "once", body=body, options=options)
        return self._http.request(request, read_envelope(Tool))

    def update(
        self,
        tool: str,
        *,
        kind: str,
        name: str,
        description: str,
        config: Mapping[str, object],
        last_test_status: str | NotGiven | None = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> Tool:
        """Replaces a tool.

        Agents that use it get the change when it's saved.

        Args:
            kind: A `webhook` our servers call, or a `client` tool your page runs.
            name: Its name.
            description: What it does and when to use it.
            config: For `webhook`: `method` and `url`, with `parameters` holding `path`, `query` and `body` lists, each
                parameter a `name`, a `source` (`model` for what the agent fills in, `fixed`, `variable` or `secret`),
                and its `type`, `required` and `description`. Also `headers`, `auth`, `response` and `timeout_s`, from 5
                to 120. For `client`: `parameters`, a list of `name`, `type`, `required` and `description`, with
                `wait_for_result` and `timeout_s`, from 1 to 120. A `client` tool can send `{}`.
            last_test_status: The result of a test this config passed.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(kind=kind, name=name, description=description, config=config, last_test_status=last_test_status)
        request = APIRequest("PUT", "/tools/{tool}", "safe", path_params={"tool": tool}, body=body, options=options)
        return self._http.request(request, read_envelope(Tool))

    def delete(
        self,
        tool: str,
        *,
        detach: bool | None = None,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> None:
        """Deletes a tool.

        Args:
            detach: Take it off the agents that use it. Without this, one in use raises a conflict naming them.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        query = {"detach": detach}
        request = APIRequest(
            "DELETE", "/tools/{tool}", "safe", path_params={"tool": tool}, query=query, options=options
        )
        self._http.request(request, read_nothing)


class ToolsWithRawResponse:
    """Tools: these methods, each returning a RawResponse: the result with its status and headers."""

    def __init__(self, tools: Tools) -> None:
        self.list = to_raw(tools.list)
        self.retrieve = to_raw(tools.retrieve)
        self.create = to_raw(tools.create)
        self.update = to_raw(tools.update)
        self.delete = to_raw(tools.delete)
