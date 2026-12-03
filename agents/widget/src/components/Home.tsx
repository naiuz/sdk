import {AgentOrb} from "@naiuz/agents-vue";
import {defineComponent, Fragment, h} from "vue";
import {useWidget} from "../context";
import {isSafeLink} from "../links";
import {liveControls, useCall} from "./call";
import {Composer} from "./Composer";
import {PanelHeader} from "./Header";
import {Icon} from "./Icon";

/** When the agent asks for details, the consent line sits over the visitor's first message, and goes once they've written. */
export const ConsentLine = defineComponent({
    name: "ConsentLine",
    setup() {
        const {settings, i18n, conversation, preview} = useWidget();
        const {t} = i18n;
        return () => {
            const {contact} = settings.value;
            const consent = contact.mode === "agent_asks" ? contact.consent : null;
            if (consent === null || preview || conversation.transcript.value.lines.some((line) => line.kind === "customer")) return null;
            return (
                <p class="consent-line">
                    {consent.text ?? t("contact.consent_default")}
                    {consent.privacy_policy_url === null || !isSafeLink(consent.privacy_policy_url) ? null : (
                        <>
                            {" "}
                            <a href={consent.privacy_policy_url} target="_blank" rel="noopener noreferrer">
                                {t("contact.privacy_policy")}
                            </a>
                        </>
                    )}
                </p>
            );
        };
    },
});

/**
 * The start: the agent's face, which is the call where there's voice, one line under it, what others ask, and the field.
 * Nothing connects until the visitor calls or writes. A call runs right here: the orb moves with the voices, the line says
 * what it's doing, and Mute and End wait beside the field. A call that couldn't start says why on the line, in red.
 */
export const Home = defineComponent({
    name: "Home",
    setup() {
        const context = useWidget();
        const {settings, orbColors, i18n, conversation, preview, go} = context;
        const {t} = i18n;
        const call = useCall(context);
        return () => {
            const {mode, texts} = settings.value;
            const onCall = call.onCall.value;
            const problem = onCall ? null : call.problem.value;
            const line = onCall ? call.word.value : (problem ?? texts.welcome ?? texts.subtitle);
            const hasWritten = conversation.transcript.value.lines.some((one) => one.kind === "customer");
            const questions = mode === "voice" || onCall || hasWritten ? [] : texts.suggested_questions;
            return (
                <div class="screen home">
                    <PanelHeader />
                    <div class="home-body">
                        {mode !== "text" && !onCall ? (
                            <button
                                type="button"
                                class="orb-button"
                                aria-label={t("card.call")}
                                title={t("card.call")}
                                onClick={() => {
                                    go("call");
                                }}
                            >
                                <AgentOrb state="idle" colors={orbColors.value} size={160} />
                                <span class="orb-mark" aria-hidden="true">
                                    <Icon name="phone" size={20} />
                                </span>
                            </button>
                        ) : (
                            <span class="orb">
                                <AgentOrb state={onCall ? call.orbState.value : "idle"} colors={orbColors.value} size={160} level={call.level} />
                            </span>
                        )}
                        {line === null ? null : (
                            <p class={["home-line", onCall && "home-status", problem !== null && "home-problem"]} aria-live="polite">
                                {line}
                            </p>
                        )}
                        {questions.length > 0 ? (
                            <div class="suggestions" role="group" aria-label={t("suggestions.label")}>
                                {questions.map((question) => (
                                    <button
                                        key={question}
                                        type="button"
                                        class="suggestion"
                                        onClick={() => {
                                            if (!preview) go("chat", question);
                                        }}
                                    >
                                        {question}
                                    </button>
                                ))}
                            </div>
                        ) : null}
                    </div>
                    {mode === "voice" ? (
                        <div class="home-controls">{liveControls(context)}</div>
                    ) : (
                        <>
                            <ConsentLine />
                            <Composer />
                        </>
                    )}
                </div>
            );
        };
    },
});
