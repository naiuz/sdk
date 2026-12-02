import {AgentOrb} from "@naiuz/agents-vue";
import {computed, defineComponent, h, onBeforeUnmount, ref, watch} from "vue";
import type {VNode} from "vue";
import {callClock} from "../caption";
import {useWidget} from "../context";
import type {WidgetContext} from "../context";
import {Face, HeaderButton} from "./Header";
import {Icon, isIconName} from "./Icon";

/** What a call is doing, for the card, the dock and a phone's strip: the orb's state, its level, the word for it and the clock. */
function useCall(context: WidgetContext) {
    const {conversation, i18n, previewCall, settings} = context;
    const {t} = i18n;
    const {agentMode, calling, callLive, callStartedAt, callProblem} = conversation;
    const live = computed(() => callLive.value || previewCall.value);
    const onCall = computed(() => live.value || calling.value);

    const now = ref(Date.now());
    let clock: ReturnType<typeof setInterval> | undefined;
    watch(
        live,
        (running) => {
            clearInterval(clock);
            if (running) {
                now.value = Date.now();
                clock = setInterval(() => {
                    now.value = Date.now();
                }, 1000);
            }
        },
        {immediate: true},
    );
    onBeforeUnmount(() => {
        clearInterval(clock);
    });

    const orbState = computed(() => (previewCall.value ? "speaking" : agentMode.value === "speaking" || agentMode.value === "listening" || agentMode.value === "thinking" ? agentMode.value : "idle"));
    const level = () => (agentMode.value === "speaking" ? conversation.getOutputVolume() : agentMode.value === "listening" ? conversation.getInputVolume() : 0);

    const word = computed(() =>
        calling.value ? t("call.connecting") : previewCall.value || agentMode.value === "speaking" ? t("call.speaking") : agentMode.value === "thinking" ? t("call.thinking") : t("call.listening"),
    );
    const problem = computed(() => {
        switch (callProblem.value) {
            case "microphone":
                return t("problems.microphone_voice");
            case "busy":
                return t("problems.busy_voice");
            case "balance":
                return t(settings.value.mode === "voice" ? "problems.balance_voice" : "problems.balance");
            case "failed":
                return t("problems.call_failed");
            default:
                return null;
        }
    });
    const elapsed = computed(() => (live.value && callStartedAt.value !== null ? callClock(Math.max(0, now.value - callStartedAt.value)) : null));

    return {live, onCall, orbState, level, word, problem, elapsed};
}

/** Mute and End, wherever a call is going on. Mute waits for the call to be live; End also stops one on its way. */
function callControls(context: WidgetContext, live: boolean): VNode[] {
    const {conversation, i18n} = context;
    const {t} = i18n;
    const muted = conversation.muted.value;
    const controls: VNode[] = [];
    if (live) {
        controls.push(
            <button
                key="mute"
                type="button"
                class={["tool-button", muted && "tool-button-on"]}
                aria-label={muted ? t("call.unmute") : t("call.mute")}
                title={muted ? t("call.unmute") : t("call.mute")}
                aria-pressed={muted}
                onClick={() => {
                    conversation.setMuted(!muted);
                }}
            >
                <Icon name={muted ? "mic-off" : "mic"} size={18} />
            </button>,
        );
    }
    controls.push(
        <button
            key="end"
            type="button"
            class="end-button"
            onClick={() => {
                void conversation.endCall();
            }}
        >
            <Icon name="phone-off" size={16} />
            <span>{t("call.end")}</span>
        </button>,
    );
    return controls;
}

function unreadBadge(count: number): VNode | null {
    return count > 0 ? (
        <span class="badge" aria-hidden="true">
            {count > 9 ? "9+" : count}
        </span>
    ) : null;
}

function openLabel(context: WidgetContext, unread: number): string {
    const {i18n, settings} = context;
    return [i18n.t("launcher.open", {name: settings.value.texts.title}), unread > 0 ? i18n.t("launcher.unread", {count: unread}) : ""].join(" ").trim();
}

/**
 * The widget on the page, as it waits: the agent's face, a line inviting the visitor, and the ways to reach the agent, a
 * message first wherever there's text and the call beside it. A call runs right here, with its state, Mute and End, so
 * nobody forgets it's listening.
 */
export const Card = defineComponent({
    name: "Card",
    props: {unread: {type: Number, default: 0}},
    setup(props) {
        const context = useWidget();
        const {settings, orbColors, i18n, go, openChat, minimize} = context;
        const {t} = i18n;
        const call = useCall(context);
        return () => {
            const {mode, texts} = settings.value;
            const onCall = call.onCall.value;
            const problem = onCall ? null : call.problem.value;
            return (
                <div class="card" role="group" aria-label={texts.title}>
                    <div class="card-top">
                        <span class="card-face">{onCall ? <AgentOrb state={call.orbState.value} colors={orbColors.value} size={36} level={call.level} /> : <Face size={36} />}</span>
                        <p class={["card-words", problem !== null && "card-problem"]} aria-live="polite">
                            {onCall ? call.word.value : (problem ?? texts.launcher_label ?? t("card.prompt"))}
                        </p>
                        {call.elapsed.value === null ? null : <span class="clock">{call.elapsed.value}</span>}
                    </div>
                    <div class="card-actions">
                        {onCall ? (
                            callControls(context, call.live.value)
                        ) : mode === "voice" ? (
                            <button
                                type="button"
                                class="primary-button"
                                onClick={() => {
                                    go("call");
                                }}
                            >
                                <Icon name="phone" size={16} />
                                <span>{t("card.call")}</span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                class="primary-button"
                                onClick={() => {
                                    go("chat");
                                }}
                            >
                                <Icon name="message" size={16} />
                                <span>{t("card.message")}</span>
                                {props.unread > 0 ? <span class="sr-only">{t("launcher.unread", {count: props.unread})}</span> : null}
                                {unreadBadge(props.unread)}
                            </button>
                        )}
                        {/* Where there are both, the call waits beside the message. */}
                        {!onCall && mode === "voice_and_text" ? (
                            <button
                                type="button"
                                class="tool-button"
                                aria-label={t("card.call")}
                                title={t("card.call")}
                                onClick={() => {
                                    go("call");
                                }}
                            >
                                <Icon name="phone" size={18} />
                            </button>
                        ) : null}
                        {/* On a call the chat sits beside it, as it does on a voice-only widget once there's something to read: an operator's reply. */}
                        {(onCall && mode === "voice_and_text") || (mode === "voice" && (props.unread > 0 || context.conversation.handedOffInCall.value)) ? (
                            <button type="button" class="tool-button" aria-label={openLabel(context, props.unread)} title={openLabel(context, props.unread)} onClick={openChat}>
                                <Icon name="message" size={18} />
                                {unreadBadge(props.unread)}
                            </button>
                        ) : null}
                        {onCall ? null : <HeaderButton label={t("header.minimize")} icon="minimize" onClick={minimize} />}
                    </div>
                </div>
            );
        };
    },
});

/** The card shrunk to the orb in the corner, or the customer's icon on their colour. A press brings the card back. */
export const Minimized = defineComponent({
    name: "Minimized",
    props: {unread: {type: Number, default: 0}},
    emits: ["restore"],
    setup(props, {emit}) {
        const context = useWidget();
        const {settings, colors} = context;
        return () => {
            const icon = settings.value.branding.bubble_icon ?? "orb";
            const orb = icon === "orb";
            return (
                <div class="mini-wrap">
                    <button
                        type="button"
                        class="mini"
                        style={orb ? undefined : {background: colors.value.brand, color: settings.value.branding.icon_color ?? colors.value.onBrand}}
                        aria-label={openLabel(context, props.unread)}
                        onClick={() => {
                            emit("restore");
                        }}
                    >
                        {orb ? <Face size={50} /> : <Icon name={isIconName(icon) ? icon : "default"} size={22} />}
                    </button>
                    {unreadBadge(props.unread)}
                </div>
            );
        };
    },
});

/** Under the open panel: back to the card and down to the orb, or on a call, Mute and End beside back to the card. */
export const Dock = defineComponent({
    name: "Dock",
    setup() {
        const context = useWidget();
        const {i18n, close, minimize} = context;
        const {t} = i18n;
        const call = useCall(context);
        return () => (
            <div class="dock">
                {call.onCall.value ? callControls(context, call.live.value) : null}
                <button type="button" class="dock-collapse" aria-label={t("header.collapse")} title={t("header.collapse")} onClick={close}>
                    <Icon name="down" size={18} />
                </button>
                {call.onCall.value ? null : <HeaderButton label={t("header.minimize")} icon="minimize" onClick={minimize} />}
            </div>
        );
    },
});

/** On a phone the panel covers the card and the dock, so a call shows at its top: the orb, its state and clock, Mute and End. */
export const CallStrip = defineComponent({
    name: "CallStrip",
    setup() {
        const context = useWidget();
        const {orbColors} = context;
        const call = useCall(context);
        return () =>
            call.onCall.value ? (
                <div class="call-strip">
                    <AgentOrb state={call.orbState.value} colors={orbColors.value} size={28} level={call.level} />
                    <p class="card-words" aria-live="polite">
                        {call.word.value}
                    </p>
                    {call.elapsed.value === null ? null : <span class="clock">{call.elapsed.value}</span>}
                    {callControls(context, call.live.value)}
                </div>
            ) : null;
    },
});
