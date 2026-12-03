# Written by scripts/unasync.py from src/naiuz/_async/resources/webhooks.py. Edit that file, then run the script.
"""The addresses that hear of what agents and operators say."""

from __future__ import annotations

import hashlib
import hmac
import re
import time
from collections.abc import Mapping, Sequence

from ..._errors import WebhookVerificationError
from ..._request import NOT_GIVEN, APIRequest, NotGiven, RequestOptions, given
from ..._response import read_envelope, read_nothing
from ...types.webhooks import CreatedWebhookEndpoint, WebhookEndpoint, WebhookEvent
from .._io import Page, paginate, to_raw
from .._resource import APIResource

_TIMESTAMP = re.compile(r"[0-9]{1,20}")


class Webhooks(APIResource):
    """The addresses that hear of what agents and operators say."""

    @property
    def with_raw_response(self) -> WebhooksWithRawResponse:
        """These methods, each returning a RawResponse: the result with its answer's status and headers."""
        return WebhooksWithRawResponse(self)

    def list(
        self,
        *,
        limit: int | None = None,
        cursor: str | None = None,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> Page[WebhookEndpoint]:
        """Your organization's endpoints, a page at a time.

        A signing secret never appears here. Loop over the result for every endpoint, each page fetched when the loop
        reaches it.

        Args:
            limit: How many, from 1 to 100 (50 when left out).
            cursor: A page's `next_cursor`, to start from the page after it.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        query = {"limit": limit, "cursor": cursor}
        return paginate(
            self._http, APIRequest("GET", "/webhooks", "safe", query=query, options=options), WebhookEndpoint
        )

    def retrieve(
        self,
        endpoint: str,
        *,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> WebhookEndpoint:
        """One endpoint, and how its last delivery went."""
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        request = APIRequest("GET", "/webhooks/{endpoint}", "safe", path_params={"endpoint": endpoint}, options=options)
        return self._http.request(request, read_envelope(WebhookEndpoint))

    def create(
        self,
        *,
        url: str,
        events: Sequence[str],
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> CreatedWebhookEndpoint:
        """Adds an address to send events to, and returns its signing `secret`:

        the only time it's shown, so store it now. For owners and admins.

        Args:
            url: A public https address.
            events: `conversation.message.created` and `conversation.ended`.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(url=url, events=events)
        request = APIRequest("POST", "/webhooks", "once", body=body, options=options)
        return self._http.request(request, read_envelope(CreatedWebhookEndpoint))

    def update(
        self,
        endpoint: str,
        *,
        url: str | NotGiven = NOT_GIVEN,
        events: Sequence[str] | NotGiven = NOT_GIVEN,
        enabled: bool | NotGiven = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> WebhookEndpoint:
        """Changes the address or the events, or turns it off and on.

        Only what you pass is sent.

        Args:
            url: A public https address.
            events: What it hears of.
            enabled: On or off. Turning it on sends what was waiting.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(url=url, events=events, enabled=enabled)
        request = APIRequest(
            "PATCH", "/webhooks/{endpoint}", "safe", path_params={"endpoint": endpoint}, body=body, options=options
        )
        return self._http.request(request, read_envelope(WebhookEndpoint))

    def delete(
        self,
        endpoint: str,
        *,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> None:
        """Deletes an endpoint, with its deliveries."""
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        request = APIRequest(
            "DELETE", "/webhooks/{endpoint}", "safe", path_params={"endpoint": endpoint}, options=options
        )
        self._http.request(request, read_nothing)

    def verify(
        self,
        body: str | bytes,
        signature: str | None,
        secret: str,
        *,
        tolerance_seconds: float = 300,
        now: float | None = None,
    ) -> WebhookEvent:
        """Checks a webhook's `X-NeuronAI-Signature` header against the body as it arrived, and returns the event.

        Anything wrong raises WebhookVerificationError: answer 400 and do nothing with the body. A signature older than
        `tolerance_seconds` is refused, so a recorded delivery can't be played back later.

        Args:
            body: The body as it arrived, before it's parsed.
            signature: The `X-NeuronAI-Signature` header.
            secret: The endpoint's signing secret.
            tolerance_seconds: How old a signature may be.
            now: The time to check it against, in seconds since the epoch. Now by default.
        """
        if not secret:
            raise WebhookVerificationError("There's no signing secret to check against.")
        raw = body.encode(errors="replace") if isinstance(body, str) else body
        parts = [part.strip().partition("=") for part in (signature or "").split(",")]
        timestamps = [value for name, _, value in parts if name == "t"]
        candidates = [value for name, _, value in parts if name == "v1"]
        if len(timestamps) != 1 or not _TIMESTAMP.fullmatch(timestamps[0]) or not candidates:
            raise WebhookVerificationError("The signature header isn't one we send.")
        timestamp = timestamps[0]
        if abs((time.time() if now is None else now) - int(timestamp)) > tolerance_seconds:
            raise WebhookVerificationError("The signature is too old, or from the future.")
        expected = hmac.new(secret.encode(), timestamp.encode() + b"." + raw, hashlib.sha256).hexdigest().encode()
        if not any(hmac.compare_digest(expected, candidate.encode(errors="replace")) for candidate in candidates):
            raise WebhookVerificationError("The signature doesn't match the body.")
        try:
            return WebhookEvent.model_validate_json(raw)
        except ValueError as error:
            raise WebhookVerificationError("The signed body isn't an event.") from error


class WebhooksWithRawResponse:
    """Webhooks: these methods, each returning a RawResponse: the result with its status and headers."""

    def __init__(self, webhooks: Webhooks) -> None:
        self.list = to_raw(webhooks.list)
        self.retrieve = to_raw(webhooks.retrieve)
        self.create = to_raw(webhooks.create)
        self.update = to_raw(webhooks.update)
        self.delete = to_raw(webhooks.delete)
