import {AgentOrb} from "@naiuz/agents-vue";
import {defineComponent, h} from "vue";
import {useWidget} from "../context";
import {useCall} from "./call";

/**
 * The widget on the page, shut: one small pill in the corner with the agent's face and the card message. A call goes on
 * with the panel shut, so the face moves with the voices and the pill says what the call is doing. A press opens the panel
 * in its place. Replies that came while it was shut are counted on it.
 */
export const Pill = defineComponent({
    name: "Pill",
    props: {unread: {type: Number, default: 0}},
    emits: ["open"],
    setup(props, {emit}) {
        const context = useWidget();
        const {settings, orbColors, i18n} = context;
        const {t} = i18n;
        const call = useCall(context);
        return () => {
            const {texts} = settings.value;
            const onCall = call.onCall.value;
            const label = [t("launcher.open", {name: texts.title}), props.unread > 0 ? t("launcher.unread", {count: props.unread}) : ""].join(" ").trim();
            return (
                <div class="pill-wrap">
                    <button
                        type="button"
                        class="pill"
                        aria-label={label}
                        onClick={() => {
                            emit("open");
                        }}
                    >
                        <span class="pill-face">
                            <AgentOrb state={onCall ? call.orbState.value : "idle"} colors={orbColors.value} size={36} level={call.level} />
                        </span>
                        <span class="pill-words">
                            <span class="pill-label">{texts.launcher_label ?? t("card.prompt")}</span>
                            {onCall ? (
                                <span class="pill-status" aria-live="polite">
                                    {call.word.value}
                                </span>
                            ) : null}
                        </span>
                    </button>
                    {props.unread > 0 ? (
                        <span class="badge" aria-hidden="true">
                            {props.unread > 9 ? "9+" : props.unread}
                        </span>
                    ) : null}
                </div>
            );
        };
    },
});
