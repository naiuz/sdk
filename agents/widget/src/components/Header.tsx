import {AgentOrb} from "@naiuz/agents-vue";
import type {OrbState} from "@naiuz/agents-vue";
import {computed, defineComponent, h, nextTick, onBeforeUnmount, ref, shallowRef} from "vue";
import type {PropType} from "vue";
import {useWidget} from "../context";
import {flagMarkup} from "../flags";
import {isLocale} from "../i18n";
import type {Locale} from "../settings";
import {useCall} from "./call";
import {Icon} from "./Icon";

const NAMES: Record<Locale, string> = {uz: "Oʻzbekcha", ru: "Русский", en: "English"};

let made = 0;

/** A fresh prefix for ids inside the widget's shadow root. */
function uniqueId(name: string): string {
    made += 1;
    return `${name}-${String(made)}`;
}

/** Puts focus on an element, where the element can take it. */
function focusOn(element: HTMLElement | null): void {
    if (element !== null && typeof element.focus === "function") element.focus();
}

/** The agent's face: the orb, in the agent's colours, doing what the agent is doing. */
export const Face = defineComponent({
    name: "Face",
    props: {
        size: {type: Number, default: 40},
        state: {type: String as PropType<OrbState>, default: "idle"},
        level: {type: Function as PropType<() => number>, default: undefined},
    },
    setup(props) {
        const {orbColors} = useWidget();
        return () => <AgentOrb state={props.state} colors={orbColors.value} size={props.size} level={props.level} />;
    },
});

/** A language's flag, 20 × 15, beside its name. */
const Flag = defineComponent({
    name: "Flag",
    props: {locale: {type: String as () => Locale, required: true}},
    setup(props) {
        const prefix = uniqueId("flag");
        return () => <span class="flag" aria-hidden="true" innerHTML={flagMarkup(props.locale, prefix)} />;
    },
});

/**
 * The language, in the open panel's header: an outlined button with the flag, the language's own name and a chevron, which
 * opens a menu of the agent's languages as wide as itself, the chosen one ticked in the brand colour. The button is as wide
 * as the longest name, so it keeps its width from one language to the next. Enter, Space or the down arrow open it; the
 * arrows move through it, Enter or Space pick, Escape closes it back onto the button, and so does a press anywhere else.
 * With one language it's only the name.
 */
export const LanguageChip = defineComponent({
    name: "LanguageChip",
    setup() {
        const {settings, i18n, chooseLanguage} = useWidget();
        const id = uniqueId("language");
        const open = ref(false);
        const active = ref(0);
        const box = shallowRef<HTMLElement | null>(null);
        const trigger = shallowRef<HTMLElement | null>(null);
        const list = shallowRef<HTMLElement | null>(null);
        const languages = computed(() => settings.value.languages.filter(isLocale));

        function onPressElsewhere(event: Event): void {
            if (box.value !== null && event.composedPath().includes(box.value)) return;
            close(false);
        }

        function show(at: number): void {
            active.value = Math.max(0, Math.min(languages.value.length - 1, at));
            if (open.value) return;
            open.value = true;
            document.addEventListener("pointerdown", onPressElsewhere, true);
            void nextTick(() => {
                focusOn(list.value);
            });
        }

        function close(backToButton: boolean): void {
            if (!open.value) return;
            open.value = false;
            document.removeEventListener("pointerdown", onPressElsewhere, true);
            if (backToButton) focusOn(trigger.value);
        }

        function pick(locale: Locale): void {
            close(true);
            if (locale !== i18n.locale.value) chooseLanguage(locale);
        }

        const chosenAt = () => Math.max(0, languages.value.indexOf(i18n.locale.value));

        function onTriggerKeydown(event: KeyboardEvent): void {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                show(event.key === "ArrowUp" && !open.value ? languages.value.length - 1 : chosenAt());
            }
        }

        function onListKeydown(event: KeyboardEvent): void {
            const last = languages.value.length - 1;
            switch (event.key) {
                case "ArrowDown":
                    active.value = Math.min(last, active.value + 1);
                    break;
                case "ArrowUp":
                    active.value = Math.max(0, active.value - 1);
                    break;
                case "Home":
                    active.value = 0;
                    break;
                case "End":
                    active.value = last;
                    break;
                case "Enter":
                case " ": {
                    const chosen = languages.value[active.value];
                    if (chosen !== undefined) pick(chosen);
                    break;
                }
                case "Escape":
                    // The panel closes on Escape too: this one only closes the menu.
                    event.stopPropagation();
                    close(true);
                    break;
                case "Tab":
                    close(false);
                    return;
                default:
                    return;
            }
            event.preventDefault();
        }

        onBeforeUnmount(() => {
            document.removeEventListener("pointerdown", onPressElsewhere, true);
        });

        return () => {
            const current = i18n.locale.value;
            if (languages.value.length === 0) return null;
            if (languages.value.length === 1) {
                return (
                    <span class="language-name">
                        <Flag locale={current} />
                        <span>{NAMES[current]}</span>
                    </span>
                );
            }
            const listId = `${id}-list`;
            return (
                <div ref={box} class="language">
                    <button
                        ref={trigger}
                        type="button"
                        class={["language-trigger", open.value && "language-trigger-open"]}
                        aria-haspopup="listbox"
                        aria-expanded={open.value}
                        aria-controls={open.value ? listId : undefined}
                        aria-label={`${i18n.t("header.language")}: ${NAMES[current]}`}
                        onClick={() => {
                            if (open.value) close(false);
                            else show(chosenAt());
                        }}
                        onKeydown={onTriggerKeydown}
                    >
                        <Flag locale={current} />
                        <span class="language-label">
                            {languages.value.map((language) => (
                                <span key={language} class={language === current ? undefined : "language-label-sizer"}>
                                    {NAMES[language]}
                                </span>
                            ))}
                        </span>
                        <Icon name="down" size={14} />
                    </button>
                    {open.value ? (
                        <ul
                            ref={list}
                            id={listId}
                            class="language-menu"
                            role="listbox"
                            tabindex={-1}
                            aria-label={i18n.t("header.language")}
                            aria-activedescendant={`${id}-${String(active.value)}`}
                            onKeydown={onListKeydown}
                        >
                            {languages.value.map((language, index) => (
                                <li
                                    key={language}
                                    id={`${id}-${String(index)}`}
                                    class={["language-option", index === active.value && "language-option-active"]}
                                    role="option"
                                    aria-selected={language === current}
                                    onClick={() => {
                                        pick(language);
                                    }}
                                    onPointermove={() => {
                                        active.value = index;
                                    }}
                                >
                                    <Flag locale={language} />
                                    <span class="language-option-name">{NAMES[language]}</span>
                                    <span class="language-tick" aria-hidden="true">
                                        {language === current ? <Icon name="check" size={14} /> : null}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </div>
            );
        };
    },
});

/** A square ghost icon button on the widget's white: hovers in a tenth of the brand, says what it does to a screen reader, and shows it as a tooltip. */
export function HeaderButton(props: {label: string; icon: Parameters<typeof Icon>[0]["name"]; onClick: () => void}) {
    return (
        <button type="button" class="header-button" aria-label={props.label} title={props.label} onClick={props.onClick}>
            <Icon name={props.icon} size={18} />
        </button>
    );
}

/**
 * The panel's top, three places and nothing else. On the left, the way between the start and the messages: from the start
 * a chat icon once there's something to read, and from the messages or the form the agent's face with a chevron on it in a
 * small white disc, back to the start. A chat going on keeps the visitor in its messages (owner, 2026-12-04): the face is
 * there without the chevron, and isn't a button, until it ends; a call's place is the start, so from its messages the way
 * back stays. In the middle the language, on the start and the form, until a conversation is going on: a chat or a call is
 * in the language it opened in, and the messages never have it (owner, 2026-12-04). On the right the way back to the pill.
 */
export const PanelHeader = defineComponent({
    name: "PanelHeader",
    setup() {
        const context = useWidget();
        const {i18n, fullScreen, screen, conversation, preview, previewSample, previewCall, live, close, showChat, showHome} = context;
        const {t} = i18n;
        const call = useCall(context);
        /**
         * The face in the messages moves with the conversation (owner, 2026-12-04): a call's state and voice, the agent
         * writing (thinking) and its reply coming in (speaking), and listening while a chat goes on. With nothing going on it
         * rests, as every orb at idle does.
         */
        const faceState = computed<OrbState>(() => {
            if (call.onCall.value) return call.orbState.value === "idle" ? "listening" : call.orbState.value;
            if (!live.value) return "idle";
            const {typing, lines} = conversation.transcript.value;
            if (typing) return "thinking";
            const last = lines.at(-1);
            return last?.kind === "agent" && last.streaming ? "speaking" : "listening";
        });
        const faceLevel = () => (call.onCall.value ? call.level() : 0);
        return () => {
            const hasMessages = preview ? previewSample.value : conversation.transcript.value.lines.length > 0 || conversation.loadingLog.value;
            const onCall = previewCall.value || conversation.calling.value || conversation.callLive.value;
            const left =
                screen.value === "home" ? (
                    hasMessages ? (
                        <HeaderButton label={t("header.messages")} icon="message" onClick={showChat} />
                    ) : null
                ) : screen.value === "chat" && live.value && !onCall ? (
                    <span class="header-still" aria-hidden="true">
                        <Face size={40} state={faceState.value} level={faceLevel} />
                    </span>
                ) : (
                    <button type="button" class="header-button header-face" aria-label={t("header.back")} title={t("header.back")} onClick={showHome}>
                        <Face size={40} state={faceState.value} level={faceLevel} />
                        <span class="face-back" aria-hidden="true">
                            <Icon name="back" size={14} />
                        </span>
                    </button>
                );
            return (
                <header class="panel-header">
                    <div class="panel-header-side">{left}</div>
                    <div class="panel-header-middle">{screen.value === "chat" || live.value ? null : <LanguageChip />}</div>
                    <div class="panel-header-side panel-header-end">
                        <HeaderButton label={t("header.collapse")} icon={fullScreen.value ? "down" : "minimize"} onClick={close} />
                    </div>
                </header>
            );
        };
    },
});
