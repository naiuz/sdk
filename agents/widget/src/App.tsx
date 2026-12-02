import type {ClientToolHandler} from "@naiuz/agents";
import {computed, defineComponent, h, onBeforeUnmount, onMounted, ref, shallowRef, watch} from "vue";
import type {PropType, Ref} from "vue";
import {DEFAULT_API_URL, WidgetApi, WidgetApiError} from "./api";
import type {WidgetIdentity} from "./api";
import {brandColors, orbColors as orbColorsOf} from "./brand";
import {Card, Dock, Minimized} from "./components/Card";
import {Chat} from "./components/Chat";
import {ContactForm} from "./components/ContactForm";
import {Icon} from "./components/Icon";
import {Terms} from "./components/Terms";
import {provideWidget} from "./context";
import type {Screen} from "./context";
import {createI18n, isLocale, resolveLocale} from "./i18n";
import {sayPreviewLocale, usePreviewBridge} from "./preview";
import type {PreviewState} from "./preview";
import type {ContactDetails, Locale, WidgetSettings} from "./settings";
import {createChime} from "./sound";
import {createStorage} from "./storage";
import {useWidgetConversation} from "./useWidgetConversation";

let defaultApiUrl = DEFAULT_API_URL;

export function setDefaultApiUrl(url: string): void {
    defaultApiUrl = url;
}

function parseVariables(json: string | undefined): Record<string, string | number | boolean> | undefined {
    if (json === undefined || json === "") return undefined;
    try {
        const parsed = JSON.parse(json) as unknown;
        return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, string | number | boolean>) : undefined;
    } catch {
        console.warn("[neuronai-agent] dynamic-variables isn't JSON, so it was left out.");
        return undefined;
    }
}

/**
 * The widget. It waits as a card in the corner, with the agent's face and the ways to reach it, and a call runs right
 * there. The chat opens as a panel over the card, or the whole screen on a phone; the visitor can shrink the card to an
 * orb. On the channel page's preview it shows the state the admin picks, and nothing goes anywhere.
 */
export const App = defineComponent({
    name: "NeuronaiAgent",
    props: {
        agentId: {type: String, default: undefined},
        widgetKey: {type: String, default: undefined},
        apiUrl: {type: String, default: undefined},
        lang: {type: String, default: undefined},
        /** On the widget's own test page: its chats show in the inbox as tests. */
        test: {type: Boolean, default: false},
        preview: {type: Boolean, default: false},
        /** Values for the agent's variables, as JSON. */
        dynamicVariables: {type: String, default: undefined},
        /** The client tools this page runs, set as a property. */
        clientTools: {type: Object as PropType<Record<string, ClientToolHandler>>, default: undefined},
    },
    setup(props) {
        const identity: WidgetIdentity | null = props.widgetKey !== undefined ? {widgetKey: props.widgetKey} : props.agentId !== undefined ? {agentId: props.agentId} : null;
        if (identity === null && !props.preview) console.warn("[neuronai-agent] It needs a widget-key or an agent-id.");

        const storage = createStorage(props.widgetKey ?? props.agentId ?? "preview");
        const api = new WidgetApi(props.apiUrl ?? defaultApiUrl, identity ?? {widgetKey: ""});
        // A conversation going on speaks its own language, which the visitor keeps, over the page's.
        const ongoing = storage.session() !== null;
        const requested = resolveLocale(ongoing ? storage.language() : props.lang, ongoing ? (props.lang ?? null) : storage.language(), document.documentElement.lang, navigator.languages);
        const i18n = createI18n(requested ?? "uz");
        const settings = shallowRef<WidgetSettings | null>(null);
        const isOpen = ref(false);
        const screen = ref<Screen>("chat");
        const expanded = ref(false);
        const minimized = ref(!props.preview && storage.minimized());
        const image = ref<{url: string; name: string} | null>(null);
        const phone = typeof window.matchMedia === "function" ? window.matchMedia("(max-width: 480px)") : null;
        const fullScreen = ref(phone?.matches ?? false);
        const busy = ref(false);
        const chime = createChime(() => settings.value?.features.sound ?? false);

        const conversation = useWidgetConversation({
            api,
            storage,
            hasVisitor: props.widgetKey !== undefined,
            settings,
            locale: i18n.locale,
            test: props.test,
            preview: props.preview,
            isOpen,
            clientTools: () => props.clientTools,
            dynamicVariables: () => parseVariables(props.dynamicVariables),
            onChime: () => {
                chime.chime();
            },
            onLanguage: (language) => {
                followConversation(language);
            },
        });

        const colors = computed(() => brandColors(settings.value?.branding.primary_color, settings.value?.branding.text_color));
        const orbColors = computed(() => orbColorsOf(settings.value?.branding.primary_color, settings.value?.branding.orb_color, settings.value?.branding.orb_color_2));

        /** Where the visitor was going, and for a call, whether they asked from the chat, which then stays open. */
        let pending: {target: "chat" | "call"; question: string | undefined; fromChat: boolean} = {target: "chat", question: undefined, fromChat: false};

        function needsTerms(): boolean {
            return settings.value?.terms !== null && settings.value?.terms !== undefined && !storage.termsAccepted();
        }

        function needsContact(): boolean {
            return settings.value?.contact.mode === "before_chat" && storage.visitorToken() === null;
        }

        /** The call runs in the card: a panel that opened for the terms or the form shuts, and the chat it came from stays. */
        function showCall(): void {
            screen.value = "chat";
            if (!pending.fromChat) isOpen.value = false;
        }

        function showChat(): void {
            screen.value = "chat";
            isOpen.value = true;
        }

        function enter(): void {
            const {target, question} = pending;
            if (target === "call") {
                showCall();
                void conversation.startCall();
                return;
            }
            showChat();
            if (question !== undefined) void conversation.send(question);
            else void conversation.startChat();
        }

        function route(next: typeof pending): void {
            pending = next;
            if (props.preview) {
                if (next.target === "chat") showChat();
            } else if (needsTerms()) {
                screen.value = "terms";
                isOpen.value = true;
            } else if (needsContact()) {
                screen.value = "contact";
                isOpen.value = true;
            } else enter();
        }

        function go(target: "chat" | "call", question?: string): void {
            route({target, question, fromChat: isOpen.value && screen.value === "chat"});
        }

        function openChat(): void {
            if (conversation.callLive.value || conversation.calling.value) showChat();
            else go("chat");
        }

        function acceptTerms(): void {
            storage.acceptTerms();
            route(pending);
        }

        async function submitContact(details: ContactDetails): Promise<void> {
            if (busy.value) return;
            busy.value = true;
            const {target, question} = pending;
            // What they said goes with the session that opens the conversation.
            const started = target === "call" ? await conversation.startCall(details) : await conversation.startChat(details);
            busy.value = false;
            if (Object.keys(conversation.contactErrors.value).length > 0) return;
            // A call that can't be goes on as text, with what they said.
            const problem = conversation.callProblem.value;
            if (target === "call" && !started && problem !== null && problem !== "failed" && settings.value?.mode !== "voice") return;
            if (target === "call") showCall();
            else showChat();
            if (started && question !== undefined) void conversation.send(question);
        }

        function close(): void {
            isOpen.value = false;
            expanded.value = false;
        }

        function minimize(): void {
            close();
            minimized.value = true;
            if (!props.preview) storage.setMinimized(true);
        }

        function restore(): void {
            minimized.value = false;
            if (!props.preview) storage.setMinimized(false);
        }

        // A call that can't be goes on as text, where there is text.
        watch(conversation.callProblem, (problem) => {
            if (problem === null || problem === "failed" || settings.value?.mode === "voice") return;
            showChat();
            void conversation.startChat();
        });
        // An operator who took the call over goes on in the chat, where their card is.
        watch(conversation.callEnded, (ended) => {
            if (ended && conversation.handedOffInCall.value) showChat();
        });

        let loads = 0;

        async function load(language: Locale | null): Promise<void> {
            const asked = ++loads;
            try {
                const found = await api.settings(language, storage.visitorToken());
                // A language asked for since has the last word.
                if (asked !== loads) return;
                // On a change of language, what's on the page stays, with any call on it.
                if (found !== null || settings.value === null) settings.value = found;
                if (found !== null) {
                    // A language the agent doesn't speak gives way to the one the server answered in.
                    i18n.locale.value = language !== null && found.languages.includes(language) ? language : found.locale;
                    conversation.unread.value = isOpen.value ? 0 : found.unread;
                }
            } catch (error) {
                if (error instanceof WidgetApiError && error.code === "origin_not_allowed") {
                    console.warn(`[neuronai-agent] ${error.message}`);
                }
            }
        }

        function chooseLanguage(locale: Locale): void {
            storage.setLanguage(locale);
            i18n.locale.value = locale;
            if (props.preview) sayPreviewLocale(locale);
            else void load(locale).then(() => conversation.languageChanged());
        }

        /**
         * The language the conversation is in, as a session opens on it or the agent switches: the widget speaks it too,
         * where it has the words, and the visitor keeps it. The conversation is in it already, so nothing goes back.
         */
        function followConversation(language: string): void {
            if (!isLocale(language)) return;
            storage.setLanguage(language);
            if (language === i18n.locale.value) return;
            i18n.locale.value = language;
            void load(language);
        }

        const previewState = ref<PreviewState | null>(null);
        if (props.preview) {
            usePreviewBridge({settings: settings, state: previewState, fullScreen, i18n});
            // The launcher and the call are the card; the welcome is the chat's first look, or the card where there's no chat.
            watch([previewState, () => settings.value?.mode], ([state, mode]) => {
                if (state === null) return;
                isOpen.value = state === "terms" || state === "contact" || state === "chat" || (state === "welcome" && mode !== "voice");
                screen.value = state === "terms" || state === "contact" ? state : "chat";
            });
        }

        const onPhoneChange = (event: MediaQueryListEvent) => {
            fullScreen.value = event.matches;
        };

        /** A phone's open panel fills the screen, and the page behind it stays where it was. */
        let pageOverflow: string | null = null;
        watch(
            () => isOpen.value && fullScreen.value && screen.value !== "terms" && !props.preview,
            (locked) => {
                const page = document.documentElement;
                if (locked) {
                    pageOverflow = page.style.overflow;
                    page.style.overflow = "hidden";
                } else if (pageOverflow !== null) {
                    page.style.overflow = pageOverflow;
                    pageOverflow = null;
                }
            },
        );

        onMounted(async () => {
            phone?.addEventListener("change", onPhoneChange);
            if (props.preview || identity === null) return;
            await load(requested);
            if (settings.value !== null && storage.takeResumeOpen()) go("chat");
        });

        onBeforeUnmount(() => {
            phone?.removeEventListener("change", onPhoneChange);
            chime.dispose();
            if (pageOverflow !== null) document.documentElement.style.overflow = pageOverflow;
        });

        provideWidget({
            i18n,
            settings: settings as Ref<WidgetSettings>,
            colors,
            orbColors,
            conversation,
            preview: props.preview,
            previewSample: computed(() => previewState.value !== "welcome"),
            previewCall: computed(() => previewState.value === "call"),
            fullScreen,
            screen,
            expanded,
            go,
            openChat,
            close,
            minimize,
            chooseLanguage,
            openImage: (url, name) => {
                image.value = {url, name};
            },
        });

        /** A shadow root hides the field from a page's hotkeys, which would take what's typed here for shortcuts. */
        const keepFromThePage = (event: KeyboardEvent) => {
            event.stopPropagation();
        };

        function renderPanel(current: WidgetSettings, covering: boolean) {
            return (
                <section
                    class={["panel", covering && "panel-full", expanded.value && !fullScreen.value && screen.value === "chat" && "panel-wide", screen.value !== "chat" && "panel-fit"]}
                    role="dialog"
                    aria-label={current.texts.title}
                    onKeyup={keepFromThePage}
                    onKeypress={keepFromThePage}
                    onKeydown={(event: KeyboardEvent) => {
                        keepFromThePage(event);
                        if (event.key !== "Escape") return;
                        if (image.value !== null) image.value = null;
                        else close();
                    }}
                >
                    {screen.value === "chat" ? (
                        <Chat
                            onFollowedLink={() => {
                                // The next page is for reading: a phone's open chat would cover it.
                                if (fullScreen.value) close();
                                else storage.setResumeOpen();
                            }}
                        />
                    ) : null}
                    {screen.value === "terms" ? <Terms onAccept={acceptTerms} /> : null}
                    {screen.value === "contact" ? <ContactForm busy={busy.value} onSubmit={(details: ContactDetails) => void submitContact(details)} /> : null}
                    {image.value === null ? null : (
                        <div class="lightbox">
                            <button
                                type="button"
                                class="header-button lightbox-close"
                                aria-label={i18n.t("header.close")}
                                title={i18n.t("header.close")}
                                onClick={() => {
                                    image.value = null;
                                }}
                            >
                                <Icon name="x" size={18} />
                            </button>
                            <img src={image.value.url} alt={image.value.name} />
                        </div>
                    )}
                </section>
            );
        }

        return () => {
            const current = settings.value;
            if (current === null) return null;
            const [orbOne, orbTwo] = orbColors.value;
            const onCall = conversation.callLive.value || conversation.calling.value;
            const unread = conversation.unread.value;
            // A phone's open panel covers the page, and the card under it. The terms stay a card in the corner.
            const covered = isOpen.value && fullScreen.value && screen.value !== "terms";
            return (
                <div
                    class="root"
                    lang={isLocale(i18n.locale.value) ? i18n.locale.value : undefined}
                    style={{
                        "--brand": colors.value.brand,
                        "--on-brand": colors.value.onBrand,
                        "--brand-hover": colors.value.hover,
                        "--brand-soft": colors.value.soft,
                        "--ring": colors.value.ring,
                        "--ring-halo": colors.value.halo,
                        "--orb-1": orbOne,
                        "--orb-2": orbTwo,
                    }}
                >
                    {covered ? (
                        renderPanel(current, true)
                    ) : (
                        <div class={["stack", fullScreen.value && "stack-phone"]}>
                            {isOpen.value ? renderPanel(current, false) : null}
                            {/* The terms are a card of their own, with Cancel: nothing else waits under them. */}
                            {isOpen.value ? (
                                screen.value === "terms" ? null : <Dock />
                            ) : minimized.value && !onCall ? (
                                <Minimized unread={unread} onRestore={restore} />
                            ) : (
                                <Card unread={unread} />
                            )}
                            {minimized.value && !isOpen.value && !onCall ? null : <p class="attribution">{i18n.t("footer.powered_by")}</p>}
                        </div>
                    )}
                </div>
            );
        };
    },
});
