import {BrowserAudio, MessageError, MicrophoneError, newClientMessageId, SessionError} from "@naiuz/agents";
import type {ClientToolHandler} from "@naiuz/agents";
import {useConversation} from "@naiuz/agents-vue";
import {computed, onScopeDispose, ref, shallowRef, watch} from "vue";
import type {Ref} from "vue";
import {WidgetApiError} from "./api";
import type {WidgetApi} from "./api";
import type {ContactDetails, Locale, Quote, WidgetSettings} from "./settings";
import type {WidgetStorage} from "./storage";
import {EMPTY_TRANSCRIPT, firstStoredId, lastStoredId, nextTranscript} from "./transcript";
import type {CustomerLine, Line, Transcript, TranscriptEvent} from "./transcript";

const POLL_EVERY_MS = 30_000;
const TYPING_FADES_AFTER_MS = 6_000;
const SEEN_AFTER_MS = 1_000;
/** How long a call that handed off gets to say its line, before it's ended from here. */
const HANDOFF_LINE_MS = 8_000;
const RECORD_SETTLES_MS = 1_500;
const OPEN_COUNTED_EVERY_MS = 30 * 60 * 1000;

export type CallProblem = "microphone" | "busy" | "balance" | "failed";

/**
 * A visitor's conversation: the text session a start opens, the call beside it on the same conversation, the log, and what
 * the launcher says while the panel is shut. Whatever ends a start on its way keeps it from opening anything after, as a
 * session that still connects would hold the microphone with no one watching.
 */
export function useWidgetConversation(options: {
    api: WidgetApi;
    storage: WidgetStorage;
    /** Whether this is a widget's key, with a visitor, a log and files. An agent's id has none of them. */
    hasVisitor: boolean;
    settings: Ref<WidgetSettings | null>;
    locale: Ref<Locale>;
    test: boolean;
    preview: boolean;
    isOpen: Ref<boolean>;
    clientTools: () => Record<string, ClientToolHandler> | undefined;
    dynamicVariables: () => Record<string, string | number | boolean> | undefined;
    onChime: () => void;
    /** The language the conversation is in, as a session opens on it and whenever it moves. */
    onLanguage: (language: string) => void;
}) {
    const {api, storage, hasVisitor, settings, locale, isOpen} = options;

    const transcript = shallowRef<Transcript>(EMPTY_TRANSCRIPT);
    const failure = ref<"connect" | null>(null);
    const contactErrors = ref<Record<string, string>>({});
    const fileProblem = ref<"too_large" | "type" | "failed" | null>(null);
    const connecting = ref(false);
    const loadingLog = ref(false);
    const hasEarlier = ref(false);
    const operatorTyping = ref<{name: string | null; avatar_url: string | null} | null>(null);
    const unread = ref(0);
    const callProblem = ref<CallProblem | null>(null);
    const calling = ref(false);
    const callStartedAt = ref<number | null>(null);
    const handedOffInCall = ref(false);
    const callEnded = ref(false);
    const ending = ref(false);

    let serverUrl: string | null = null;
    let starting: Promise<boolean> | null = null;
    let calls = 0;
    let disposed = false;
    let loaded = false;
    /** What a visitor told a session that never came: the next one takes it. */
    let unsentContact: ContactDetails = {};
    /** A language the visitor picked that no session has asked for yet: the next one does, even one going on with the conversation. */
    let picked = false;
    let typingTimer: ReturnType<typeof setTimeout> | undefined;
    let logTimer: ReturnType<typeof setTimeout> | undefined;
    let seenTimer: ReturnType<typeof setTimeout> | undefined;
    let handoffTimer: ReturnType<typeof setTimeout> | undefined;
    let pollTimer: ReturnType<typeof setInterval> | undefined;

    /**
     * A conversation the visitor opens by writing doesn't show the agent's greeting, which the server says before it reads
     * their message: their message comes first, and the reply answers it. What's hidden stays hidden, the log's copy too,
     * on this page and the next. A call's greeting is spoken, so it shows.
     */
    let openingWithMessage = false;
    let greetingDue = false;
    const hiddenReplies = new Set<number>();

    function hidden(eventId: number): boolean {
        if (greetingDue) {
            hiddenReplies.add(eventId);
            const conversationId = chat.getId();
            if (conversationId !== "") storage.hideReply(`${conversationId}:${String(eventId)}`);
            return true;
        }
        return hiddenReplies.has(eventId);
    }

    function apply(event: TranscriptEvent): void {
        transcript.value = nextTranscript(transcript.value, event);
    }

    function visible(): boolean {
        return isOpen.value && (typeof document === "undefined" || document.visibilityState !== "hidden");
    }

    /** Something the agent or an operator wrote: read if the panel's open, counted and chimed if not. */
    function arrived(): void {
        if (visible()) {
            markSeenSoon();
            return;
        }
        unread.value += 1;
        options.onChime();
    }

    function markSeenSoon(): void {
        const token = storage.visitorToken();
        if (!hasVisitor || token === null) return;
        clearTimeout(seenTimer);
        seenTimer = setTimeout(() => {
            void api.seen(token).catch(() => undefined);
        }, SEEN_AFTER_MS);
    }

    async function loadLog(position: {before?: number; after?: number} = {}): Promise<void> {
        const token = storage.visitorToken();
        if (!hasVisitor || token === null) return;
        try {
            const log = await api.messages(token, position);
            apply({type: "log", messages: log.messages, earlier: position.before !== undefined, conversation: chat.getId() || call.getId() || null, hidden: storage.hiddenReplies()});
            if (position.after === undefined) hasEarlier.value = log.has_more;
        } catch {
            // What's on the page stays, and the socket goes on.
        }
    }

    /** What's in the log, once, as soon as the panel opens: the visitor needn't wait for the socket. */
    async function ensureLoaded(): Promise<void> {
        if (loaded) return;
        loaded = true;
        if (!hasVisitor || storage.visitorToken() === null) return;
        loadingLog.value = true;
        await loadLog();
        loadingLog.value = false;
    }

    async function loadEarlier(): Promise<void> {
        const first = firstStoredId(transcript.value);
        if (first !== null) await loadLog({before: first});
    }

    function catchUp(last = lastStoredId(transcript.value)): void {
        void loadLog(last === null ? {} : {after: last});
    }

    /** A reply's stored id, which it can be quoted by, is in the log once its record has landed. */
    function readLogSoon(): void {
        clearTimeout(logTimer);
        logTimer = setTimeout(catchUp, RECORD_SETTLES_MS);
    }

    const chat = useConversation({
        onMessage: (message) => {
            if (message.source === "ai" && hidden(message.eventId)) return;
            const newestBefore = lastStoredId(transcript.value);
            apply({type: "message", message});
            if (message.source === "operator") {
                clearTimeout(typingTimer);
                operatorTyping.value = null;
                // Its files and quote are in the log, and it's stored already, so that's read from before it.
                if (hasVisitor) catchUp(newestBefore);
            }
            if (message.source === "ai" || message.source === "operator") arrived();
            if (message.source === "ai" && hasVisitor) readLogSoon();
        },
        onAgentChatResponsePart: (part) => {
            if (hidden(part.eventId)) return;
            apply({type: "part", eventId: part.eventId, part: part.type, text: part.text});
        },
        onAgentResponseCorrection: (correction) => {
            if (hiddenReplies.has(correction.eventId)) return;
            apply({type: "correction", eventId: correction.eventId, text: correction.text});
        },
        onAgentTyping: () => {
            if (greetingDue) return;
            apply({type: "typing"});
        },
        onOperatorTyping: ({operator}) => {
            operatorTyping.value = operator;
            clearTimeout(typingTimer);
            typingTimer = setTimeout(() => {
                operatorTyping.value = null;
            }, TYPING_FADES_AFTER_MS);
        },
        onHandoff: ({reason}) => {
            apply({type: "handoff", reason});
            if (call.status.value !== "disconnected") {
                // The agent says its handoff line, then the call ends and the chat opens with the card.
                handedOffInCall.value = true;
                clearTimeout(handoffTimer);
                handoffTimer = setTimeout(() => void endCall(), HANDOFF_LINE_MS);
            }
        },
        onHandback: () => {
            apply({type: "handback"});
        },
        onAgentTransferred: ({agentName}) => {
            apply({type: "transferred", name: agentName});
        },
        onHistory: (messages) => {
            if (hasVisitor) {
                catchUp();
                // A reply that ended while the connection was down may not have reached the log yet.
                readLogSoon();
            } else apply({type: "history", messages});
        },
        onConnect: ({status, language}) => {
            // Event ids count afresh in a new conversation.
            if (status === "new") {
                hiddenReplies.clear();
                greetingDue = openingWithMessage;
            }
            options.onLanguage(language);
        },
        onLanguageChange: ({language}) => {
            options.onLanguage(language);
        },
        onDisconnect: (details) => {
            greetingDue = false;
            if (details.reason === "error" && !disposed) failure.value = "connect";
            // The server closes with 1000 once the conversation has ended. It's over, as after End: nothing goes back to
            // it, and whatever the visitor does next opens a new one under it.
            if (details.reason === "server" && details.code === 1000) {
                storage.forgetSession();
                apply({type: "ended"});
            }
        },
    });

    const call = useConversation({
        // The first words of a call come before the text session is there, and a reply is one line whichever socket says it.
        onMessage: (message) => {
            if (message.source === "ai" && !hiddenReplies.has(message.eventId)) apply({type: "message", message});
        },
        // A call that opens the conversation is first to hear its language, and the agent can switch it in a call.
        onConnect: ({language}) => {
            options.onLanguage(language);
        },
        onLanguageChange: ({language}) => {
            options.onLanguage(language);
        },
        onDisconnect: () => {
            callStartedAt.value = null;
            callEnded.value = true;
            clearTimeout(handoffTimer);
        },
    });

    /** The newest resume token, each time the socket opens. The session only has it once its start has finished. */
    function keepSession(): void {
        const token = chat.getResumeToken();
        if (chat.status.value === "connected" && token !== null && serverUrl !== null) storage.setSession({token, url: serverUrl});
    }

    watch(chat.status, (status) => {
        keepSession();
        if (status !== "connected") apply({type: "cut"});
    });

    /**
     * What every session sends. The chip's language goes with one that may open a conversation, and with the next after
     * the visitor picks one; a conversation that goes on keeps its own, which the chip then follows. The chip is a
     * widget's own, within the agent's languages; an agent's id has only what the agent allows.
     */
    function common(opening: boolean) {
        const clientTools = options.clientTools();
        const dynamicVariables = options.dynamicVariables();
        const language = (opening || picked) && hasVisitor && settings.value?.languages.includes(locale.value) === true;
        return {
            textOnly: true,
            ...(clientTools === undefined ? {} : {clientTools}),
            ...(dynamicVariables === undefined ? {} : {dynamicVariables}),
            ...(language ? {overrides: {language: locale.value}} : {}),
        };
    }

    /** The text session on this token. A language the conversation's agent hasn't got, as after a transfer, is dropped. */
    async function connect(token: string, url: string, opening: boolean): Promise<void> {
        const session = {...common(opening), token, serverUrl: url};
        try {
            await chat.startSession(session);
        } catch (error) {
            if (!(error instanceof SessionError && error.code === 4003 && session.overrides !== undefined)) throw error;
            picked = false;
            await chat.startSession({...common(false), token, serverUrl: url});
        }
        if (session.overrides !== undefined) picked = false;
        keepSession();
    }

    /** What to send with a new session: what was just said, or what the last one that never came was told. */
    function contactToSend(contact: ContactDetails): ContactDetails {
        if (Object.keys(contact).length > 0) unsentContact = contact;
        return unsentContact;
    }

    async function open(contact: ContactDetails): Promise<boolean> {
        connecting.value = true;
        failure.value = null;
        contactErrors.value = {};
        try {
            const details = contactToSend(contact);
            const kept = storage.session();
            if (kept !== null && Object.keys(details).length === 0) {
                try {
                    serverUrl = kept.url;
                    // The conversation goes on, in the language it's in.
                    await connect(kept.token, kept.url, false);
                    return !disposed;
                } catch (error) {
                    // A new session finds the same visitor and whatever they had open. An agent's id has only this token to go on, so only a clear no gives it up.
                    if (!(error instanceof SessionError) || !(hasVisitor || error.code === 4001 || error.code === 4003)) throw error;
                    storage.forgetSession();
                }
            }
            const issued = await api.session({mode: "text", visitorToken: storage.visitorToken(), contact: details, test: options.test});
            unsentContact = {};
            if (issued.visitor_token !== undefined) storage.setVisitorToken(issued.visitor_token);
            serverUrl = issued.url;
            if (disposed) return false;
            // It may open a conversation, so it asks for the chip's language. Where it finds the visitor's open one, the chip has followed that one's.
            await connect(issued.token, issued.url, true);
            return !disposed;
        } catch (error) {
            if (error instanceof WidgetApiError && error.status === 422) {
                contactErrors.value = error.fields;
                unsentContact = {};
            } else if (!disposed) failure.value = "connect";
            return false;
        } finally {
            connecting.value = false;
        }
    }

    /** The conversation's socket, opening one if there's none. Says whether it's there. */
    function startChat(contact: ContactDetails = {}): Promise<boolean> {
        if (chat.status.value === "connected" || chat.status.value === "reconnecting") return Promise.resolve(true);
        starting ??= open(contact).finally(() => {
            starting = null;
        });
        return starting;
    }

    async function deliver(clientMessageId: string, text: string, replyToMessageId: number | null): Promise<void> {
        // Only a message that opens the conversation itself hides the greeting before it.
        openingWithMessage = chat.status.value === "disconnected" && call.status.value === "disconnected";
        try {
            const started = await startChat();
            openingWithMessage = false;
            if (!started) throw new MessageError(clientMessageId, true, "unavailable");
            const ack = await chat.sendUserMessage(text, {clientMessageId, ...(replyToMessageId === null ? {} : {replyToMessageId})});
            greetingDue = false;
            apply({type: "acked", clientMessageId, messageId: ack.messageId, at: ack.occurredAt});
        } catch {
            openingWithMessage = false;
            greetingDue = false;
            apply({type: "send_failed", clientMessageId});
        }
    }

    /** When the agent asks for details, the consent line sits over the first message, and whoever read it and wrote has agreed. */
    function keepConsent(): void {
        const token = storage.visitorToken();
        if (!hasVisitor || token === null || settings.value?.contact.mode !== "agent_asks" || settings.value.contact.consent === null) return;
        api.session({mode: "text", visitorToken: token, contact: {consent: true}, test: options.test}).catch(() => undefined);
    }

    /** Shows the message at once, and turns it into Not sent if the server refuses it or the connection drops first. */
    async function send(text: string, replyTo: Quote | null = null): Promise<void> {
        const message = text.trim();
        if (message === "") return;
        const clientMessageId = newClientMessageId();
        const first = !transcript.value.lines.some((line) => line.kind === "customer");
        apply({type: "sending", clientMessageId, text: message, replyTo});
        await deliver(clientMessageId, message, replyTo?.id ?? null);
        if (first) keepConsent();
    }

    const filesAwaitingRetry = new Map<string, {file: File; caption: string | null; replyTo: number | null}>();

    async function upload(clientMessageId: string, file: File, caption: string | null, replyTo: number | null): Promise<void> {
        fileProblem.value = null;
        try {
            if (!(await startChat())) throw new Error("no session");
            const token = chat.getResumeToken();
            const conversationId = chat.getId();
            if (token === null || conversationId === "") throw new Error("no session");
            const message = await api.upload(conversationId, token, file, {clientMessageId, caption, replyToMessageId: replyTo});
            filesAwaitingRetry.delete(clientMessageId);
            apply({type: "stored", clientMessageId, message});
        } catch (error) {
            filesAwaitingRetry.set(clientMessageId, {file, caption, replyTo});
            fileProblem.value = error instanceof WidgetApiError && error.status === 422 ? "type" : "failed";
            apply({type: "send_failed", clientMessageId});
        }
    }

    async function sendFile(file: File, caption: string | null, replyTo: Quote | null = null): Promise<void> {
        if (file.size > 10 * 1024 * 1024) {
            fileProblem.value = "too_large";
            return;
        }
        const clientMessageId = newClientMessageId();
        apply({
            type: "sending",
            clientMessageId,
            text: caption ?? "",
            replyTo,
            attachments: [{id: 0, file_name: file.name, file_type: file.type, file_size: file.size}],
        });
        await upload(clientMessageId, file, caption, replyTo?.id ?? null);
    }

    /** Sends what failed again, with its own id, so it never doubles. */
    async function retry(line: CustomerLine): Promise<void> {
        if (line.clientMessageId === null) return;
        apply({type: "sending", clientMessageId: line.clientMessageId, text: line.text});
        const file = filesAwaitingRetry.get(line.clientMessageId);
        if (file !== undefined) await upload(line.clientMessageId, file.file, file.caption, file.replyTo);
        else await deliver(line.clientMessageId, line.text, line.replyTo?.id ?? null);
    }

    function sendFeedback(line: Extract<Line, {kind: "agent"}>, score: "like" | "dislike"): void {
        if (line.eventId === null) return;
        const next = line.feedback === score ? null : score;
        if (chat.sendFeedback(line.eventId, next)) apply({type: "feedback", key: line.key, score: next});
    }

    /**
     * The call's audio, made and started now, as the session comes after an await and some browsers let audio start only
     * inside the gesture. None where there's no Web Audio, and the session then says so.
     */
    function warmedUpAudio(): BrowserAudio | undefined {
        if (typeof AudioContext === "undefined") return undefined;
        const audio = new BrowserAudio();
        audio.warmUp();
        return audio;
    }

    /**
     * The session a call opens the conversation with, so the agent greets by voice. The text session follows on its token.
     * A language the agent hasn't got is dropped, as the chat drops it, and the call goes on in the agent's own.
     */
    async function openWithCall(contact: ContactDetails, current: () => boolean, passOnAudio: () => {audio?: BrowserAudio}): Promise<void> {
        const issued = await api.session({mode: "voice", visitorToken: storage.visitorToken(), contact: contactToSend(contact), test: options.test});
        unsentContact = {};
        if (issued.visitor_token !== undefined) storage.setVisitorToken(issued.visitor_token);
        serverUrl = issued.url;
        if (!current()) return;
        const session = {...common(true), textOnly: false, token: issued.token, serverUrl: issued.url};
        try {
            await call.startSession({...session, ...passOnAudio()});
        } catch (error) {
            if (!(error instanceof SessionError && error.code === 4003 && session.overrides !== undefined) || !current()) throw error;
            // The refused session greeted nobody, so its token opens this one. The audio it had went with it.
            picked = false;
            await call.startSession({...common(false), textOnly: false, token: issued.token, serverUrl: issued.url});
        }
        picked = false;
        const token = call.getResumeToken();
        if (token !== null && !disposed) {
            await chat.startSession({...common(false), token, serverUrl: issued.url}).catch(() => undefined);
            keepSession();
        }
    }

    /** A call beside the text session. Its token says what the organization could pay for when it opened, so a no may be out of date. */
    async function joinWithCall(token: string, url: string, current: () => boolean, audio: {audio?: BrowserAudio}): Promise<void> {
        try {
            await call.startSession({token, serverUrl: url, textOnly: false, ...audio});
        } catch (error) {
            if (!(error instanceof SessionError && error.code === 4003) || !current()) throw error;
            // An agent's id has no visitor, so a new session would be another conversation.
            if (!hasVisitor) throw new WidgetApiError(402, "insufficient_balance", error.message);
            const issued = await api.session({mode: "voice", visitorToken: storage.visitorToken(), contact: {}, test: options.test});
            if (current()) await call.startSession({token: issued.token, serverUrl: issued.url, textOnly: false});
        }
    }

    /**
     * A call on the conversation, as a second connection beside the text session, which goes on hearing every turn. With
     * neither open and nothing to go on with, the call is what opens it. Says whether it got as far as a call.
     */
    async function startCall(contact: ContactDetails = {}): Promise<boolean> {
        if (calling.value || call.status.value !== "disconnected" || disposed) return false;
        const number = ++calls;
        const current = () => number === calls && !disposed;
        let audio = warmedUpAudio();
        const passOnAudio = () => {
            const passed = audio === undefined ? {} : {audio};
            audio = undefined;
            return passed;
        };
        calling.value = true;
        callProblem.value = null;
        callEnded.value = false;
        handedOffInCall.value = false;
        contactErrors.value = {};
        try {
            if (chat.status.value === "disconnected" && storage.session() === null) {
                await openWithCall(contact, current, passOnAudio);
            } else {
                if (!(await startChat(contact))) {
                    if (current() && Object.keys(contactErrors.value).length === 0) callProblem.value = "failed";
                    return false;
                }
                // Read now: a reconnect on the way renews it.
                const token = chat.getResumeToken();
                if (!current() || token === null || serverUrl === null) return false;
                await joinWithCall(token, serverUrl, current, passOnAudio());
            }
            if (!current()) return false;
            callStartedAt.value = Date.now();
            return true;
        } catch (error) {
            // A start ended on its way says nothing.
            if (!current()) return false;
            if (error instanceof WidgetApiError && error.status === 422) {
                contactErrors.value = error.fields;
                unsentContact = {};
            } else if (error instanceof WidgetApiError && error.status === 402) callProblem.value = "balance";
            else if (error instanceof MicrophoneError) callProblem.value = "microphone";
            else if (error instanceof SessionError && error.code === 4009) callProblem.value = "busy";
            else if (error instanceof SessionError && error.code === 4010) callProblem.value = "balance";
            else callProblem.value = "failed";
            return false;
        } finally {
            if (number === calls) calling.value = false;
            audio?.close().catch(() => undefined);
        }
    }

    /** Ends the call, or stops one still on its way. The conversation goes on as chat. */
    async function endCall(): Promise<void> {
        calls += 1;
        calling.value = false;
        callStartedAt.value = null;
        clearTimeout(handoffTimer);
        await call.endSession();
    }

    /**
     * The visitor ended the conversation: the call and the chat close, and the server ends it for everyone watching. What was
     * said stays on the page, and whatever the visitor does next opens the next conversation under it.
     */
    async function endConversation(): Promise<void> {
        if (ending.value) return;
        const token = storage.visitorToken();
        const wasLive = chat.status.value !== "disconnected" || call.status.value !== "disconnected" || calling.value;
        ending.value = true;
        storage.forgetSession();
        failure.value = null;
        callProblem.value = null;
        try {
            // The microphone stops at once; the server ends the conversation before the chat lets go of it, so what's
            // written next can't land in it.
            await endCall();
            if (wasLive && hasVisitor && token !== null) await api.end(token).catch(() => undefined);
            await chat.endSession();
            apply({type: "ended"});
        } finally {
            ending.value = false;
        }
    }

    /** The visitor picked a language: a live session goes on in it, and with none, the next one asks for it. */
    async function languageChanged(): Promise<void> {
        picked = true;
        const token = chat.getResumeToken();
        if (!hasVisitor || chat.status.value !== "connected" || token === null || serverUrl === null) return;
        try {
            await chat.endSession();
            await chat.startSession({...common(false), token, serverUrl});
            picked = false;
            keepSession();
        } catch {
            failure.value = "connect";
        }
    }

    function stopPolling(): void {
        clearInterval(pollTimer);
        pollTimer = undefined;
    }

    /** With the panel shut and no socket, the launcher still hears of replies, if a little late. */
    function poll(): void {
        const token = storage.visitorToken();
        if (!hasVisitor || token === null || chat.status.value !== "disconnected" || (typeof document !== "undefined" && document.visibilityState === "hidden")) return;
        void api.unread(token).then(
            (count) => {
                if (count > unread.value) options.onChime();
                if (!isOpen.value) unread.value = count;
            },
            () => undefined,
        );
    }

    function countOpen(): void {
        // The widget's own test page proves nothing about a site.
        if (!hasVisitor || options.test) return;
        const now = Date.now();
        const last = storage.lastOpenedAt();
        if (last !== null && last <= now && now - last < OPEN_COUNTED_EVERY_MS) return;
        storage.setLastOpenedAt(now);
        api.opened();
    }

    /** What came while the tab was away is read once the visitor is back to it. */
    function onVisibilityChange(): void {
        if (!visible()) return;
        unread.value = 0;
        markSeenSoon();
    }

    if (!options.preview) {
        document.addEventListener("visibilitychange", onVisibilityChange);
        watch(
            isOpen,
            (opened) => {
                stopPolling();
                if (opened) {
                    unread.value = 0;
                    countOpen();
                    markSeenSoon();
                    void ensureLoaded();
                } else if (hasVisitor && storage.visitorToken() !== null) {
                    pollTimer = setInterval(poll, POLL_EVERY_MS);
                }
            },
            {immediate: true},
        );
    }

    onScopeDispose(() => {
        disposed = true;
        calls += 1;
        stopPolling();
        if (!options.preview) document.removeEventListener("visibilitychange", onVisibilityChange);
        clearTimeout(typingTimer);
        clearTimeout(logTimer);
        clearTimeout(seenTimer);
        clearTimeout(handoffTimer);
    });

    return {
        transcript,
        failure,
        contactErrors,
        fileProblem,
        connecting,
        loadingLog,
        hasEarlier,
        operatorTyping,
        unread,
        conversationStatus: chat.conversationStatus,
        chatStatus: chat.status,
        conversationId: () => chat.getId(),
        startChat,
        loadEarlier,
        send,
        sendFile,
        retry,
        sendFeedback,
        sendUserActivity: () => {
            chat.sendUserActivity();
        },
        languageChanged,
        callProblem,
        calling,
        callStartedAt,
        callEnded,
        handedOffInCall,
        /** The visitor filled the contact form, and what they said is still waiting for a session to take it. */
        contactGiven: () => Object.keys(unsentContact).length > 0,
        callLive: computed(() => call.status.value !== "disconnected"),
        /** A conversation is going on: a call, one on its way, or a chat the server holds open. */
        live: computed(() => !ending.value && (calling.value || call.status.value !== "disconnected" || chat.status.value === "connected" || chat.status.value === "reconnecting")),
        endConversation,
        agentMode: call.mode,
        muted: call.micMuted,
        startCall,
        endCall,
        setMuted: (muted: boolean) => {
            call.setMicMuted(muted);
        },
        getInputVolume: () => call.getInputVolume(),
        getOutputVolume: () => call.getOutputVolume(),
    };
}

export type WidgetConversation = ReturnType<typeof useWidgetConversation>;
