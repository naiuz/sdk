import type {ClientToolHandler} from "@naiuz/agents";
import {computed, defineComponent, h, onBeforeUnmount, onMounted, ref, shallowRef, watch} from "vue";
import type {PropType, Ref} from "vue";
import {DEFAULT_API_URL, WidgetApi, WidgetApiError} from "./api";
import type {WidgetIdentity} from "./api";
import {brandColors, orbColors as orbColorsOf} from "./brand";
import {Chat} from "./components/Chat";
import {ContactForm} from "./components/ContactForm";
import {Home} from "./components/Home";
import {Icon} from "./components/Icon";
import {Pill} from "./components/Pill";
import {Terms} from "./components/Terms";
import {provideWidget} from "./context";
import type {Screen} from "./context";
import {createI18n, isLocale, resolveLocale} from "./i18n";
import {sayPreviewLocale, usePreviewBridge} from "./preview";
import type {PreviewState} from "./preview";
import type {ContactDetails, Locale, Quote, WidgetSettings} from "./settings";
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
 * The widget. It waits as a pill in the corner, with the agent's face, and opens into a panel in its place, or the whole
 * screen on a phone. The panel starts on the orb, which calls, and the field, which writes; a call runs on the orb, and
 * what's written opens the messages. Nothing connects until the visitor calls or writes, and End beside the field ends
 * the conversation; whatever they do next opens the next one under it. On the channel page's preview it shows the state
 * the admin picks, and nothing goes anywhere.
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
        const screen = ref<Screen>("home");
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

        /** Where the visitor was going, and what they asked, while the terms or the contact form come first. */
        let pending: {target: "chat" | "call"; question: string | undefined} = {target: "chat", question: undefined};

        function needsTerms(): boolean {
            return settings.value?.terms !== null && settings.value?.terms !== undefined && !storage.termsAccepted();
        }

        /** The form, before a new visitor's first call or message, unless they've filled it and it's waiting to go. */
        function needsContact(): boolean {
            return settings.value?.contact.mode === "before_chat" && storage.visitorToken() === null && !conversation.contactGiven();
        }

        /** A call runs on the start's orb, with the panel open on it. */
        function showCall(): void {
            screen.value = "home";
            isOpen.value = true;
        }

        function showChat(): void {
            screen.value = "chat";
            isOpen.value = true;
        }

        function showHome(): void {
            screen.value = "home";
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
            else if (storage.session() !== null) void conversation.startChat();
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
            route({target, question});
        }

        function send(text: string, replyTo: Quote | null): void {
            if (props.preview) return;
            if (needsTerms() || needsContact()) {
                go("chat", text);
                return;
            }
            showChat();
            void conversation.send(text, replyTo);
        }

        /** The panel opens where the visitor left it, or on replies waiting to be read, and a conversation going on picks up where it is. */
        function open(): void {
            if (conversation.unread.value > 0) screen.value = "chat";
            isOpen.value = true;
            if (!props.preview && storage.session() !== null && conversation.chatStatus.value === "disconnected") void conversation.startChat();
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
            if (target === "call") showCall();
            else showChat();
            // What they wrote goes, and a session that couldn't open tries again for it, or it waits with Retry.
            if (question !== undefined && (started || target === "chat")) void conversation.send(question);
        }

        function close(): void {
            isOpen.value = false;
        }

        function end(): void {
            if (!props.preview) void conversation.endConversation();
        }

        // An operator who took the call over goes on in the messages, where their card is.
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
         * where it has the words, and the visitor keeps it. The conversation is in it already, so nothing goes back. A
         * language of the widget's its agent doesn't speak stays (owner, 2026-12-04): the agent answers in its own, and the
         * widget's words stay in the one the visitor has.
         */
        function followConversation(language: string): void {
            if (!isLocale(language)) return;
            const spoken = settings.value?.agent_languages;
            if (spoken !== undefined && !spoken.includes(i18n.locale.value)) return;
            storage.setLanguage(language);
            if (language === i18n.locale.value) return;
            i18n.locale.value = language;
            void load(language);
        }

        /** The language the page changed to, until the widget takes it. */
        let pageLanguage: Locale | null = null;

        /** The widget moves to the page's language where it stands. A conversation going on keeps its own until it ends. */
        function followPage(): void {
            if (pageLanguage === null || identity === null || props.preview || conversation.live.value || storage.session() !== null) return;
            const language = pageLanguage;
            pageLanguage = null;
            // One the agent hasn't got is the server's to answer, as when the page loads.
            if (settings.value?.languages.includes(language)) i18n.locale.value = language;
            void load(language);
        }

        watch(
            () => props.lang,
            (language) => {
                pageLanguage = resolveLocale(language, null, "", []);
                followPage();
            },
        );
        watch(conversation.live, followPage);

        const previewState = ref<PreviewState | null>(null);
        if (props.preview) {
            usePreviewBridge({settings: settings, state: previewState, fullScreen, i18n});
            // The launcher is the pill; the welcome and the call are the start, the chat a sample of the messages.
            watch(previewState, (state) => {
                if (state === null) return;
                isOpen.value = state !== "launcher";
                screen.value = state === "terms" || state === "contact" ? state : state === "chat" ? "chat" : "home";
            });
        }

        const onPhoneChange = (event: MediaQueryListEvent) => {
            fullScreen.value = event.matches;
        };

        /** A phone's open panel fills the screen, and the page behind it stays where it was. */
        let pageOverflow: string | null = null;
        watch(
            () => isOpen.value && fullScreen.value && !props.preview,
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
            live: computed(() => conversation.live.value || previewState.value === "chat" || previewState.value === "call"),
            go,
            send,
            showChat,
            showHome,
            close,
            end,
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
                    class={["panel", covering && "panel-full"]}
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
                    {screen.value === "home" ? <Home /> : null}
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
                    {/* Under the widget, outside it, except where the panel fills a phone's screen. */}
                    {covering ? <p class="attribution">{i18n.t("footer.powered_by")}</p> : null}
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
            // A phone's open panel covers the page.
            const covered = isOpen.value && fullScreen.value;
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
                            {isOpen.value ? renderPanel(current, false) : <Pill unread={conversation.unread.value} onOpen={open} />}
                            <p class="attribution">{i18n.t("footer.powered_by")}</p>
                        </div>
                    )}
                </div>
            );
        };
    },
});
