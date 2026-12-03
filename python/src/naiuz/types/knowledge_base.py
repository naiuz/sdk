"""The documents agents answer from."""

from __future__ import annotations

from collections.abc import Sequence
from typing import TypedDict

from .._models import BaseModel, WithRequestId
from .._uploads import Uploadable


class DocumentPairParam(TypedDict):
    """A question and its answer."""

    question: str
    """The question."""
    answer: str
    """Its answer."""


class DocumentUser(BaseModel):
    """An agent that uses a document."""

    id: str
    """The agent's id."""
    name: str
    """The agent's name."""
    published: bool
    """Whether its live version uses it."""


class DocumentPair(BaseModel):
    """A question and its answer."""

    question: str
    """The question."""
    answer: str
    """Its answer."""


class KnowledgeDocument(WithRequestId):
    """A document agents answer from."""

    id: str
    """The document's id, `doc_…`."""
    folder_id: str | None
    """The folder it sits in, `fld_…`, or None at the top of the knowledge base."""
    name: str
    """Its name."""
    kind: str
    """`pdf`, `docx`, `txt`, `xlsx`, `csv`, `text`, `qa`, `website`, `google_doc` or `google_sheet`."""
    status: str
    """How far reading it has got, such as `processing` or `ready`."""
    failure_reason: str | None
    """Why reading it failed."""
    searchable: bool
    """Whether agents can find it."""
    source_url: str | None
    """A link's address."""
    crawl_scope: str | None
    """How far a website is read."""
    last_fetched_at: str | None
    """When a link was last read."""
    next_refresh_at: str | None
    """When a link is next read."""
    bytes: int
    """Its size."""
    char_count: int
    """Its characters."""
    page_count: int
    """Its pages."""
    row_count: int
    """A spreadsheet's rows."""
    ocr_pages: int
    """The pages read from images."""
    chunk_count: int
    """The passages it was split into."""
    truncated: bool
    """Whether it was cut short."""
    pages_done: int
    """A website's pages read so far."""
    pages_total: int
    """A website's pages found so far."""
    refused_char_count: int | None
    """How many characters over the limit it was."""
    created_at: str | None
    """When it was added."""
    updated_at: str | None
    """When it last changed."""
    used_by: list[DocumentUser]
    """The agents that use it."""
    text: str | None = None
    """A text document's text."""
    pairs: list[DocumentPair] | None = None
    """A questions document's pairs."""


class KnowledgeUsage(WithRequestId):
    """How much of its room for documents an organization has used, in characters."""

    used: int
    """The characters its documents hold."""
    limit: int
    """The characters its documents may hold."""
    always_limit: int
    """The characters of documents an agent can use with `always`, which are in its prompt on every turn."""


class _CreateTextDocumentFields(TypedDict):
    name: str
    """The document's name."""
    text: str
    """Its text, up to 300,000 characters."""


class CreateTextDocumentRequest(_CreateTextDocumentFields, total=False):
    """What `knowledge_base.create_text` takes, each as a keyword argument."""

    folder_id: str | None
    """The folder it goes in, `fld_…`. Leave it out for the top of the knowledge base."""


class _CreateQaDocumentFields(TypedDict):
    name: str
    """The document's name."""
    pairs: Sequence[DocumentPairParam]
    """Up to 2,000 pairs of `question` and `answer`."""


class CreateQaDocumentRequest(_CreateQaDocumentFields, total=False):
    """What `knowledge_base.create_qa` takes, each as a keyword argument."""

    folder_id: str | None
    """The folder it goes in, `fld_…`. Leave it out for the top of the knowledge base."""


class _CreateLinkDocumentFields(TypedDict):
    url: str
    """An https address."""


class CreateLinkDocumentRequest(_CreateLinkDocumentFields, total=False):
    """What `knowledge_base.create_link` takes, each as a keyword argument."""

    crawl_scope: str | None
    """How far to read a website: this `page`, or the whole `site`."""
    name: str | None
    """The document's name, up to 255 characters. The address's host when left out."""
    folder_id: str | None
    """The folder it goes in, `fld_…`. Leave it out for the top of the knowledge base."""


class _CreateFileDocumentFields(TypedDict):
    file: Uploadable
    """A PDF, a Word document, a spreadsheet or a text file."""


class CreateFileDocumentRequest(_CreateFileDocumentFields, total=False):
    """What `knowledge_base.create_file` takes, each as a keyword argument."""

    name: str | None
    """The document's name, up to 255 characters. The file's when left out."""
    folder_id: str | None
    """The folder it goes in, `fld_…`. Leave it out for the top of the knowledge base."""


class UpdateDocumentRequest(TypedDict, total=False):
    """What `knowledge_base.update` takes, each as a keyword argument."""

    name: str
    """The document's name."""
    text: str
    """A text document's text."""
    pairs: Sequence[DocumentPairParam]
    """A questions document's pairs."""
    folder_id: str | None
    """The folder it moves to, `fld_…`, or None for the top. Leave it out to keep it where it is."""
    crawl_scope: str
    """How far to read a website: this `page`, or the whole `site`."""


class FolderUser(BaseModel):
    """An agent that searches a folder."""

    id: str
    """The agent's id."""
    name: str
    """The agent's name."""
    published: bool
    """Whether its live version searches it."""


class FolderPathItem(BaseModel):
    """One folder on the way to a folder."""

    id: str
    """The folder's id, `fld_…`."""
    name: str
    """Its name."""


class KnowledgeFolder(WithRequestId):
    """A folder of documents."""

    id: str
    """The folder's id, `fld_…`."""
    name: str
    """Its name."""
    parent_id: str | None
    """The folder it sits in, `fld_…`, or None at the top of the knowledge base."""
    path: list[FolderPathItem]
    """The folders from the top down to this one, itself included."""
    document_count: int
    """The documents it holds itself, not those in its folders."""
    folder_count: int
    """The folders it holds itself, not those inside them."""
    created_at: str | None
    """When it was added."""
    updated_at: str | None
    """When it last changed."""
    used_by: list[FolderUser]
    """The agents that search it."""


class _CreateFolderFields(TypedDict):
    name: str
    """The folder's name, up to 255 characters."""


class CreateFolderRequest(_CreateFolderFields, total=False):
    """What `knowledge_base.folders.create` takes, each as a keyword argument."""

    parent_id: str | None
    """The folder it goes in, `fld_…`. Leave it out, or pass None, for the top."""


class UpdateFolderRequest(TypedDict, total=False):
    """What `knowledge_base.folders.update` takes, each as a keyword argument."""

    name: str
    """The folder's name, up to 255 characters."""
    parent_id: str | None
    """The folder it moves into, `fld_…`, or None for the top. Leave it out to keep it where it is."""
