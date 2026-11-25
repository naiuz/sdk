"""The documents agents answer from."""

from __future__ import annotations

from collections.abc import Mapping, Sequence

from ..._request import NOT_GIVEN, APIRequest, NotGiven, RequestOptions, given
from ..._response import read_envelope, read_nothing
from ..._uploads import Form, Uploadable
from ...types.knowledge_base import (
    DocumentPairParam,
    KnowledgeDocument,
    KnowledgeDocuments,
    KnowledgeFolder,
    KnowledgeFolders,
)
from .._http import AsyncHttpClient
from .._io import to_raw
from .._resource import AsyncAPIResource


class AsyncKnowledgeBaseFolders(AsyncAPIResource):
    """The folders the knowledge base's documents sit in."""

    @property
    def with_raw_response(self) -> AsyncKnowledgeBaseFoldersWithRawResponse:
        """These methods, each returning a RawResponse: the result with its answer's status and headers."""
        return AsyncKnowledgeBaseFoldersWithRawResponse(self)

    async def list(
        self,
        *,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeFolders:
        """Every folder your organization has, by name.

        A folder with no `parent_id` sits at the top; `path` runs from the top down to the folder itself.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        request = APIRequest("GET", "/knowledge-base/folders", "safe", options=options)
        return await self._http.request(request, read_envelope(KnowledgeFolders))

    async def retrieve(
        self,
        folder: str | int,
        *,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeFolder:
        """One folder: where it sits, how many documents and folders it holds itself, and the agents that search it."""
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        request = APIRequest(
            "GET", "/knowledge-base/folders/{folder}", "safe", path_params={"folder": str(folder)}, options=options
        )
        return await self._http.request(request, read_envelope(KnowledgeFolder))

    async def create(
        self,
        *,
        name: str,
        parent_id: int | NotGiven | None = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeFolder:
        """Adds a folder at the top of the knowledge base, or inside another.

        Two folders in one place can't share a name, whatever its case, and folders sit up to 10 deep.

        Args:
            name: The folder's name, up to 255 characters.
            parent_id: The folder it goes in. Leave it out, or pass None, for the top.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(name=name, parent_id=parent_id)
        request = APIRequest("POST", "/knowledge-base/folders", "once", body=body, options=options)
        return await self._http.request(request, read_envelope(KnowledgeFolder))

    async def update(
        self,
        folder: str | int,
        *,
        name: str | NotGiven = NOT_GIVEN,
        parent_id: int | NotGiven | None = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeFolder:
        """Renames a folder, or moves it with everything in it: into another folder, or to the top.

        `parent_id` None moves it to the top, and leaving it out keeps it where it is. A folder can't move into itself
        or a folder inside it.

        Args:
            name: The folder's name, up to 255 characters.
            parent_id: The folder it moves into, or None for the top. Leave it out to keep it where it is.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(name=name, parent_id=parent_id)
        request = APIRequest(
            "PUT",
            "/knowledge-base/folders/{folder}",
            "safe",
            path_params={"folder": str(folder)},
            body=body,
            options=options,
        )
        return await self._http.request(request, read_envelope(KnowledgeFolder))

    async def delete(
        self,
        folder: str | int,
        *,
        detach: bool | None = None,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> None:
        """Deletes a folder with every document and folder in it.

        One that agents search, or whose documents they use, raises a conflict naming them, unless `detach` takes it
        all off them.

        Args:
            detach: Take the folder and its documents off the agents that use them. Without this, one in use raises a
                conflict naming them.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        query = {"detach": detach}
        request = APIRequest(
            "DELETE",
            "/knowledge-base/folders/{folder}",
            "safe",
            path_params={"folder": str(folder)},
            query=query,
            options=options,
        )
        await self._http.request(request, read_nothing)


class AsyncKnowledgeBaseFoldersWithRawResponse:
    """KnowledgeBaseFolders: these methods, each returning a RawResponse: the result with its status and headers."""

    def __init__(self, folders: AsyncKnowledgeBaseFolders) -> None:
        self.list = to_raw(folders.list)
        self.retrieve = to_raw(folders.retrieve)
        self.create = to_raw(folders.create)
        self.update = to_raw(folders.update)
        self.delete = to_raw(folders.delete)


class AsyncKnowledgeBase(AsyncAPIResource):
    """The documents agents answer from."""

    folders: AsyncKnowledgeBaseFolders
    """The folders the documents sit in."""

    def __init__(self, http: AsyncHttpClient) -> None:
        super().__init__(http)
        self.folders = AsyncKnowledgeBaseFolders(http)

    @property
    def with_raw_response(self) -> AsyncKnowledgeBaseWithRawResponse:
        """These methods, each returning a RawResponse: the result with its answer's status and headers."""
        return AsyncKnowledgeBaseWithRawResponse(self)

    async def list(
        self,
        *,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeDocuments:
        """Your organization's documents, and how much of its room they use."""
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        request = APIRequest("GET", "/knowledge-base", "safe", options=options)
        return await self._http.request(request, read_envelope(KnowledgeDocuments))

    async def retrieve(
        self,
        document: str | int,
        *,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeDocument:
        """One document, and how far reading it has got."""
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        request = APIRequest(
            "GET", "/knowledge-base/{document}", "safe", path_params={"document": str(document)}, options=options
        )
        return await self._http.request(request, read_envelope(KnowledgeDocument))

    async def create_text(
        self,
        *,
        name: str,
        text: str,
        folder_id: int | NotGiven | None = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeDocument:
        """Adds text you type in.

        It's read in the background, and `status` says how far that's got.

        Args:
            name: The document's name.
            text: Its text, up to 300,000 characters.
            folder_id: The folder it goes in. Leave it out for the top of the knowledge base.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(name=name, text=text, folder_id=folder_id)
        request = APIRequest("POST", "/knowledge-base/text", "once", body=body, options=options)
        return await self._http.request(request, read_envelope(KnowledgeDocument))

    async def create_qa(
        self,
        *,
        name: str,
        pairs: Sequence[DocumentPairParam],
        folder_id: int | NotGiven | None = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeDocument:
        """Adds pairs of a question and its answer, each found on its own.

        Args:
            name: The document's name.
            pairs: Up to 2,000 pairs of `question` and `answer`.
            folder_id: The folder it goes in. Leave it out for the top of the knowledge base.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(name=name, pairs=pairs, folder_id=folder_id)
        request = APIRequest("POST", "/knowledge-base/qa", "once", body=body, options=options)
        return await self._http.request(request, read_envelope(KnowledgeDocument))

    async def create_link(
        self,
        *,
        url: str,
        crawl_scope: str | NotGiven | None = NOT_GIVEN,
        name: str | NotGiven | None = NOT_GIVEN,
        folder_id: int | NotGiven | None = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeDocument:
        """Adds a website or a Google file by its address, which is read again every week.

        Args:
            url: An https address.
            crawl_scope: How far to read a website: this `page`, or the whole `site`.
            name: The document's name, up to 255 characters. The address's host when left out.
            folder_id: The folder it goes in. Leave it out for the top of the knowledge base.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(url=url, crawl_scope=crawl_scope, name=name, folder_id=folder_id)
        request = APIRequest("POST", "/knowledge-base/link", "once", body=body, options=options)
        return await self._http.request(request, read_envelope(KnowledgeDocument))

    async def create_file(
        self,
        *,
        file: Uploadable,
        name: str | NotGiven | None = NOT_GIVEN,
        folder_id: int | NotGiven | None = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeDocument:
        """Adds a file, sent as multipart/form-data.

        Args:
            file: A PDF, a Word document, a spreadsheet or a text file.
            name: The document's name, up to 255 characters. The file's when left out.
            folder_id: The folder it goes in. Leave it out for the top of the knowledge base.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        fields = given(file=file, name=name, folder_id=folder_id)
        form = Form(fields, files=("file",))
        request = APIRequest("POST", "/knowledge-base/file", "once", form=form, options=options)
        return await self._http.request(request, read_envelope(KnowledgeDocument))

    async def update(
        self,
        document: str | int,
        *,
        name: str | NotGiven = NOT_GIVEN,
        text: str | NotGiven = NOT_GIVEN,
        pairs: Sequence[DocumentPairParam] | NotGiven = NOT_GIVEN,
        folder_id: int | NotGiven | None = NOT_GIVEN,
        crawl_scope: str | NotGiven = NOT_GIVEN,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> KnowledgeDocument:
        """Changes the name, the folder it sits in (`folder_id`, None for the top), or what each kind holds.

        What changes the content is read again.

        Args:
            name: The document's name.
            text: A text document's text.
            pairs: A questions document's pairs.
            folder_id: The folder it moves to, or None for the top of the knowledge base. Leave it out to keep it
                where it is.
            crawl_scope: How far to read a website: this `page`, or the whole `site`.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        body = given(name=name, text=text, pairs=pairs, folder_id=folder_id, crawl_scope=crawl_scope)
        request = APIRequest(
            "PUT",
            "/knowledge-base/{document}",
            "safe",
            path_params={"document": str(document)},
            body=body,
            options=options,
        )
        return await self._http.request(request, read_envelope(KnowledgeDocument))

    async def refresh(
        self,
        document: str | int,
        *,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> None:
        """Reads a link document again now, or tries a file that failed again."""
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        request = APIRequest(
            "POST",
            "/knowledge-base/{document}/refresh",
            "safe",
            path_params={"document": str(document)},
            options=options,
        )
        await self._http.request(request, read_nothing)

    async def delete(
        self,
        document: str | int,
        *,
        detach: bool | None = None,
        timeout: float | None = None,
        max_retries: int | None = None,
        extra_headers: Mapping[str, str] | None = None,
    ) -> None:
        """Deletes a document.

        Args:
            detach: Take it off the agents that use it. Without this, one in use raises a conflict naming them.
        """
        options = RequestOptions(timeout=timeout, max_retries=max_retries, extra_headers=extra_headers)
        query = {"detach": detach}
        request = APIRequest(
            "DELETE",
            "/knowledge-base/{document}",
            "safe",
            path_params={"document": str(document)},
            query=query,
            options=options,
        )
        await self._http.request(request, read_nothing)


class AsyncKnowledgeBaseWithRawResponse:
    """KnowledgeBase: these methods, each returning a RawResponse: the result with its status and headers."""

    def __init__(self, knowledge_base: AsyncKnowledgeBase) -> None:
        self.list = to_raw(knowledge_base.list)
        self.retrieve = to_raw(knowledge_base.retrieve)
        self.create_text = to_raw(knowledge_base.create_text)
        self.create_qa = to_raw(knowledge_base.create_qa)
        self.create_link = to_raw(knowledge_base.create_link)
        self.create_file = to_raw(knowledge_base.create_file)
        self.update = to_raw(knowledge_base.update)
        self.refresh = to_raw(knowledge_base.refresh)
        self.delete = to_raw(knowledge_base.delete)
        self.folders = AsyncKnowledgeBaseFoldersWithRawResponse(knowledge_base.folders)
