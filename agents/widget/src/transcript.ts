import type {HistoryMessage} from "@naiuz/agents-protocol";
import type {IncomingMessage} from "@naiuz/agents";
import type {Attachment, LogMessage, Quote} from "./settings";

/**
 * The conversation on the page. Everything the session says and the log gives goes through nextTranscript. A plain module,
 * so its tests run in Node. Lines stay in the order they arrived; the log only fills in what they lacked, older pages go
 * in front, and what came while the page was away goes before anything still being sent.
 */
export interface CustomerLine {
    kind: "customer";
    key: string;
    text: string;
    spoken: boolean;
    state: "sending" | "sent" | "failed";
    clientMessageId: string | null;
    messageId: number | null;
    attachments: Attachment[];
    replyTo: Quote | null;
    at: string | null;
    /** The conversation the log says it's in; absent for one written just now. */
    conversationId?: string | null;
}

export interface AgentLine {
    kind: "agent";
    key: string;
    /** The conversation the log says it's in; null for one said just now. */
    conversationId: string | null;
    eventId: number | null;
    messageId: number | null;
    text: string;
    streaming: boolean;
    feedback: "like" | "dislike" | null;
    attachments: Attachment[];
    replyTo: Quote | null;
    at: string | null;
}

export interface OperatorLine {
    kind: "operator";
    key: string;
    eventId: number | null;
    messageId: number | null;
    text: string;
    operator: {name: string | null; avatar_url: string | null};
    attachments: Attachment[];
    replyTo: Quote | null;
    at: string | null;
    /** The conversation the log says it's in; absent for one said just now. */
    conversationId?: string | null;
}

export type Notice = "waiting" | "joined" | "back" | "transferred" | "no_balance";

export interface NoticeLine {
    kind: "notice";
    key: string;
    notice: Notice;
    name: string | null;
    avatarUrl: string | null;
}

export type Line = CustomerLine | AgentLine | OperatorLine | NoticeLine;

export interface Transcript {
    lines: Line[];
    /** The agent is writing, and no reply has started yet. */
    typing: boolean;
    next: number;
    /** The lines said on this page that began the next conversation, after one ended. */
    breaks: string[];
    /** A conversation ended here, and the next line to come begins another. */
    afterEnd: boolean;
}

export const EMPTY_TRANSCRIPT: Transcript = {lines: [], typing: false, next: 1, breaks: [], afterEnd: false};

export type TranscriptEvent =
    | {type: "sending"; clientMessageId: string; text: string; replyTo?: Quote | null; attachments?: Attachment[]}
    | {type: "acked"; clientMessageId: string; messageId: number; at: string}
    | {type: "send_failed"; clientMessageId: string}
    | {type: "stored"; clientMessageId: string; message: LogMessage}
    | {type: "part"; eventId: number; part: "start" | "delta" | "stop"; text: string}
    | {type: "message"; message: IncomingMessage}
    | {type: "correction"; eventId: number; text: string}
    | {type: "typing"}
    | {type: "handoff"; reason: "agent" | "agent_failed" | "balance"}
    /** Operators gave the conversation back to the agent. */
    | {type: "handback"}
    /** The conversation ended. Nothing says so: the next one goes on under it, as the visitor writes again. */
    | {type: "ended"}
    | {type: "transferred"; name: string}
    | {type: "feedback"; key: string; score: "like" | "dislike" | null}
    | {type: "history"; messages: HistoryMessage[]}
    /** `hidden` names greetings the visitor never saw, as "conversation:event", which stay out. */
    | {type: "log"; messages: LogMessage[]; earlier?: boolean; conversation?: string | null; hidden?: string[]}
    /** The connection dropped: nothing is being written any more, as far as this page can tell. */
    | {type: "cut"};

/** The last line that passes, newest first, as a reply's event id can come round again after a quiet day. */
export function lastLine<Found extends Line>(lines: Line[], passes: (line: Line) => line is Found): Found | undefined {
    for (let index = lines.length - 1; index >= 0; index -= 1) {
        const line = lines[index];
        if (line !== undefined && passes(line)) return line;
    }
    return undefined;
}

/** A reply said on this page. The log's lines keep their event ids, which a later conversation counts afresh. */
function agentReply(lines: Line[], eventId: number): AgentLine | undefined {
    return lastLine(lines, (line): line is AgentLine => line.kind === "agent" && line.conversationId === null && line.eventId === eventId);
}

function replacing(lines: Line[], line: Line, change: Partial<Line>): Line[] {
    return lines.map((other) => (other === line ? ({...other, ...change} as Line) : other));
}

function adding(state: Transcript, line: (key: string) => Line): Transcript {
    const key = `line-${String(state.next)}`;
    return {...state, lines: [...state.lines, line(key)], next: state.next + 1, breaks: state.afterEnd ? [...state.breaks, key] : state.breaks, afterEnd: false};
}

function noticed(state: Transcript, notice: Notice, name: string | null = null, avatarUrl: string | null = null): Transcript {
    return adding(state, (key) => ({kind: "notice", key, notice, name, avatarUrl}));
}

/** Whether the page says an operator joined since operators last gave the conversation back. */
function operatorHasJoined(state: Transcript): boolean {
    for (let index = state.lines.length - 1; index >= 0; index -= 1) {
        const line = state.lines[index];
        if (line?.kind !== "notice") continue;
        if (line.notice === "joined") return true;
        if (line.notice === "back") return false;
    }
    return false;
}

function fromLog(message: LogMessage, key: string): Line | null {
    const common = {
        key,
        messageId: message.id,
        text: message.content ?? "",
        attachments: message.attachments,
        replyTo: message.reply_to,
        at: message.created_at,
    };
    switch (message.sender_type) {
        case "customer":
            return {...common, kind: "customer", spoken: false, state: "sent", clientMessageId: message.client_message_id, conversationId: message.conversation_id};
        case "ai":
            return {...common, kind: "agent", conversationId: message.conversation_id, eventId: message.event_id, streaming: false, feedback: message.feedback};
        case "operator":
            return {...common, kind: "operator", eventId: message.event_id, operator: message.operator ?? {name: null, avatar_url: null}, conversationId: message.conversation_id};
        default:
            return null;
    }
}

/** The line a stored message already is on this page: by its id, its client id, its event in this conversation, or its words. */
function matchOf(lines: Line[], message: LogMessage, conversation: string | null): Line | undefined {
    const byId = lines.find((line) => line.kind !== "notice" && line.messageId === message.id);
    if (byId !== undefined) return byId;
    const unstored = lines.filter((line) => line.kind !== "notice" && line.messageId === null);
    if (message.sender_type === "customer") {
        return unstored.find(
            (line) =>
                line.kind === "customer" &&
                ((message.client_message_id !== null && line.clientMessageId === message.client_message_id) || (line.spoken && line.text === message.content)),
        );
    }
    if (message.sender_type === "ai") {
        const here = conversation === null || message.conversation_id === conversation;
        return unstored.find(
            (line) =>
                line.kind === "agent" &&
                // The end of a conversation takes its replies' event ids, and one stored after that has only its words.
                (line.eventId === null ? line.text === message.content : here && line.eventId === message.event_id),
        );
    }
    return unstored.find((line) => line.kind === "operator" && line.text === message.content);
}

/** Where a stored message the page hasn't got goes: in order among the stored, before what this conversation is saying if it's from an earlier one, and before anything still going out. */
function placeOf(lines: Line[], message: LogMessage, conversation: string | null): number {
    const later = lines.findIndex((line) => line.kind !== "notice" && line.messageId !== null && line.messageId > message.id);
    if (later !== -1) return later;
    if (conversation !== null && message.conversation_id !== conversation) {
        const live = lines.findIndex((line) => line.kind !== "notice" && line.messageId === null);
        if (live !== -1) return live;
    }
    const stillOut = lines.findIndex((line) => line.kind === "customer" && line.state !== "sent");
    return stillOut === -1 ? lines.length : stillOut;
}

function withLog(state: Transcript, messages: LogMessage[], earlier: boolean, conversation: string | null, hidden: string[]): Transcript {
    let {lines, next} = state;
    const fresh: Line[] = [];
    for (const message of messages) {
        if (message.sender_type === "ai" && message.conversation_id !== null && message.event_id !== null && hidden.includes(`${message.conversation_id}:${String(message.event_id)}`)) continue;
        const line = fromLog(message, `line-${String(next)}`);
        if (line === null) continue;
        const known = matchOf(lines, message, conversation);
        if (known === undefined) {
            next += 1;
            if (earlier) fresh.push(line);
            else lines = [...lines.slice(0, placeOf(lines, message, conversation)), line, ...lines.slice(placeOf(lines, message, conversation))];
            continue;
        }
        // What only the log knows goes on the line the visitor already has; a reply being written stays as it is.
        lines = replacing(lines, known, known.kind === "agent" && known.streaming ? {messageId: message.id} : {...line, key: known.key, ...(known.kind === "customer" ? {spoken: known.spoken} : {})});
    }
    return {...state, lines: earlier ? [...fresh, ...lines] : lines, next};
}

function withMessage(state: Transcript, message: IncomingMessage): Transcript {
    switch (message.source) {
        case "ai": {
            const reply = agentReply(state.lines, message.eventId);
            if (reply !== undefined) {
                return {...state, typing: false, lines: replacing(state.lines, reply, {text: message.message, streaming: false})};
            }
            return adding({...state, typing: false}, (key) => ({
                kind: "agent",
                key,
                conversationId: null,
                eventId: message.eventId,
                messageId: null,
                text: message.message,
                streaming: false,
                feedback: null,
                attachments: [],
                replyTo: null,
                at: null,
            }));
        }
        case "operator": {
            // The first to write is who joined, again after the conversation was given back.
            const joined = operatorHasJoined(state) ? state : noticed(state, "joined", message.operator.name, message.operator.avatar_url);
            if (message.messageId !== null && joined.lines.some((line) => line.kind === "operator" && line.messageId === message.messageId)) return joined;
            return adding({...joined, typing: false}, (key) => ({
                kind: "operator",
                key,
                eventId: message.eventId,
                messageId: message.messageId,
                text: message.message,
                operator: message.operator,
                attachments: [],
                replyTo: null,
                at: null,
            }));
        }
        case "user": {
            if (message.spoken !== true && state.lines.some((line) => line.kind === "customer" && line.messageId === message.messageId)) return state;
            return adding(state, (key) => ({
                kind: "customer",
                key,
                text: message.message,
                spoken: message.spoken === true,
                state: "sent",
                clientMessageId: null,
                messageId: message.spoken === true ? null : message.messageId,
                attachments: [],
                replyTo: null,
                at: message.spoken === true ? message.occurredAt : null,
            }));
        }
    }
}

/** Whether a line on the page is this message of the protocol's history: by its id, or for what was said live by its words. */
function saysTheSame(line: Line, message: HistoryMessage): boolean {
    if (line.kind === "notice") return false;
    if (message.message_id !== null && line.messageId === message.message_id) return true;
    if (line.messageId !== null) return false;
    if (message.role === "customer") return line.kind === "customer" && ((message.client_message_id !== null && line.clientMessageId === message.client_message_id) || (line.spoken && line.text === message.text));
    // What the connection cut short is the start of what was stored.
    if (message.role === "agent") return line.kind === "agent" && !line.streaming && line.text !== "" && message.text.startsWith(line.text);
    return line.kind === "operator" && line.text === message.text;
}

export function nextTranscript(state: Transcript, event: TranscriptEvent): Transcript {
    switch (event.type) {
        case "sending": {
            const failed = state.lines.find((line) => line.kind === "customer" && line.clientMessageId === event.clientMessageId);
            if (failed !== undefined) return {...state, lines: replacing(state.lines, failed, {state: "sending"})};
            return adding(state, (key) => ({
                kind: "customer",
                key,
                text: event.text,
                spoken: false,
                state: "sending",
                clientMessageId: event.clientMessageId,
                messageId: null,
                attachments: event.attachments ?? [],
                replyTo: event.replyTo ?? null,
                at: null,
            }));
        }
        case "acked":
        case "send_failed":
        case "stored": {
            const line = state.lines.find((other) => other.kind === "customer" && other.clientMessageId === event.clientMessageId);
            if (line === undefined) return state;
            const change: Partial<CustomerLine> =
                event.type === "acked"
                    ? {state: "sent", messageId: event.messageId, at: event.at}
                    : event.type === "stored"
                      ? {state: "sent", messageId: event.message.id, attachments: event.message.attachments, at: event.message.created_at}
                      : {state: "failed"};
            return {...state, lines: replacing(state.lines, line, change)};
        }
        case "part": {
            const reply = agentReply(state.lines, event.eventId);
            if (reply === undefined) {
                return adding({...state, typing: false}, (key) => ({
                    kind: "agent",
                    key,
                    conversationId: null,
                    eventId: event.eventId,
                    messageId: null,
                    text: event.text,
                    streaming: event.part !== "stop",
                    feedback: null,
                    attachments: [],
                    replyTo: null,
                    at: null,
                }));
            }
            return {
                ...state,
                typing: false,
                lines: replacing(state.lines, reply, {text: reply.text + event.text, streaming: event.part !== "stop"}),
            };
        }
        case "message":
            return withMessage(state, event.message);
        case "correction": {
            const reply = agentReply(state.lines, event.eventId);
            if (reply === undefined) return state;
            if (event.text === "") return {...state, lines: state.lines.filter((line) => line !== reply)};
            return {...state, lines: replacing(state.lines, reply, {text: event.text, streaming: false})};
        }
        case "typing":
            return {...state, typing: true};
        case "handoff":
            return noticed({...state, typing: false}, event.reason === "balance" ? "no_balance" : "waiting");
        case "handback":
            return noticed({...state, typing: false}, "back");
        case "ended":
            // What's said in the next conversation counts its events afresh, so these are past a thumb. Whatever comes next
            // begins the next conversation, under a line.
            return {
                ...state,
                typing: false,
                afterEnd: state.lines.length > 0,
                lines: state.lines.map((line) => (line.kind === "agent" ? {...line, eventId: null, streaming: false} : line)),
            };
        case "transferred":
            return noticed(state, "transferred", event.name);
        case "feedback":
            return {
                ...state,
                lines: state.lines.map((line) => (line.key === event.key && line.kind === "agent" ? {...line, feedback: event.score} : line)),
            };
        case "history": {
            // It's the whole conversation, in order, so what's on the page takes its place in it.
            let {next} = state;
            let rest = state.lines;
            const told = event.messages.map((message): Line => {
                const line = rest.find((other) => saysTheSame(other, message));
                if (line !== undefined) {
                    rest = rest.filter((other) => other !== line);
                    return {...line, messageId: message.message_id, text: message.text, ...(line.kind === "agent" ? {streaming: false} : {})} as Line;
                }
                const common = {key: `line-${String(next)}`, messageId: message.message_id, text: message.text, attachments: [], replyTo: null, at: message.at};
                next += 1;
                if (message.role === "customer") return {...common, kind: "customer", spoken: false, state: "sent", clientMessageId: message.client_message_id};
                if (message.role === "agent") return {...common, kind: "agent", conversationId: null, eventId: null, streaming: false, feedback: null};
                return {...common, kind: "operator", eventId: null, operator: {name: null, avatar_url: null}};
            });
            const unsent = rest.filter((line) => line.kind === "customer" && line.state !== "sent");
            return {...state, lines: [...told, ...rest.filter((line) => !unsent.includes(line)), ...unsent], next};
        }
        case "log":
            return withLog(state, event.messages, event.earlier === true, event.conversation ?? null, event.hidden ?? []);
        case "cut":
            return {...state, typing: false, lines: state.lines.map((line) => (line.kind === "agent" && line.streaming ? {...line, streaming: false} : line))};
    }
}

const DIVIDED = Symbol("divided");

/**
 * The lines a divider goes above: the first said on this page after a conversation ended, and a stored message whose
 * conversation isn't the one of the message before it. Notices aren't any conversation's, and a message that doesn't know
 * its own yet is taken to go on with the one before it, so one conversation is never split, nor two dividers drawn.
 */
export function conversationBreaks(lines: Line[], breaks: string[]): Set<string> {
    const found = new Set<string>();
    let previous: string | null | typeof DIVIDED = null;
    lines.forEach((line, index) => {
        const message = line.kind !== "notice";
        const conversation = message ? (line.conversationId ?? null) : null;
        const another = conversation !== null && typeof previous === "string" && conversation !== previous;
        if (index > 0 && (breaks.includes(line.key) || another)) {
            found.add(line.key);
            previous = conversation ?? DIVIDED;
            return;
        }
        if (conversation !== null) previous = conversation;
    });
    return found;
}

/** The newest stored message on the page, to ask the log what came after it. */
export function lastStoredId(state: Transcript): number | null {
    return state.lines.reduce<number | null>((newest, line) => {
        if (line.kind === "notice" || line.messageId === null) return newest;
        return newest === null || line.messageId > newest ? line.messageId : newest;
    }, null);
}

/** The oldest, to ask for the page before it. */
export function firstStoredId(state: Transcript): number | null {
    return state.lines.reduce<number | null>((oldest, line) => {
        if (line.kind === "notice" || line.messageId === null) return oldest;
        return oldest === null || line.messageId < oldest ? line.messageId : oldest;
    }, null);
}
