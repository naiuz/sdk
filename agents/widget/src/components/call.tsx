import {computed, h} from "vue";
import type {VNode} from "vue";
import type {WidgetContext} from "../context";
import {Icon} from "./Icon";

/** What a call is doing, for the orb and the pill: the orb's state, its level, the word for it and any problem. */
export function useCall(context: WidgetContext) {
    const {conversation, i18n, previewCall, settings} = context;
    const {t} = i18n;
    const {agentMode, calling, callLive, callProblem} = conversation;
    const live = computed(() => callLive.value || previewCall.value);
    const onCall = computed(() => live.value || calling.value);

    const orbState = computed(() => (previewCall.value ? "speaking" : agentMode.value === "speaking" || agentMode.value === "listening" || agentMode.value === "thinking" ? agentMode.value : "idle"));
    const level = () => (agentMode.value === "speaking" ? conversation.getOutputVolume() : agentMode.value === "listening" ? conversation.getInputVolume() : 0);

    const word = computed(() =>
        calling.value ? t("call.connecting") : previewCall.value || agentMode.value === "speaking" ? t("call.speaking") : agentMode.value === "thinking" ? t("call.thinking") : t("call.listening"),
    );
    const problem = computed(() => {
        switch (callProblem.value) {
            case "microphone":
                return t(settings.value.mode === "voice" ? "problems.microphone_voice" : "problems.microphone");
            case "busy":
                return t(settings.value.mode === "voice" ? "problems.busy_voice" : "problems.busy");
            case "balance":
                return t(settings.value.mode === "voice" ? "problems.balance_voice" : "problems.balance");
            case "failed":
                return t("problems.call_failed");
            default:
                return null;
        }
    });

    return {live, onCall, orbState, level, word, problem};
}

/**
 * Beside the field while a conversation is going on: Mute once a call is live, and End, which ends the call and the
 * conversation with it. Nothing while there's none, as nothing needs ending.
 */
export function liveControls(context: WidgetContext): VNode[] {
    const {conversation, i18n, previewCall, live, end} = context;
    const {t} = i18n;
    if (!live.value) return [];
    const onCall = conversation.callLive.value || conversation.calling.value || previewCall.value;
    const controls: VNode[] = [];
    if (conversation.callLive.value || previewCall.value) {
        const muted = conversation.muted.value;
        controls.push(
            <button
                key="mute"
                type="button"
                class={["tool-button", "live-button", muted && "tool-button-on"]}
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
    const label = onCall ? t("call.end") : t("chat.end");
    controls.push(
        <button key="end" type="button" class="end-button live-button" aria-label={label} title={label} onClick={end}>
            <Icon name="phone-off" size={18} />
        </button>,
    );
    return controls;
}
