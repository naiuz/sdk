import type {Uploadable} from "./uploads";

/** An agent that uses a document. */
export interface DocumentUser {
    /** The agent's id. */
    id: string;
    /** The agent's name. */
    name: string;
    /** Whether its live version uses it. */
    published: boolean;
}

/** A question and its answer. */
export interface DocumentPair {
    /** The question. */
    question: string;
    /** Its answer. */
    answer: string;
}

/** A document agents answer from. */
export interface KnowledgeDocument {
    /** The document's id, `doc_…`. */
    id: string;
    /** The folder it sits in, `fld_…`, or null at the top of the knowledge base. */
    folder_id: string | null;
    /** Its name. */
    name: string;
    /** `pdf`, `docx`, `txt`, `xlsx`, `csv`, `text`, `qa`, `website`, `google_doc` or `google_sheet`. */
    kind: string;
    /** How far reading it has got, such as `processing` or `ready`. */
    status: string;
    /** Why reading it failed. */
    failure_reason: string | null;
    /** Whether agents can find it. */
    searchable: boolean;
    /** A link's address. */
    source_url: string | null;
    /** How far a website is read. */
    crawl_scope: string | null;
    /** When a link was last read. */
    last_fetched_at: string | null;
    /** When a link is next read. */
    next_refresh_at: string | null;
    /** Its size. */
    bytes: number;
    /** Its characters. */
    char_count: number;
    /** Its pages. */
    page_count: number;
    /** A spreadsheet's rows. */
    row_count: number;
    /** The pages read from images. */
    ocr_pages: number;
    /** The passages it was split into. */
    chunk_count: number;
    /** Whether it was cut short. */
    truncated: boolean;
    /** A website's pages read so far. */
    pages_done: number;
    /** A website's pages found so far. */
    pages_total: number;
    /** How many characters over the limit it was. */
    refused_char_count: number | null;
    /** When it was added. */
    created_at: string | null;
    /** When it last changed. */
    updated_at: string | null;
    /** The agents that use it. */
    used_by: DocumentUser[];
    /** A text document's text. */
    text?: string | null;
    /** A questions document's pairs. */
    pairs?: DocumentPair[] | null;
}

/** How much of its room for documents an organization has used, in characters. */
export interface KnowledgeUsage {
    /** The characters its documents hold. */
    used: number;
    /** The characters its documents may hold. */
    limit: number;
    /** The characters of documents an agent can use with `always`, which are in its prompt on every turn. */
    always_limit: number;
}

/** What `knowledgeBase.list` takes. */
export interface ListDocumentsParams {
    /** How many, from 1 to 100 (50 when left out). */
    limit?: number | null;
    /** A page's `next_cursor`, to start from the page after it. */
    cursor?: string | null;
}

/** A question and its answer. */
export interface DocumentPairParam {
    /** The question. */
    question: string;
    /** Its answer. */
    answer: string;
}

/** What `createTextDocument` takes. */
export interface CreateTextDocumentRequest {
    /** The document's name. */
    name: string;
    /** Its text, up to 300,000 characters. */
    text: string;
    /** The folder it goes in, `fld_…`. Leave it out for the top of the knowledge base. */
    folder_id?: string | null;
}

/** What `createQaDocument` takes. */
export interface CreateQaDocumentRequest {
    /** The document's name. */
    name: string;
    /** Up to 2,000 pairs of `question` and `answer`. */
    pairs: DocumentPairParam[];
    /** The folder it goes in, `fld_…`. Leave it out for the top of the knowledge base. */
    folder_id?: string | null;
}

/** What `createLinkDocument` takes. */
export interface CreateLinkDocumentRequest {
    /** An https address. */
    url: string;
    /** How far to read a website: this `page`, or the whole `site`. */
    crawl_scope?: string | null;
    /** The document's name, up to 255 characters. The address's host when left out. */
    name?: string | null;
    /** The folder it goes in, `fld_…`. Leave it out for the top of the knowledge base. */
    folder_id?: string | null;
}

/** What `createFileDocument` takes. */
export interface CreateFileDocumentRequest {
    /** A PDF, a Word document, a spreadsheet or a text file. */
    file: Uploadable;
    /** The document's name, up to 255 characters. The file's when left out. */
    name?: string | null;
    /** The folder it goes in, `fld_…`. Leave it out for the top of the knowledge base. */
    folder_id?: string | null;
}

/** What `updateDocument` takes. */
export interface UpdateDocumentRequest {
    /** The document's name. */
    name?: string;
    /** A text document's text. */
    text?: string;
    /** A questions document's pairs. */
    pairs?: DocumentPairParam[];
    /** The folder it moves to, `fld_…`, or null for the top of the knowledge base. Leave it out to keep it where it is. */
    folder_id?: string | null;
    /** How far to read a website: this `page`, or the whole `site`. */
    crawl_scope?: string;
}

/** What `deleteDocument` takes. */
export interface DeleteDocumentParams {
    /** Take it off the agents that use it. Without this, one in use raises a conflict naming them. */
    detach?: boolean | null;
}

/** An agent that searches a folder. */
export interface FolderUser {
    /** The agent's id. */
    id: string;
    /** The agent's name. */
    name: string;
    /** Whether its live version searches it. */
    published: boolean;
}

/** One folder on the way to a folder. */
export interface FolderPathItem {
    /** The folder's id, `fld_…`. */
    id: string;
    /** Its name. */
    name: string;
}

/** A folder of documents. */
export interface KnowledgeFolder {
    /** The folder's id, `fld_…`. */
    id: string;
    /** Its name. */
    name: string;
    /** The folder it sits in, `fld_…`, or null at the top of the knowledge base. */
    parent_id: string | null;
    /** The folders from the top down to this one, itself included. */
    path: FolderPathItem[];
    /** The documents it holds itself, not those in its folders. */
    document_count: number;
    /** The folders it holds itself, not those inside them. */
    folder_count: number;
    /** When it was added. */
    created_at: string | null;
    /** When it last changed. */
    updated_at: string | null;
    /** The agents that search it. */
    used_by: FolderUser[];
}

/** What `knowledgeBase.folders.list` takes. */
export interface ListFoldersParams {
    /** How many, from 1 to 100 (50 when left out). */
    limit?: number | null;
    /** A page's `next_cursor`, to start from the page after it. */
    cursor?: string | null;
}

/** What `createFolder` takes. */
export interface CreateFolderRequest {
    /** The folder's name, up to 255 characters. */
    name: string;
    /** The folder it goes in, `fld_…`. Leave it out, or send null, for the top. */
    parent_id?: string | null;
}

/** What `updateFolder` takes. */
export interface UpdateFolderRequest {
    /** The folder's name, up to 255 characters. */
    name?: string;
    /** The folder it moves into, `fld_…`, or null for the top. Leave it out to keep it where it is. */
    parent_id?: string | null;
}

/** What `deleteFolder` takes. */
export interface DeleteFolderParams {
    /** Take the folder and its documents off the agents that use them. Without this, one in use raises a conflict naming them. */
    detach?: boolean | null;
}
