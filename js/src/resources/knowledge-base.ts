import type {APIPromise} from "../core/api-promise";
import type {HttpClient, RequestOptions} from "../core/http";
import {readEnvelope, readNoContent, type WithRequestId} from "../core/parse";
import type {CreateFileDocumentRequest, CreateFolderRequest, CreateLinkDocumentRequest, CreateQaDocumentRequest, CreateTextDocumentRequest, DeleteDocumentParams, DeleteFolderParams, KnowledgeDocument, KnowledgeDocuments, KnowledgeFolder, KnowledgeFolders, UpdateDocumentRequest, UpdateFolderRequest} from "../types/knowledge-base";

/** The folders the knowledge base's documents sit in. */
export class KnowledgeBaseFolders {
    readonly #http: HttpClient;

    constructor(http: HttpClient) {
        this.#http = http;
    }

    /** Every folder your organization has, by name. A folder with no `parent_id` sits at the top; `path` runs from the top down to the folder itself. */
    list(options?: RequestOptions): APIPromise<WithRequestId<KnowledgeFolders>> {
        return this.#http.request({method: "GET", path: "/knowledge-base/folders", retry: "safe", options}, readEnvelope<KnowledgeFolders>);
    }

    /** One folder: where it sits, how many documents and folders it holds itself, and the agents that search it. */
    retrieve(folder: string | number, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeFolder>> {
        return this.#http.request({method: "GET", path: "/knowledge-base/folders/{folder}", pathParams: {folder: String(folder)}, retry: "safe", options}, readEnvelope<KnowledgeFolder>);
    }

    /** Adds a folder at the top of the knowledge base, or inside another. Two folders in one place can't share a name, whatever its case, and folders sit up to 10 deep. */
    create(params: CreateFolderRequest, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeFolder>> {
        return this.#http.request({method: "POST", path: "/knowledge-base/folders", body: params, retry: "once", options}, readEnvelope<KnowledgeFolder>);
    }

    /** Renames a folder, or moves it with everything in it: into another folder, or to the top with `parent_id` null. Leaving `parent_id` out keeps it where it is. A folder can't move into itself or a folder inside it. */
    update(folder: string | number, params: UpdateFolderRequest = {}, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeFolder>> {
        return this.#http.request({method: "PUT", path: "/knowledge-base/folders/{folder}", pathParams: {folder: String(folder)}, body: params, retry: "safe", options}, readEnvelope<KnowledgeFolder>);
    }

    /** Deletes a folder with every document and folder in it. One that agents search, or whose documents they use, raises a conflict naming them, unless `detach` takes it all off them. */
    delete(folder: string | number, params: DeleteFolderParams = {}, options?: RequestOptions): APIPromise<void> {
        return this.#http.request({method: "DELETE", path: "/knowledge-base/folders/{folder}", pathParams: {folder: String(folder)}, query: {...params}, retry: "safe", options}, readNoContent);
    }
}

/** The documents agents answer from. */
export class KnowledgeBase {
    readonly #http: HttpClient;
    /** The folders the documents sit in. */
    readonly folders: KnowledgeBaseFolders;

    constructor(http: HttpClient) {
        this.#http = http;
        this.folders = new KnowledgeBaseFolders(http);
    }

    /** Your organization's documents, and how much of its room they use. */
    list(options?: RequestOptions): APIPromise<WithRequestId<KnowledgeDocuments>> {
        return this.#http.request({method: "GET", path: "/knowledge-base", retry: "safe", options}, readEnvelope<KnowledgeDocuments>);
    }

    /** One document, and how far reading it has got. */
    retrieve(document: string | number, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeDocument>> {
        return this.#http.request({method: "GET", path: "/knowledge-base/{document}", pathParams: {document: String(document)}, retry: "safe", options}, readEnvelope<KnowledgeDocument>);
    }

    /** Adds text you type in. It's read in the background, and `status` says how far that's got. */
    createText(params: CreateTextDocumentRequest, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeDocument>> {
        return this.#http.request({method: "POST", path: "/knowledge-base/text", body: params, retry: "once", options}, readEnvelope<KnowledgeDocument>);
    }

    /** Adds pairs of a question and its answer, each found on its own. */
    createQa(params: CreateQaDocumentRequest, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeDocument>> {
        return this.#http.request({method: "POST", path: "/knowledge-base/qa", body: params, retry: "once", options}, readEnvelope<KnowledgeDocument>);
    }

    /** Adds a website or a Google file by its address, which is read again every week. */
    createLink(params: CreateLinkDocumentRequest, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeDocument>> {
        return this.#http.request({method: "POST", path: "/knowledge-base/link", body: params, retry: "once", options}, readEnvelope<KnowledgeDocument>);
    }

    /** Adds a file, sent as multipart/form-data. */
    createFile(params: CreateFileDocumentRequest, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeDocument>> {
        return this.#http.request({method: "POST", path: "/knowledge-base/file", multipart: {params, files: ["file"]}, retry: "once", options}, readEnvelope<KnowledgeDocument>);
    }

    /** Changes the name, the folder it sits in (`folder_id`, null for the top), or what each kind holds. What changes the content is read again. */
    update(document: string | number, params: UpdateDocumentRequest = {}, options?: RequestOptions): APIPromise<WithRequestId<KnowledgeDocument>> {
        return this.#http.request({method: "PUT", path: "/knowledge-base/{document}", pathParams: {document: String(document)}, body: params, retry: "safe", options}, readEnvelope<KnowledgeDocument>);
    }

    /** Reads a link document again now, or tries a file that failed again. */
    refresh(document: string | number, options?: RequestOptions): APIPromise<void> {
        return this.#http.request({method: "POST", path: "/knowledge-base/{document}/refresh", pathParams: {document: String(document)}, retry: "safe", options}, readNoContent);
    }

    /** Deletes a document. */
    delete(document: string | number, params: DeleteDocumentParams = {}, options?: RequestOptions): APIPromise<void> {
        return this.#http.request({method: "DELETE", path: "/knowledge-base/{document}", pathParams: {document: String(document)}, query: {...params}, retry: "safe", options}, readNoContent);
    }
}
