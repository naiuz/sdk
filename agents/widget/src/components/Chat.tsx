import {computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, watch} from "vue";
import {useWidget} from "../context";
import {followOnThisSite, isSameSite} from "../links";
import type {Quote} from "../settings";
import {conversationBreaks} from "../transcript";
import type {Line} from "../transcript";
import {Composer} from "./Composer";
import {PanelHeader} from "./Header";
import {ConsentLine} from "./Home";
import {Message} from "./Message";

/** How far from the end still counts as following the conversation. */
const FOLLOW_THRESHOLD_PX = 80;

/**
 * The messages: the list, fading out under the header, the composer, and what's going wrong if anything is. The agent
 * speaks in plain text and the visitor in the brand colour. One thread, whichever conversation each line was in: the next
 * conversation goes on under the last, as the visitor writes again.
 */
export const Chat = defineComponent({
    name: "Chat",
    emits: ["followedLink"],
    setup(_props, {emit}) {
        const {settings, i18n, conversation, screen, preview, previewSample} = useWidget();
        const {t} = i18n;
        const {transcript, failure, fileProblem, operatorTyping, loadingLog, hasEarlier} = conversation;
        const list = ref<HTMLElement | null>(null);
        const following = ref(true);
        const replyTo = ref<Quote | null>(null);

        const samples = computed<Line[]>(() =>
            !preview || !previewSample.value
                ? []
                : [
                      {kind: "customer", key: "sample-1", text: t("preview.sample_question"), spoken: false, state: "sent", clientMessageId: null, messageId: null, attachments: [], replyTo: null, at: null},
                      {kind: "agent", key: "sample-2", conversationId: null, eventId: 1, messageId: null, text: t("preview.sample_answer"), streaming: false, feedback: null, attachments: [], replyTo: null, at: null},
                  ],
        );
        const lines = computed(() => (preview ? samples.value : transcript.value.lines));

        function scrollToEnd(): void {
            void nextTick(() => {
                const element = list.value;
                if (element !== null) element.scrollTop = element.scrollHeight;
            });
        }

        function onScroll(): void {
            const element = list.value;
            if (element !== null) following.value = element.scrollHeight - element.scrollTop - element.clientHeight <= FOLLOW_THRESHOLD_PX;
        }

        watch(
            () => [lines.value.length, lines.value.at(-1), transcript.value.typing, operatorTyping.value],
            () => {
                if (following.value) scrollToEnd();
            },
        );
        onMounted(scrollToEnd);

        /** A link to the site the widget is on stays on it, with the chat. A file, or any other site, opens as it does. */
        function onClick(event: MouseEvent): void {
            if (!settings.value.features.in_page_links || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            // The event's target outside the shadow root is the element itself, so it's read from here.
            const target = event.composedPath()[0];
            const anchor = target instanceof Element ? target.closest<HTMLAnchorElement>(".markdown a[href]") : null;
            const href = anchor?.getAttribute("href") ?? "";
            if (anchor === null || !isSameSite(href, window.location.hostname)) return;
            event.preventDefault();
            emit("followedLink");
            followOnThisSite(href);
        }

        const stopWatching = watch(
            () => screen.value,
            (now) => {
                if (now === "chat") scrollToEnd();
            },
        );
        onBeforeUnmount(stopWatching);

        function quoteOf(line: Exclude<Line, {kind: "notice"}>): Quote {
            return {
                id: line.messageId ?? 0,
                sender_type: line.kind === "customer" ? "customer" : line.kind === "agent" ? "ai" : "operator",
                sender_label: line.kind === "operator" ? (line.operator.name ?? "Operator") : "",
                excerpt: line.text === "" ? null : line.text.slice(0, 140),
            };
        }

        function notice(line: Extract<Line, {kind: "notice"}>) {
            if (line.notice === "joined") {
                return (
                    <div key={line.key} class="handoff-card">
                        <span class="avatar" aria-hidden="true">
                            {line.avatarUrl === null ? (line.name ?? "•").charAt(0).toUpperCase() : <img src={line.avatarUrl} alt="" />}
                        </span>
                        <span>{line.name === null ? t("notices.joined_someone") : t("notices.joined", {name: line.name})}</span>
                    </div>
                );
            }
            return (
                <p key={line.key} class="notice">
                    {line.notice === "transferred" ? t("notices.transferred", {name: line.name ?? ""}) : t(`notices.${line.notice}`)}
                </p>
            );
        }

        return () => {
            const divided = conversationBreaks(lines.value, preview ? [] : transcript.value.breaks);
            const problem =
                failure.value === "connect" || fileProblem.value === null
                    ? null
                    : fileProblem.value === "too_large"
                      ? t("attachments.too_large")
                      : fileProblem.value === "type"
                        ? t("attachments.type")
                        : t("attachments.failed");
            return (
                <div class="screen chat">
                    <PanelHeader />
                    <div ref={list} class="chat-list" role="log" aria-live="polite" onScroll={onScroll} onClick={onClick}>
                        {hasEarlier.value ? (
                            <button
                                type="button"
                                class="earlier"
                                onClick={() => {
                                    following.value = false;
                                    void conversation.loadEarlier();
                                }}
                            >
                                {t("messages.earlier")}
                            </button>
                        ) : null}
                        {loadingLog.value && lines.value.length === 0 ? <p class="notice">{t("messages.loading")}</p> : null}
                        <ConsentLine />
                        {lines.value.map((line) => [
                            // The next conversation goes on under the last, below a line.
                            divided.has(line.key) ? <div key={`break-${line.key}`} class="conversation-break" role="separator" aria-label={t("messages.new_conversation")} /> : null,
                            line.kind === "notice" ? (
                                notice(line)
                            ) : (
                                <Message
                                    key={line.key}
                                    line={line}
                                    onReply={(chosen: Exclude<Line, {kind: "notice"}>) => {
                                        replyTo.value = quoteOf(chosen);
                                    }}
                                />
                            ),
                        ])}
                        {transcript.value.typing ? (
                            <div class="message" aria-label={t("messages.agent_typing")}>
                                <div class="bubble typing">
                                    <span />
                                    <span />
                                    <span />
                                </div>
                            </div>
                        ) : null}
                        {operatorTyping.value === null ? null : <p class="notice typing-name">{t("messages.typing", {name: operatorTyping.value.name ?? t("sender.operator")})}</p>}
                    </div>
                    {failure.value === "connect" ? (
                        <div class="problem-row">
                            <span>{t("problems.connect")}</span>
                            <button
                                type="button"
                                onClick={() => {
                                    void conversation.startChat();
                                }}
                            >
                                {t("problems.try_again")}
                            </button>
                        </div>
                    ) : problem === null ? null : (
                        <p class="problem">{problem}</p>
                    )}
                    <Composer
                        replyTo={replyTo.value}
                        onClearReply={() => {
                            replyTo.value = null;
                        }}
                        onSent={() => {
                            following.value = true;
                            scrollToEnd();
                        }}
                    />
                </div>
            );
        };
    },
});
