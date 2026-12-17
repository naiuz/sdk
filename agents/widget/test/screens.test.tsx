import {MicrophoneError, SessionError} from "@naiuz/agents";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import {App} from "../src/App";
import type {WidgetSettings} from "../src/settings";
import {sessions} from "./fake-conversation";
import {fire, focused, mount, settled} from "./harness";
import type {FakeNode} from "./harness";

vi.mock("@naiuz/agents-vue", () => import("./fake-conversation"));

const KEY = "01hzzzzzzzzzzzzzzzzzzzzzzz";

function widget(change: Partial<WidgetSettings> = {}): WidgetSettings {
    return {
        available: true,
        mode: "voice_and_text",
        locale: "en",
        languages: ["en"],
        branding: {primary_color: "#0EA5E9", text_color: "#FFFFFF", bubble_icon: "default"},
        texts: {title: "Shop", subtitle: "Ask us", welcome: "Hi, I'm Madina", launcher_label: null, consent_text: null, terms_text: null, suggested_questions: []},
        contact: {mode: "agent_asks", fields: {name: {enabled: true, required: true}, phone: {enabled: false, required: false}, email: {enabled: false, required: false}}, consent: null},
        features: {voice: true, attachments: true, sound: false, feedback: false, in_page_links: false},
        terms: null,
        unread: 0,
        has_conversation: false,
        last_message: null,
        ...change,
    };
}

/** The server: what it answers, and what it was asked. */
function serve(settings: WidgetSettings | null, answers: Record<string, () => Response> = {}) {
    const asked: {url: string; init: RequestInit}[] = [];
    const json = (data: unknown, status = 200) => new Response(JSON.stringify({data}), {status});
    vi.stubGlobal("fetch", (url: string, init: RequestInit = {}) => {
        asked.push({url, init});
        const path = url.replace("https://x.uz/api/agents/v1", "").replace(`/widgets/${KEY}`, "/widget").split("?")[0] ?? "";
        const answer = answers[path];
        if (answer !== undefined) return Promise.resolve(answer());
        if (path === "/widget" || path === "/agents/agent_1/widget") return Promise.resolve(json(settings ?? {available: false}));
        if (path === "/sessions") return Promise.resolve(json({token: "session-1", url: "wss://x.uz/ws", voice: true, visitor_token: "visitor-1"}));
        if (path === "/widget/messages") return Promise.resolve(json({messages: [], has_more: false, status: null, conversation_id: null}));
        if (path === "/widget/seen" || path === "/widget/events") return Promise.resolve(new Response(null, {status: 204}));
        if (path === "/widget/unread") return Promise.resolve(json({unread: 0}));
        return Promise.resolve(new Response("{}", {status: 404}));
    });
    return asked;
}

const asksOf = (asked: {url: string; init: RequestInit}[], ending: string) => asked.filter(({url}) => url.split("?")[0]?.endsWith(ending));

async function show(settings: WidgetSettings | null, props: Record<string, unknown> = {}, answers: Record<string, () => Response> = {}) {
    const asked = serve(settings, answers);
    const page = mount(App, {widgetKey: KEY, apiUrl: "https://x.uz", lang: "en", ...props});
    await settled();
    return {page, asked};
}

const pageEvents = new Map<string, () => void>();

beforeEach(() => {
    vi.useFakeTimers({toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"]});
    sessions.length = 0;
    pageEvents.clear();
    vi.stubGlobal("document", {
        documentElement: {lang: "", style: {}},
        visibilityState: "visible",
        addEventListener: (type: string, listener: () => void) => pageEvents.set(type, listener),
        removeEventListener: (type: string) => pageEvents.delete(type),
    });
    vi.stubGlobal("window", {matchMedia: () => ({matches: false, addEventListener: () => undefined, removeEventListener: () => undefined}), addEventListener: () => undefined, removeEventListener: () => undefined, location: {origin: "https://shop.uz", hostname: "shop.uz"}, parent: {postMessage: vi.fn()}});
    vi.stubGlobal("navigator", {languages: ["en"]});
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    vi.stubGlobal("localStorage", (() => {
        const values = new Map<string, string>();
        return {getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key)};
    })());
});

afterEach(() => {
    vi.useRealTimers();
});

function must<Value>(value: Value | undefined): Value {
    if (value === undefined) throw new Error("It isn't there.");
    return value;
}

const conversationFailed = (page: {text: () => string}) => page.text().includes("The call couldn't start");
type Page = Awaited<ReturnType<typeof show>>["page"];
const callbacksOf = (session: (typeof sessions)[number]) => session.callbacks as Record<string, ((value: unknown) => void) | undefined>;
const wordsOf = (node: FakeNode): string => [node.text ?? "", ...node.children.map(wordsOf)].join("").trim();
const languageButton = (page: Page) => must(page.all().find((node) => node.props["aria-haspopup"] === "listbox"));
/** What the language button says: "Language: English". */
const languageShown = (page: Page) => String(languageButton(page).props["aria-label"]);
const languageOptions = (page: Page) => page.all().filter((node) => node.props.role === "option");
/** Opens the language menu and picks the language by its own name. */
async function pickLanguage(page: Page, name: string): Promise<void> {
    fire(languageButton(page), "onClick");
    await settled();
    fire(must(languageOptions(page).find((option) => wordsOf(option).includes(name))), "onClick");
    await settled();
}
const composer = (page: Page) => must(page.all().find((node) => node.tag === "textarea"));
const chat = () => must(sessions[0]);
const call = () => must(sessions[1]);
/** Opens the panel from the pill. */
const openPanel = (page: Page) => page.press("Open chat with Shop");
/** Writes in the field and sends it, opening the panel first if it's shut. */
async function write(page: Page, text: string): Promise<void> {
    if (!page.hasClass("panel")) await openPanel(page);
    fire(composer(page), "onInput", {target: {value: text, style: {}, scrollHeight: 20}});
    await settled();
    fire(must(page.byClass("composer")[0]), "onSubmit", {preventDefault: () => undefined});
    await settled();
}
/** Calls from the orb, opening the panel first if it's shut. */
async function callAgent(page: Page): Promise<void> {
    if (!page.hasClass("panel")) await openPanel(page);
    await page.press("Start a call");
}

describe("the channel page's preview", () => {
    async function previewPage() {
        const parent = {postMessage: vi.fn()};
        let receive: (event: MessageEvent) => void = () => undefined;
        vi.stubGlobal("window", {
            location: {origin: "https://x.uz"},
            parent,
            matchMedia: () => ({matches: false, addEventListener: () => undefined, removeEventListener: () => undefined}),
            addEventListener: (type: string, listener: (event: MessageEvent) => void) => {
                if (type === "message") receive = listener;
            },
            removeEventListener: () => undefined,
        });
        const page = mount(App, {preview: true, lang: "en"});
        await settled();
        const say = async (type: string, payload: unknown) => {
            receive({origin: "https://x.uz", source: parent, data: {type: `neuron-widget:preview:${type}`, payload}} as never);
            await settled();
        };
        return {page, say, parent};
    }

    test("Launcher is the pill, and Welcome and Call are the start, waiting and on a call, a voice-only one too", async () => {
        const {page, say} = await previewPage();
        await say("settings", widget());
        await say("state", "launcher");
        expect(page.hasClass("pill")).toBe(true);
        expect(page.hasClass("panel")).toBe(false);

        await say("state", "welcome");
        expect(page.hasClass("home")).toBe(true);
        expect(page.hasButton("Start a call")).toBe(true);
        expect(page.hasButton("End call")).toBe(false);

        await say("state", "call");
        expect(page.hasClass("home")).toBe(true);
        expect(page.text()).toContain("Speaking");
        for (const words of ["Mute", "End call"]) expect(page.hasButton(words)).toBe(true);

        await say("settings", widget({mode: "voice"}));
        await say("state", "welcome");
        expect(page.hasClass("home")).toBe(true);
        expect(page.hasButton("Start a call")).toBe(true);
        expect(page.all().some((node) => node.tag === "textarea")).toBe(false);
        expect(sessions).toHaveLength(2);
        expect(chat().started).toEqual([]);
        expect(call().started).toEqual([]);
    });

    test("Welcome on a text-only widget is the start with its questions, and Chat a sample with End", async () => {
        const {page, say} = await previewPage();
        const text = widget({mode: "text"});
        await say("settings", {...text, texts: {...text.texts, suggested_questions: ["Narxi qancha?"]}});

        await say("state", "welcome");
        expect(page.text()).toContain("Hi, I'm Madina");
        expect(page.hasButton("Narxi qancha?")).toBe(true);
        expect(page.hasButton("Start a call")).toBe(false);
        expect(page.byClass("bubble-mine")).toHaveLength(0);

        await say("state", "chat");
        expect(page.text()).not.toContain("Hi, I'm Madina");
        expect(page.byClass("bubble-mine")).toHaveLength(1);
        expect(page.hasButton("End chat")).toBe(true);
        expect(chat().started).toEqual([]);
    });

    test("a language picked in the preview goes to the page, and nothing connects", async () => {
        const {page, say, parent} = await previewPage();
        await say("settings", widget({mode: "text", languages: ["en", "ru"]}));
        // The sample of the messages is a conversation going on, which has no language to pick, as on a page.
        await say("state", "chat");
        expect(page.hasClass("language-trigger")).toBe(false);
        await say("state", "welcome");
        await pickLanguage(page, "Русский");
        expect(parent.postMessage).toHaveBeenCalledWith({type: "neuron-widget:preview:locale", payload: "ru"}, "https://x.uz");
        expect(chat().started).toEqual([]);
    });
});

describe("what a page shows", () => {
    test("a pill with the agent's face and the card message, which opens the start, and nothing connects until someone calls or writes", async () => {
        const {page} = await show(widget());
        expect(page.hasClass("pill")).toBe(true);
        expect(page.hasClass("panel")).toBe(false);
        expect(page.text()).toContain("Need help?");
        await openPanel(page);
        expect(page.hasClass("pill")).toBe(false);
        expect(page.hasClass("home")).toBe(true);
        expect(page.text()).toContain("Hi, I'm Madina");
        for (const words of ["Start a call", "Send", "Hide chat"]) expect(page.hasButton(words)).toBe(true);
        // Nothing to end, and nothing to read yet.
        for (const words of ["End chat", "End call", "Show messages"]) expect(page.hasButton(words)).toBe(false);
        expect(chat().started).toEqual([]);
        expect(call().started).toEqual([]);
    });

    test("the field is one row: a file where the widget takes them, the field and Send, and the orb is the call", async () => {
        const row = async (settings: WidgetSettings) => {
            const {page} = await show(settings);
            await openPanel(page);
            const box = must(page.byClass("composer-box")[0]);
            const parts = box.children.filter((child) => !child.tag.startsWith("#")).map((child) => (child.tag === "button" ? String(child.props["aria-label"]) : child.tag));
            const placeholder = composer(page).props.placeholder;
            page.unmount();
            return {parts, placeholder};
        };
        expect(await row(widget())).toEqual({parts: ["input", "Attach a file", "textarea", "Send"], placeholder: "Send a message…"});
        expect((await row(widget({mode: "text", features: {...widget().features, attachments: false}}))).parts).toEqual(["textarea", "Send"]);
    });

    test("the agent's face is the orb, in the pill and the panel, whatever else the branding says", async () => {
        const branding = {...widget().branding, logo_url: "https://shop.uz/logo.png"};
        const {page} = await show(widget({mode: "text", branding}));
        const anImage = () => page.all().some((node) => node.tag === "img");
        expect(anImage()).toBe(false);
        await openPanel(page);
        expect(page.hasClass("panel-header")).toBe(true);
        expect(anImage()).toBe(false);
    });

    test("the pill says the launcher message, when there is one", async () => {
        const {page} = await show(widget({texts: {...widget().texts, launcher_label: "Savol bering"}}));
        expect(page.text()).toContain("Savol bering");
        expect(page.text()).not.toContain("Need help?");
    });

    test("hiding the panel brings the pill back, and it opens where the visitor left it", async () => {
        const {page} = await show(widget({mode: "text"}));
        await write(page, "Salom");
        expect(page.hasClass("chat")).toBe(true);
        await page.press("Hide chat");
        expect(page.hasClass("pill")).toBe(true);
        expect(page.hasClass("panel")).toBe(false);
        expect(chat().ended).toBe(0);
        await openPanel(page);
        expect(page.hasClass("chat")).toBe(true);
    });

    test("the attribution sits under the widget, outside it, shut or open, and at the foot of a phone's full-screen panel", async () => {
        const classes = (node: FakeNode): string[] => {
            const flat = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap(flat) : typeof value === "string" ? value.split(" ") : []);
            return flat(node.props.class);
        };
        const inPanel = (node: FakeNode): boolean => node.parent !== null && (classes(node.parent).includes("panel") || inPanel(node.parent));
        const attribution = (page: Page) => must(page.byClass("attribution")[0]);

        const {page} = await show(widget());
        expect(page.byClass("attribution")).toHaveLength(1);
        expect(inPanel(attribution(page))).toBe(false);
        await openPanel(page);
        expect(page.byClass("attribution")).toHaveLength(1);
        expect(inPanel(attribution(page))).toBe(false);
        page.unmount();

        vi.stubGlobal("window", {
            matchMedia: () => ({matches: true, addEventListener: () => undefined, removeEventListener: () => undefined}),
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            location: {origin: "https://shop.uz", hostname: "shop.uz"},
            parent: {postMessage: vi.fn()},
        });
        const phone = await show(widget());
        await openPanel(phone.page);
        expect(phone.page.hasClass("panel-full")).toBe(true);
        expect(phone.page.byClass("attribution")).toHaveLength(1);
        expect(inPanel(attribution(phone.page))).toBe(true);
    });

    test("nothing, where nothing could answer", async () => {
        const {page} = await show(null);
        expect(page.text()).toBe("");
        expect(page.hasClass("pill")).toBe(false);
    });

    test("nothing, on a site that isn't allowed", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const {page} = await show(widget(), {}, {"/widget": () => new Response(JSON.stringify({error: {code: "origin_not_allowed", message: "Not here"}}), {status: 403})});
        expect(page.hasClass("pill")).toBe(false);
        expect(warn).toHaveBeenCalledWith("[neuronai-agent] Not here");
    });

    test("the pill's count, read out too", async () => {
        const {page} = await show(widget({unread: 12}));
        expect(page.byClass("badge")[0]?.children[0]?.text).toBe("9+");
        expect(page.button("Open chat with Shop 12 new replies")).toBeDefined();
    });

    test("opening clears the count, and says it's been seen", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget({unread: 3}));
        await page.press("Open chat with Shop 3 new replies");
        await vi.advanceTimersByTimeAsync(1100);
        expect(page.hasClass("badge")).toBe(false);
        expect(asksOf(asked, "/seen")).toHaveLength(1);
        expect((asksOf(asked, "/seen")[0]?.init.headers as Record<string, string>)["X-Visitor-Token"]).toBe("visitor-1");
    });
});

describe("each mode", () => {
    test("voice and text: the start has the welcome and what others ask, and a message opens the messages and connects", async () => {
        const {page} = await show(widget({texts: {...widget().texts, suggested_questions: ["Where is my order?"]}, last_message: {excerpt: "Last words", at: null}}));
        await openPanel(page);
        expect(page.text()).toContain("Hi, I'm Madina");
        expect(page.hasButton("Where is my order?")).toBe(true);
        expect(page.text()).not.toContain("Last words");
        await write(page, "Salom");
        expect(page.hasClass("chat")).toBe(true);
        expect(chat().started).toHaveLength(1);
        expect(chat().sent[0]?.text).toBe("Salom");
        // The welcome and the questions stay on the start.
        expect(page.text()).not.toContain("Hi, I'm Madina");
        for (const words of ["Hide chat", "End chat"]) expect(page.hasButton(words)).toBe(true);
        // A chat going on keeps the visitor in it: the face is there, with nothing to press.
        expect(page.hasButton("Back")).toBe(false);
        expect(page.hasClass("header-still")).toBe(true);
    });

    test("once the chat ends, the face is Back, with its chevron on it", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page} = await show(widget(), {}, {"/widget/end": () => new Response(null, {status: 204})});
        await write(page, "Salom");
        await page.press("End chat");
        expect(page.hasClass("chat")).toBe(true);
        expect(page.hasClass("header-still")).toBe(false);
        expect(page.hasClass("face-back")).toBe(true);
        await page.press("Back");
        expect(page.hasClass("home")).toBe(true);
    });

    test("the face in the messages moves with the chat: listening, thinking as the agent writes, speaking as its reply comes in, at rest once it ends", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page} = await show(widget({mode: "text"}), {}, {"/widget/end": () => new Response(null, {status: 204})});
        const face = () => must(page.all().find((node) => node.props.class === "fake-orb" && node.props["data-size"] === 40)).props["data-state"];
        await write(page, "Salom");
        expect(face()).toBe("listening");
        callbacksOf(chat()).onAgentTyping?.(undefined);
        await settled();
        expect(face()).toBe("thinking");
        callbacksOf(chat()).onAgentChatResponsePart?.({eventId: 2, type: "start", text: ""});
        callbacksOf(chat()).onAgentChatResponsePart?.({eventId: 2, type: "delta", text: "Assalomu"});
        await settled();
        expect(face()).toBe("speaking");
        callbacksOf(chat()).onAgentChatResponsePart?.({eventId: 2, type: "stop", text: ""});
        await settled();
        expect(face()).toBe("listening");
        await page.press("End chat");
        expect(face()).toBe("idle");
    });

    test("in a call's messages the face moves as the call does", async () => {
        const {page} = await show(widget());
        await callAgent(page);
        callbacksOf(call()).onMessage?.({source: "ai", message: "Assalomu alaykum", eventId: 1});
        await settled();
        await page.press("Show messages");
        const face = () => must(page.all().find((node) => node.props.class === "fake-orb" && node.props["data-size"] === 40)).props["data-state"];
        expect(face()).toBe("listening");
        call().mode.value = "speaking";
        await settled();
        expect(face()).toBe("speaking");
    });

    test("from a call's messages the way back to its orb stays", async () => {
        const {page} = await show(widget());
        await callAgent(page);
        callbacksOf(call()).onMessage?.({source: "ai", message: "Assalomu alaykum", eventId: 1});
        await settled();
        await page.press("Show messages");
        expect(page.hasClass("chat")).toBe(true);
        expect(page.hasClass("face-back")).toBe(true);
        await page.press("Back");
        expect(page.hasClass("home")).toBe(true);
        expect(page.hasButton("End call")).toBe(true);
    });

    test("text only has no call: the orb is only the face, and writing opens the messages", async () => {
        const {page} = await show(widget({mode: "text"}));
        await openPanel(page);
        expect(page.hasButton("Start a call")).toBe(false);
        await write(page, "Salom");
        expect(page.hasClass("chat")).toBe(true);
        expect(chat().started[0]).toMatchObject({token: "session-1", serverUrl: "wss://x.uz/ws", textOnly: true, overrides: {language: "en"}});
    });

    test("voice only calls from the orb, which runs the call right there, with no way to type", async () => {
        const {page} = await show(widget({mode: "voice"}));
        await openPanel(page);
        expect(page.all().some((node) => node.tag === "textarea")).toBe(false);
        expect(chat().started).toEqual([]);
        await page.press("Start a call");
        // The call opens the conversation, so the agent greets by voice, and the text session follows on its token.
        expect(call().started[0]).toMatchObject({token: "session-1", textOnly: false});
        expect(chat().started[0]).toMatchObject({token: "resume-1", textOnly: true});
        expect(page.hasClass("home")).toBe(true);
        expect(page.text()).toContain("Listening");
        for (const words of ["Mute", "End call"]) expect(page.hasButton(words)).toBe(true);
    });

    test("a call from a chat going on is a second connection on it, and the messages are a press away", async () => {
        // A page reload opens on the start, with the chat it kept going on.
        localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "kept", url: "wss://x.uz/ws"}));
        const {page} = await show(widget());
        await openPanel(page);
        expect(chat().started[0]).toMatchObject({token: "kept"});
        callbacksOf(chat()).onMessage?.({source: "ai", message: "Salom", eventId: 1});
        await settled();
        await page.press("Start a call");
        expect(call().started[0]).toMatchObject({token: "resume-1", textOnly: false});
        expect(page.hasClass("home")).toBe(true);
        for (const words of ["Mute", "End call", "Show messages"]) expect(page.hasButton(words)).toBe(true);
        await page.press("Show messages");
        expect(page.text()).toContain("Salom");
    });

    test("the agent's words in a call reach the messages", async () => {
        const {page} = await show(widget());
        await callAgent(page);
        callbacksOf(call()).onMessage?.({source: "ai", message: "Assalomu alaykum", eventId: 1});
        await settled();
        await page.press("Show messages");
        expect(page.hasClass("chat")).toBe(true);
        expect(page.text()).toContain("Assalomu alaykum");
        expect(call().started).toHaveLength(1);
    });

    test("a contact form before a call sends what it asked with the call's session, and the call runs on the orb", async () => {
        const {page, asked} = await show(widget({mode: "voice", contact: {...widget().contact, mode: "before_chat"}}));
        await callAgent(page);
        fire(must(page.all().find((node) => node.props.autocomplete === "name")), "onInput", {target: {value: "Aziz"}});
        await settled();
        fire(must(page.all().find((node) => node.tag === "form")), "onSubmit", {preventDefault: () => undefined});
        await settled();
        expect(JSON.parse(asksOf(asked, "/sessions")[0]?.init.body as string)).toMatchObject({mode: "voice", contact: {name: "Aziz"}});
        expect(page.hasClass("home")).toBe(true);
        expect(page.hasButton("End call")).toBe(true);
        expect(call().started).toHaveLength(1);
    });

    test("a suggested question sends it", async () => {
        const {page} = await show(widget({texts: {...widget().texts, suggested_questions: ["Where is my order?"]}}));
        await openPanel(page);
        await page.press("Where is my order?");
        expect(page.hasClass("chat")).toBe(true);
        expect(chat().sent[0]?.text).toBe("Where is my order?");
    });
});

describe("before the first message", () => {
    test("Cancel on the terms goes back to the start, and they're asked again", async () => {
        const {page} = await show(widget({mode: "text", terms: {text: "Our terms", url: null}}));
        await write(page, "Salom");
        expect(page.text()).toContain("Our terms");
        await page.press("Cancel");
        expect(page.hasClass("home")).toBe(true);
        expect(chat().started).toEqual([]);
        await write(page, "Salom");
        expect(page.text()).toContain("Our terms");
    });

    test("terms come first, then what was written goes, and they aren't asked again", async () => {
        const {page} = await show(widget({mode: "text", terms: {text: "Our terms", url: "https://shop.uz/terms"}}));
        await write(page, "Salom");
        expect(page.text()).toContain("Our terms");
        expect(chat().started).toEqual([]);
        await page.press("Accept");
        expect(page.hasClass("chat")).toBe(true);
        expect(chat().sent[0]?.text).toBe("Salom");
        expect(localStorage.getItem(`neuronai-widget:${KEY}:terms`)).toBe("1");
    });

    test("a link in the terms that would run something isn't one", async () => {
        const {page} = await show(widget({mode: "text", terms: {text: "x", url: "javascript:alert(1)"}}));
        await write(page, "Salom");
        expect(page.all().filter((node) => node.tag === "a")).toEqual([]);
    });

    test("the contact form sends what it asks for, and shows what the server says", async () => {
        const refused = new Response(JSON.stringify({error: {code: "invalid_request", message: "No", fields: {"contact.name": "That name won't do"}}}), {status: 422});
        const {page, asked} = await show(widget({mode: "text", contact: {...widget().contact, mode: "before_chat"}}), {}, {"/sessions": () => refused});
        await write(page, "Salom");
        const form = () => must(page.all().find((node) => node.tag === "form"));
        fire(form(), "onSubmit", {preventDefault: () => undefined});
        await settled();
        expect(page.text()).toContain("Enter your name.");
        expect(asksOf(asked, "/sessions")).toEqual([]);

        fire(must(page.all().find((node) => node.props.autocomplete === "name")), "onInput", {target: {value: "Aziz"}});
        await settled();
        fire(form(), "onSubmit", {preventDefault: () => undefined});
        await settled();
        expect(JSON.parse(asksOf(asked, "/sessions")[0]?.init.body as string)).toMatchObject({contact: {name: "Aziz"}});
        expect(page.text()).toContain("That name won't do");
        expect(page.hasClass("chat")).toBe(false);
    });

    test("someone it knows isn't asked again", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget({mode: "text", contact: {...widget().contact, mode: "before_chat"}}));
        await write(page, "Salom");
        expect(page.hasClass("chat")).toBe(true);
        expect(JSON.parse(asksOf(asked, "/sessions")[0]?.init.body as string)).toMatchObject({visitor_token: "visitor-1", contact: {}});
    });
});

describe("the conversation", () => {
    async function inChat(change: Partial<WidgetSettings> = {}) {
        const shown = await show(widget({mode: "text", ...change}));
        await write(shown.page, "Salom");
        return shown;
    }

    test("a new visitor's token is kept for next time", async () => {
        await inChat();
        expect(localStorage.getItem(`neuronai-widget:${KEY}:visitor`)).toBe("visitor-1");
    });

    test("what's written shows at once, and a failure offers Retry with the same id", async () => {
        const {page} = await inChat();
        chat().sendWith = () => Promise.reject(new Error("down"));
        await write(page, "Yana");
        expect(page.text()).toContain("Yana");
        expect(page.text()).toContain("Not sent");
        const id = chat().sent[1]?.options.clientMessageId;
        chat().sendWith = null;
        await page.press("Retry");
        expect(chat().sent[2]?.options.clientMessageId).toBe(id);
        expect(page.text()).not.toContain("Not sent");
    });

    test("an operator joining shows who, and their reply and typing say whose", async () => {
        const {page} = await inChat();
        const callbacks = chat().callbacks as Record<string, (value: unknown) => void>;
        const operator = {name: "Dilshod", avatar_url: null};
        callbacks.onHandoff?.({reason: "agent"});
        await settled();
        expect(page.text()).toContain("An operator will reply here soon.");
        callbacks.onOperatorTyping?.({operator});
        await settled();
        expect(page.text()).toContain("Dilshod is typing…");
        callbacks.onMessage?.({source: "operator", message: "Salom", eventId: 3, operator, messageId: 9});
        await settled();
        expect(page.text()).toContain("Dilshod joined the conversation");
        expect(page.text()).not.toContain("is typing");
    });

    test("thumbs show only when the widget has them, and take back on a second press", async () => {
        const without = await inChat();
        callbacksOf(chat()).onMessage?.({source: "ai", message: "Salom", eventId: 2});
        await settled();
        expect(without.page.hasClass("thumb")).toBe(false);
        without.page.unmount();

        sessions.length = 0;
        const {page} = await inChat({features: {...widget().features, feedback: true}});
        callbacksOf(chat()).onMessage?.({source: "ai", message: "Salom", eventId: 2});
        await settled();
        const chosen = (label: string) => {
            const thumb = page.button(label);
            return {pressed: thumb.props["aria-pressed"], filled: (thumb.props.class as unknown[]).includes("thumb-chosen")};
        };
        await page.press("Good reply");
        expect(chosen("Good reply")).toEqual({pressed: true, filled: true});
        expect(chosen("Bad reply")).toEqual({pressed: false, filled: false});
        await page.press("Good reply");
        expect(chosen("Good reply")).toEqual({pressed: false, filled: false});
        expect(chat().feedback).toEqual([[2, "like"], [2, null]]);
    });

    test("thumbs stay off replies of an earlier conversation, and off everything once the session is over", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "kept", url: "wss://x.uz/ws"}));
        const line = {client_message_id: null, event_id: 2, feedback: null, operator: null, sender_type: "ai", reply_to: null, attachments: [], created_at: null};
        const log = {messages: [{...line, id: 1, conversation_id: "conv_0", content: "Oldin"}, {...line, id: 2, conversation_id: "conv_1", event_id: 3, content: "Hozir"}], has_more: false, status: null, conversation_id: "conv_1"};
        const {page} = await show(widget({mode: "text", features: {...widget().features, feedback: true}}), {}, {"/widget/messages": () => new Response(JSON.stringify({data: log}))});
        await openPanel(page);
        await page.press("Show messages");
        expect(page.byClass("message-thumbs")).toHaveLength(1);
        chat().status.value = "disconnected";
        await settled();
        expect(page.byClass("message-thumbs")).toHaveLength(0);
    });

    test("a reply nobody could see counts and chimes, and one they can is seen", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await inChat();
        const message = {source: "ai", message: "Salom", eventId: 2};
        callbacksOf(chat()).onMessage?.(message);
        await vi.advanceTimersByTimeAsync(1100);
        const seen = asksOf(asked, "/seen").length;
        expect(seen).toBeGreaterThan(0);
        await page.press("Hide chat");
        callbacksOf(chat()).onMessage?.({...message, eventId: 3});
        await settled();
        expect(page.byClass("badge")[0]?.children[0]?.text).toBe("1");
    });

    test("connecting that fails says so, and Try again does", async () => {
        const shown = await show(widget({mode: "text"}));
        chat().startWith = () => Promise.reject(new SessionError(1011, "down"));
        await write(shown.page, "Salom");
        expect(shown.page.text()).toContain("We couldn't connect. Try again.");
        chat().startWith = null;
        await shown.page.press("Try again");
        expect(shown.page.text()).not.toContain("We couldn't connect");
    });

    test("a kept token past its life finds the same visitor a new session", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "old", url: "wss://x.uz/ws"}));
        const {page, asked} = await show(widget({mode: "text"}));
        chat().startWith = () => {
            chat().startWith = null;
            return Promise.reject(new SessionError(4001, "expired"));
        };
        await openPanel(page);
        expect(chat().started.map((options) => options.token)).toEqual(["old", "session-1"]);
        expect(JSON.parse(asksOf(asked, "/sessions")[0]?.init.body as string)).toMatchObject({visitor_token: "visitor-1"});
    });

    test("a conversation going on picks up as the panel opens, with no new session", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "kept", url: "wss://x.uz/ws"}));
        const {page, asked} = await show(widget({mode: "text"}));
        expect(chat().started).toEqual([]);
        await openPanel(page);
        expect(chat().started[0]).toMatchObject({token: "kept"});
        expect(asksOf(asked, "/sessions")).toEqual([]);
        expect(page.hasButton("End chat")).toBe(true);
    });

    test("a reply can be quoted a moment after it arrives, once the log has its id", async () => {
        const stored = {id: 7, conversation_id: "conv_1", client_message_id: null, event_id: 4, feedback: null, operator: null, sender_type: "ai", content: "Javob", caption: null, display_text: null, reply_to: null, attachments: [], created_at: "2026-11-05T10:00:00Z"};
        let log: unknown[] = [];
        const {page, asked} = await show(widget({mode: "text"}), {}, {"/widget/messages": () => new Response(JSON.stringify({data: {messages: log, has_more: false, status: null, conversation_id: "conv_1"}}), {status: 200})});
        await write(page, "Salom");
        await settled();
        // The visitor's own message, saved, can be quoted already.
        const replies = () => page.all().filter((node) => node.tag === "button" && node.props["aria-label"] === "Reply").length;
        expect(replies()).toBe(1);
        chat().callbacks.onMessage?.({source: "ai", message: "Javob", eventId: 4} as never);
        await settled();
        expect(replies()).toBe(1);

        // Its record reaches the log just after the reply ends.
        log = [stored];
        const before = asksOf(asked, "/messages").length;
        await vi.advanceTimersByTimeAsync(1500);
        await settled();

        expect(asksOf(asked, "/messages").length).toBe(before + 1);
        expect(replies()).toBe(2);
    });

    test("a file alone has no empty bubble over it", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const file = {id: 1, file_name: "prices.txt", file_type: "text/plain", file_size: 19, preview_kind: null, preview_url: "https://x.uz/f?signature=s", download_url: "https://x.uz/f?signature=s"};
        const line = {conversation_id: "conv_1", client_message_id: null, event_id: null, feedback: null, content: null, caption: null, display_text: null, reply_to: null, attachments: [file], created_at: null};
        const log = {messages: [{...line, id: 1, sender_type: "operator", operator: {name: "Dilshod", avatar_url: null}}, {...line, id: 2, sender_type: "ai", operator: null}], has_more: false, status: null, conversation_id: "conv_1"};
        const {page} = await show(widget({mode: "text"}), {}, {"/widget/messages": () => new Response(JSON.stringify({data: log}), {status: 200})});
        await openPanel(page);
        await page.press("Show messages");
        expect(page.byClass("message-file")).toHaveLength(2);
        expect(page.byClass("bubble")).toHaveLength(0);
    });

    test("conversations from the log are divided by a line where one ends and the next begins", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const line = {client_message_id: null, event_id: null, feedback: null, operator: null, reply_to: null, attachments: [], created_at: null};
        const log = {
            messages: [
                {...line, id: 1, conversation_id: "conv_0", sender_type: "customer", content: "Kecha"},
                {...line, id: 2, conversation_id: "conv_0", sender_type: "ai", content: "Kechagi javob"},
                {...line, id: 3, conversation_id: "conv_1", sender_type: "customer", content: "Bugun"},
            ],
            has_more: false,
            status: null,
            conversation_id: null,
        };
        const {page} = await show(widget({mode: "text"}), {}, {"/widget/messages": () => new Response(JSON.stringify({data: log}))});
        await openPanel(page);
        await page.press("Show messages");
        expect(page.byClass("conversation-break")).toHaveLength(1);
    });

    test("earlier messages show first, from the log", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const log = {messages: [{id: 1, conversation_id: "conv_1", client_message_id: null, event_id: null, feedback: null, operator: null, sender_type: "ai", content: "Oldingi javob", reply_to: null, attachments: [], created_at: null}], has_more: true, status: null, conversation_id: null};
        const {page} = await show(widget({mode: "text"}), {}, {"/widget/messages": () => new Response(JSON.stringify({data: log}))});
        await openPanel(page);
        await page.press("Show messages");
        expect(page.text()).toContain("Oldingi javob");
        expect(page.hasButton("Earlier messages")).toBe(true);
    });
});

describe("ending and the next conversation", () => {
    test("End beside the field ends the chat on the server, keeps what was said, and the next message opens the next one under it", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget({mode: "text"}), {}, {"/widget/end": () => new Response(null, {status: 204})});
        await write(page, "Salom");
        callbacksOf(chat()).onMessage?.({source: "ai", message: "Javob", eventId: 2});
        await settled();
        await page.press("End chat");
        expect(chat().ended).toBe(1);
        expect(asksOf(asked, "/end")).toHaveLength(1);
        expect((asksOf(asked, "/end")[0]?.init.headers as Record<string, string>)["X-Visitor-Token"]).toBe("visitor-1");
        expect(localStorage.getItem(`neuronai-widget:${KEY}:session`)).toBeNull();
        // Nothing says it ended: the thread stays, and End goes.
        expect(page.hasClass("chat")).toBe(true);
        expect(page.text()).toContain("Javob");
        expect(page.text()).not.toContain("ended");
        expect(page.hasButton("End chat")).toBe(false);

        expect(page.byClass("conversation-break")).toHaveLength(0);
        await write(page, "Yana");
        expect(asksOf(asked, "/sessions")).toHaveLength(2);
        expect(page.text()).toContain("Salom");
        expect(page.text()).toContain("Yana");
        expect(page.hasButton("End chat")).toBe(true);
        // The next conversation goes on under a line, which a screen reader names.
        const breaks = page.byClass("conversation-break");
        expect(breaks).toHaveLength(1);
        expect(breaks[0]?.props["aria-label"]).toBe("New conversation");
    });

    test("End on a call ends the call and the conversation, back on the start", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget(), {}, {"/widget/end": () => new Response(null, {status: 204})});
        await callAgent(page);
        expect(page.hasButton("End call")).toBe(true);
        await page.press("End call");
        expect(call().ended).toBe(1);
        expect(chat().ended).toBe(1);
        expect(asksOf(asked, "/end")).toHaveLength(1);
        expect(page.hasClass("home")).toBe(true);
        expect(page.hasButton("Start a call")).toBe(true);
        expect(page.hasButton("End call")).toBe(false);
    });

    test("a conversation the agent ended is over, as after End: the panel opens on nothing, and the next message opens a new one under it", async () => {
        // The stack, 2026-12-04: the agent said goodbye, and opening the panel went back to that conversation, so the next
        // one never greeted. The owner: "there is no continuation of the closed chat, everytime should be new chat openned".
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget({mode: "text"}));
        await write(page, "Salom");
        expect(localStorage.getItem(`neuronai-widget:${KEY}:session`)).not.toBeNull();
        callbacksOf(chat()).onMessage?.({source: "ai", message: "Xayr", eventId: 2});
        callbacksOf(chat()).onDisconnect?.({reason: "server", code: 1000});
        chat().status.value = "disconnected";
        await settled();
        expect(localStorage.getItem(`neuronai-widget:${KEY}:session`)).toBeNull();

        await page.press("Hide chat");
        await openPanel(page);
        expect(chat().started).toHaveLength(1);

        await write(page, "Yana");
        expect(asksOf(asked, "/sessions")).toHaveLength(2);
        expect(chat().started.at(-1)).toMatchObject({token: "session-1"});
        expect(page.text()).toContain("Xayr");
        expect(page.byClass("conversation-break")).toHaveLength(1);
    });

    test("a call after the agent ended the conversation opens a new one, so the agent greets by voice", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget());
        await write(page, "Salom");
        callbacksOf(chat()).onDisconnect?.({reason: "server", code: 1000});
        chat().status.value = "disconnected";
        await settled();
        await page.press("Back");
        await page.press("Start a call");
        expect(asksOf(asked, "/sessions")).toHaveLength(2);
        expect(call().started[0]).toMatchObject({token: "session-1", textOnly: false});
    });

    test("the server ending a conversation says nothing either", async () => {
        const {page} = await show(widget({mode: "text"}));
        await write(page, "Salom");
        callbacksOf(chat()).onDisconnect?.({reason: "server", code: 1000});
        chat().status.value = "disconnected";
        await settled();
        expect(page.byClass("notice")).toHaveLength(0);
        expect(page.hasButton("End chat")).toBe(false);
    });

    test("a conversation opened by writing doesn't show the greeting said before the message, here or from the log", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const greeting = {id: 5, conversation_id: "conv_1", client_message_id: null, event_id: 1, feedback: null, operator: null, sender_type: "ai", content: "Salom, men Madina", reply_to: null, attachments: [], created_at: null};
        let logged: unknown[] = [];
        const {page} = await show(widget({mode: "text"}), {}, {"/widget/messages": () => new Response(JSON.stringify({data: {messages: logged, has_more: false, status: null, conversation_id: "conv_1"}}))});
        chat().startWith = () => {
            callbacksOf(chat()).onConnect?.({conversationId: "conv_1", status: "new", language: "en"});
            callbacksOf(chat()).onAgentTyping?.(undefined);
            callbacksOf(chat()).onMessage?.({source: "ai", message: "Salom, men Madina", eventId: 1});
            return Promise.resolve();
        };
        await write(page, "Narxi qancha?");
        callbacksOf(chat()).onMessage?.({source: "ai", message: "Yetkazib berish bepul", eventId: 2});
        await settled();
        expect(page.text()).not.toContain("Salom, men Madina");
        expect(page.text()).toContain("Yetkazib berish bepul");
        expect(localStorage.getItem(`neuronai-widget:${KEY}:hidden-replies`)).toBe(JSON.stringify(["conv_1:1"]));
        // The log, read after the reply, has the greeting stored, and it stays out.
        logged = [greeting];
        await vi.advanceTimersByTimeAsync(1500);
        await settled();
        expect(page.text()).not.toContain("Salom, men Madina");

        // On the next page the log has it, and it stays out.
        page.unmount();
        sessions.length = 0;
        const next = await show(widget({mode: "text"}), {}, {"/widget/messages": () => new Response(JSON.stringify({data: {messages: [greeting], has_more: false, status: null, conversation_id: "conv_1"}}))});
        await openPanel(next.page);
        expect(next.page.text()).not.toContain("Salom, men Madina");
    });

    test("a call's greeting is spoken, so it shows", async () => {
        const {page} = await show(widget());
        call().startWith = () => {
            callbacksOf(call()).onConnect?.({conversationId: "conv_1", status: "new", language: "en"});
            callbacksOf(call()).onMessage?.({source: "ai", message: "Salom, men Madina", eventId: 1});
            return Promise.resolve();
        };
        await callAgent(page);
        await page.press("Show messages");
        expect(page.text()).toContain("Salom, men Madina");
    });
});

describe("a call that can't be", () => {
    async function calling(mode: WidgetSettings["mode"], error: Error) {
        const {page} = await show(widget({mode}));
        call().startWith = () => Promise.reject(error);
        await callAgent(page);
        return page;
    }

    test("the microphone refused says so under the orb, with the field right there", async () => {
        const page = await calling("voice_and_text", new MicrophoneError("denied"));
        expect(page.hasClass("home")).toBe(true);
        expect(page.byClass("home-problem")).toHaveLength(1);
        expect(page.text()).toContain("Allow microphone access to talk. You can also send a message.");
        expect(page.all().some((node) => node.tag === "textarea")).toBe(true);
        expect(chat().started).toEqual([]);
    });

    test("busy lines say so, and point to the field", async () => {
        const page = await calling("voice_and_text", new SessionError(4009, "busy"));
        expect(page.text()).toContain("All lines are busy. Send a message instead.");
    });

    test("a voice-only widget says what's wrong, and offers the call again", async () => {
        const page = await calling("voice", new MicrophoneError("denied"));
        expect(page.byClass("home-problem")).toHaveLength(1);
        expect(page.text()).toContain("Allow microphone access to talk.");
        expect(page.text()).not.toContain("send a message");
        expect(page.hasButton("Start a call")).toBe(true);
    });

    test("a handoff in a call opens the messages once the call has ended", async () => {
        const {page} = await show(widget());
        await callAgent(page);
        callbacksOf(chat()).onHandoff?.({reason: "agent"});
        await settled();
        expect(page.hasClass("home")).toBe(true);
        expect(page.hasButton("End call")).toBe(true);
        await vi.advanceTimersByTimeAsync(8100);
        callbacksOf(call()).onDisconnect?.(undefined);
        await settled();
        expect(page.hasClass("chat")).toBe(true);
        expect(page.text()).toContain("An operator will reply here soon.");
    });
});

describe("what the review found", () => {
    const fillContact = async (page: Awaited<ReturnType<typeof show>>["page"]) => {
        fire(must(page.all().find((node) => node.props.autocomplete === "name")), "onInput", {target: {value: "Aziz"}});
        await settled();
        fire(must(page.all().find((node) => node.tag === "form")), "onSubmit", {preventDefault: () => undefined});
        await settled();
    };
    const sessionBodies = (asked: {url: string; init: RequestInit}[]) => asksOf(asked, "/sessions").map(({init}) => JSON.parse(init.body as string) as Record<string, unknown>);
    const ok = () => new Response(JSON.stringify({data: {token: "session-1", url: "wss://x.uz/ws", voice: true, visitor_token: "visitor-1"}}), {status: 200});
    const operatorLine = {id: 9, conversation_id: "conv_1", client_message_id: null, event_id: 3, feedback: null, operator: {name: "Dilshod", avatar_url: null}, sender_type: "operator", content: "Javobim tayyor", caption: null, display_text: null, reply_to: null, attachments: [], created_at: null};

    test("a reply waiting opens where it can be read, on any mode", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        for (const mode of ["voice", "voice_and_text"] as const) {
            const {page} = await show(widget({mode, unread: 1}), {}, {"/widget/messages": () => new Response(JSON.stringify({data: {messages: [operatorLine], has_more: false, status: null, conversation_id: "conv_1"}}), {status: 200})});
            await page.press("Open chat with Shop 1 new replies");
            await settled();
            expect(page.hasClass("chat")).toBe(true);
            expect(page.text()).toContain("Javobim tayyor");
            page.unmount();
        }
    });

    test("an operator's reply after a voice-only call counts on the pill, which opens on it", async () => {
        const {page} = await show(widget({mode: "voice"}));
        await callAgent(page);
        call().status.value = "disconnected";
        callbacksOf(call()).onDisconnect?.(undefined);
        await settled();
        await page.press("Hide chat");
        callbacksOf(chat()).onMessage?.({source: "operator", message: "Salom", eventId: 3, operator: {name: "Dilshod", avatar_url: null}, messageId: 9});
        await settled();
        expect(page.byClass("badge")[0]?.children[0]?.text).toBe("1");
        await page.press("Open chat with Shop 1 new replies");
        expect(page.hasClass("chat")).toBe(true);
        expect(page.text()).toContain("Salom");
    });

    test("an operator's file is read from the log, starting before its own message", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget({mode: "text"}));
        await write(page, "Salom");
        callbacksOf(chat()).onMessage?.({source: "operator", message: "", eventId: 3, operator: {name: "Dilshod", avatar_url: null}, messageId: 9});
        await settled();
        expect(asksOf(asked, "/messages").at(-1)?.url).not.toContain("after=9");
    });

    test("a call that failed says so under the orb, and the field still writes", async () => {
        const {page} = await show(widget());
        call().startWith = () => Promise.reject(new SessionError(1011, "down"));
        await callAgent(page);
        expect(page.hasClass("home")).toBe(true);
        expect(page.text()).toContain("The call couldn't start");
        await write(page, "Salom");
        expect(page.hasClass("chat")).toBe(true);
        expect(chat().started).toHaveLength(1);
    });

    test("a text session's token that can't call gives way to a session that can", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "kept", url: "wss://x.uz/ws"}));
        const {page, asked} = await show(widget());
        await openPanel(page);
        let tries = 0;
        call().startWith = () => {
            tries += 1;
            return tries === 1 ? Promise.reject(new SessionError(4003, "not_allowed")) : Promise.resolve();
        };
        await page.press("Start a call");
        expect(call().started).toHaveLength(2);
        expect(call().started[1]).toMatchObject({token: "session-1", textOnly: false});
        expect(sessionBodies(asked).at(-1)).toMatchObject({mode: "voice"});
        expect(page.hasButton("End call")).toBe(true);
        expect(conversationFailed(page)).toBe(false);
    });

    test("an agent's id with such a token can't call, and says so", async () => {
        localStorage.setItem("neuronai-widget:agent_1:session", JSON.stringify({token: "kept", url: "wss://x.uz/ws"}));
        const {page} = await show(widget(), {widgetKey: undefined, agentId: "agent_1"});
        await openPanel(page);
        call().startWith = () => Promise.reject(new SessionError(4003, "not_allowed"));
        await page.press("Start a call");
        expect(page.hasClass("home")).toBe(true);
        expect(page.text()).toContain("Calls aren't available right now.");
    });

    test("a call refused after the contact form says why on the start", async () => {
        const {page} = await show(widget({contact: {...widget().contact, mode: "before_chat"}}));
        await callAgent(page);
        call().startWith = () => Promise.reject(new MicrophoneError("denied"));
        await fillContact(page);
        expect(page.hasClass("home")).toBe(true);
        expect(page.text()).toContain("Allow microphone access to talk.");
    });

    test("what the contact form said survives a call that couldn't be paid for, and goes with what's written next", async () => {
        let tries = 0;
        const {page, asked} = await show(widget({contact: {...widget().contact, mode: "before_chat"}}), {}, {
            "/sessions": () => {
                tries += 1;
                return tries === 1 ? new Response(JSON.stringify({error: {code: "insufficient_balance", message: "No"}}), {status: 402}) : ok();
            },
        });
        await callAgent(page);
        await fillContact(page);
        expect(page.text()).toContain("Calls aren't available right now.");
        // Not asked twice.
        await write(page, "Salom");
        expect(page.hasClass("chat")).toBe(true);
        expect(sessionBodies(asked).at(-1)).toMatchObject({mode: "text", contact: {name: "Aziz"}});
    });

    test("what the contact form said survives a network failure, and the message written before it still goes", async () => {
        let tries = 0;
        const {page, asked} = await show(widget({mode: "text", contact: {...widget().contact, mode: "before_chat"}}), {}, {
            "/sessions": () => {
                tries += 1;
                return tries === 1 ? new Response("{}", {status: 503}) : ok();
            },
        });
        await write(page, "Salom");
        await fillContact(page);
        await settled();
        expect(sessionBodies(asked)).toHaveLength(2);
        expect(sessionBodies(asked).at(-1)).toMatchObject({contact: {name: "Aziz"}});
        expect(chat().started).toHaveLength(1);
        expect(chat().sent[0]?.text).toBe("Salom");
    });

    test("a kept session the server won't take gives way to a new one, for the same visitor", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "old", url: "wss://x.uz/ws"}));
        const {page} = await show(widget({mode: "text"}));
        let tries = 0;
        chat().startWith = () => {
            tries += 1;
            return tries === 1 ? Promise.reject(new SessionError(1011, "internal_error")) : Promise.resolve();
        };
        await openPanel(page);
        expect(chat().started.map((one) => one.token)).toEqual(["old", "session-1"]);
        expect(page.text()).not.toContain("We couldn't connect");
    });

    test("a language the agent no longer has is dropped, not a dead end", async () => {
        const {page} = await show(widget({mode: "text"}));
        let tries = 0;
        chat().startWith = () => {
            tries += 1;
            return tries === 1 ? Promise.reject(new SessionError(4003, "not_allowed")) : Promise.resolve();
        };
        await write(page, "Salom");
        expect(chat().started[0]).toMatchObject({overrides: {language: "en"}});
        expect(chat().started[1]?.overrides).toBeUndefined();
        expect(page.text()).not.toContain("We couldn't connect");
    });

    test("a call that opens the conversation in a language the agent hasn't got goes on in the agent's own", async () => {
        const {page} = await show(widget());
        let tries = 0;
        call().startWith = () => {
            tries += 1;
            return tries === 1 ? Promise.reject(new SessionError(4003, "not_allowed")) : Promise.resolve();
        };
        await callAgent(page);
        expect(call().started.map((one) => one.token)).toEqual(["session-1", "session-1"]);
        expect(call().started[0]).toMatchObject({overrides: {language: "en"}, textOnly: false});
        expect(call().started[1]).toMatchObject({textOnly: false});
        expect(call().started[1]?.overrides).toBeUndefined();
        expect(page.text()).not.toContain("The call couldn't start");
        for (const words of ["Mute", "End call"]) expect(page.hasButton(words)).toBe(true);
    });

    test("a call refused for anything but its language still says it couldn't start", async () => {
        const {page} = await show(widget());
        call().startWith = () => Promise.reject(new SessionError(4003, "not_allowed"));
        await callAgent(page);
        expect(call().started).toHaveLength(2);
        expect(page.text()).toContain("The call couldn't start");
    });

    test("when the agent asks, the consent line sits over the first message, and writing keeps it", async () => {
        const contact = {...widget().contact, mode: "agent_asks" as const, consent: {text: "Maʼlumotlarimni qayta ishlashga roziman", privacy_policy_url: "https://x.uz/p"}};
        const {page, asked} = await show(widget({mode: "text", contact}));
        await openPanel(page);
        expect(page.text()).toContain("Maʼlumotlarimni qayta ishlashga roziman");
        await write(page, "Salom");
        expect(sessionBodies(asked)[0]?.contact).toEqual({});
        expect(sessionBodies(asked).at(-1)).toMatchObject({visitor_token: "visitor-1", contact: {consent: true}});
        expect(page.text()).not.toContain("Maʼlumotlarimni qayta ishlashga roziman");
    });

    test("a plain http page, with no crypto.randomUUID, still sends", async () => {
        vi.stubGlobal("crypto", {getRandomValues: (bytes: Uint8Array) => bytes.fill(7)});
        const {page} = await show(widget({mode: "text"}));
        await write(page, "Salom");
        expect(chat().sent).toHaveLength(1);
        expect(chat().sent[0]?.options.clientMessageId).toMatch(/^[0-9a-f]{32}$/);
    });

    test("a language that can't load leaves the widget where it is", async () => {
        let reads = 0;
        const {page} = await show(widget({languages: ["en", "ru"]}), {}, {
            "/widget": () => {
                reads += 1;
                return reads === 1 ? new Response(JSON.stringify({data: widget({languages: ["en", "ru"]})}), {status: 200}) : new Response("{}", {status: 503});
            },
        });
        await openPanel(page);
        await pickLanguage(page, "Русский");
        expect(page.hasClass("panel")).toBe(true);
        expect(page.hasClass("home")).toBe(true);
    });

    test("hiding the panel on a call leaves the call going, the pill says so, and End is back in the panel", async () => {
        const {page} = await show(widget());
        await callAgent(page);
        await page.press("Hide chat");
        expect(page.hasClass("pill")).toBe(true);
        expect(page.text()).toContain("Listening");
        expect(call().ended).toBe(0);
        await openPanel(page);
        await page.press("End call");
        expect(call().ended).toBe(1);
    });

    test("a call on its way can be stopped, and opens nothing after", async () => {
        let answer: (response: Response) => void = () => undefined;
        const pending = new Promise<Response>((resolve) => {
            answer = resolve;
        });
        const {page} = await show(widget(), {}, {"/sessions": () => pending as unknown as Response});
        await callAgent(page);
        expect(page.text()).toContain("Connecting…");
        await page.press("End call");
        answer(ok());
        await settled();
        expect(call().started).toEqual([]);
    });

    test("a call on its way when the element goes opens nothing", async () => {
        let answer: (response: Response) => void = () => undefined;
        const pending = new Promise<Response>((resolve) => {
            answer = resolve;
        });
        const {page} = await show(widget(), {}, {"/sessions": () => pending as unknown as Response});
        await callAgent(page);
        page.unmount();
        answer(ok());
        await settled();
        expect(call().started).toEqual([]);
    });

    test("a reply read on coming back to the tab is seen, with no count left", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget({mode: "text"}));
        await write(page, "Salom");
        await vi.advanceTimersByTimeAsync(1100);
        const before = asksOf(asked, "/seen").length;
        (document as unknown as {visibilityState: string}).visibilityState = "hidden";
        callbacksOf(chat()).onMessage?.({source: "ai", message: "Salom", eventId: 2});
        await vi.advanceTimersByTimeAsync(1100);
        expect(asksOf(asked, "/seen")).toHaveLength(before);

        (document as unknown as {visibilityState: string}).visibilityState = "visible";
        pageEvents.get("visibilitychange")?.();
        await vi.advanceTimersByTimeAsync(1100);
        expect(asksOf(asked, "/seen").length).toBeGreaterThan(before);
        await page.press("Hide chat");
        expect(page.hasClass("badge")).toBe(false);
    });

    test("the widget's own test page counts no opens", async () => {
        const {page, asked} = await show(widget({mode: "text"}), {test: true});
        await openPanel(page);
        expect(asksOf(asked, "/events")).toEqual([]);
    });

    test("a voice-only widget doesn't tell anyone to send a message", async () => {
        const {page} = await show(widget({mode: "voice"}));
        call().startWith = () => Promise.reject(new SessionError(4010, "balance"));
        await callAgent(page);
        expect(page.text()).toContain("Calls aren't available right now.");
        expect(page.text()).not.toContain("Send a message");
    });

    test("what's typed in the panel stays out of the page's hotkeys", async () => {
        const {page} = await show(widget({mode: "text"}));
        await openPanel(page);
        const panel = page.byClass("panel")[0] as NonNullable<ReturnType<typeof page.byClass>[0]>;
        for (const name of ["onKeydown", "onKeyup", "onKeypress"]) {
            const stopped = vi.fn();
            fire(panel, name, {key: "k", stopPropagation: stopped});
            expect(stopped).toHaveBeenCalled();
        }
    });
});

describe("the language", () => {
    test("there's a chip in the open panel when the agent has more than one, and none on the pill", async () => {
        const single = await show(widget({mode: "text"}));
        await openPanel(single.page);
        // One language is only its name, with nothing to open.
        expect(single.page.hasClass("language-trigger")).toBe(false);
        expect(wordsOf(must(single.page.byClass("language-name")[0]))).toBe("English");
        single.page.unmount();
        sessions.length = 0;
        const {page} = await show(widget({mode: "text", languages: ["uz", "en"]}));
        expect(page.hasClass("pill")).toBe(true);
        expect(page.hasClass("language-trigger")).toBe(false);
        await openPanel(page);
        expect(languageShown(page)).toBe("Language: English");
        expect(languageButton(page).props["aria-expanded"]).toBe(false);
    });

    test("the menu lists the agent's languages by their own names, the chosen one selected and ticked", async () => {
        const {page} = await show(widget({mode: "text", languages: ["uz", "ru", "en"]}));
        await openPanel(page);
        fire(languageButton(page), "onClick");
        await settled();
        const list = must(page.all().find((node) => node.props.role === "listbox"));
        expect(languageButton(page).props["aria-expanded"]).toBe(true);
        expect(languageButton(page).props["aria-controls"]).toBe(list.props.id);
        expect(languageOptions(page).map(wordsOf)).toEqual(["Oʻzbekcha", "Русский", "English"]);
        expect(languageOptions(page).map((option) => option.props["aria-selected"])).toEqual([false, false, true]);
        expect(list.props["aria-activedescendant"]).toBe(languageOptions(page)[2]?.props.id);
        expect(focused.current).toBe(list);
        // A tick, not a dot, and only on the chosen one.
        expect(page.byClass("language-dot")).toHaveLength(0);
        expect(languageOptions(page).map((option) => option.children.some((child) => child.props.class === "language-tick" && child.children.length > 0))).toEqual([false, false, true]);
    });

    test("the button holds every name, the others unseen, so it's as wide as the longest and its menu as wide as it", async () => {
        const {page} = await show(widget({mode: "text", languages: ["uz", "ru", "en"]}));
        await openPanel(page);
        const names = must(page.byClass("language-label")[0]).children;
        expect(names.map(wordsOf)).toEqual(["Oʻzbekcha", "Русский", "English"]);
        expect(names.map((name) => name.props.class === "language-label-sizer")).toEqual([true, true, false]);
        // The menu takes the box's width, which is the button's.
        fire(languageButton(page), "onClick");
        await settled();
        expect(must(page.byClass("language-menu")[0]).parent).toBe(must(page.byClass("language")[0]));
    });

    test("the language hides while a conversation is going on, and is back once it ends", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page} = await show(widget({mode: "text", languages: ["uz", "en"]}), {}, {"/widget/end": () => new Response(null, {status: 204})});
        await openPanel(page);
        expect(page.hasClass("language-trigger")).toBe(true);
        await write(page, "Salom");
        expect(page.hasClass("language-trigger")).toBe(false);
        expect(page.hasClass("language-name")).toBe(false);
        await page.press("End chat");
        // The messages never have it, going on or not; the start has it again.
        expect(page.hasClass("chat")).toBe(true);
        expect(page.hasClass("language-trigger")).toBe(false);
        await page.press("Back");
        expect(page.hasClass("language-trigger")).toBe(true);
    });

    test("the page changes its language, and the open widget changes with it on the spot", async () => {
        const languages = ["uz", "ru", "en"];
        let answer: (response: Response) => void = () => undefined;
        let reads = 0;
        const {page, asked} = await show(null, {}, {
            "/widget": () => {
                reads += 1;
                if (reads === 1) return new Response(JSON.stringify({data: widget({mode: "text", languages})}), {status: 200});
                return new Promise<Response>((resolve) => (answer = resolve)) as unknown as Response;
            },
        });
        await openPanel(page);
        await page.give({lang: "ru"});
        // Its own words don't wait for the server, which only has the site's.
        expect(languageShown(page)).toBe("Язык: Русский");
        expect(page.hasClass("panel")).toBe(true);
        expect(page.text()).toContain("Hi, I'm Madina");
        expect(asked.at(-1)?.url).toContain("lang=ru");
        answer(new Response(JSON.stringify({data: widget({mode: "text", locale: "ru", languages, texts: {...widget().texts, welcome: "Здравствуйте, я Мадина"}})}), {status: 200}));
        await settled();
        expect(page.text()).toContain("Здравствуйте, я Мадина");
        expect(page.hasClass("panel")).toBe(true);
        expect(asksOf(asked, "/sessions")).toHaveLength(0);
    });

    test("a conversation going on keeps its language when the page changes, and the widget takes the page's once it ends", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:visitor`, "visitor-1");
        const {page, asked} = await show(widget({mode: "text", languages: ["uz", "ru", "en"]}), {}, {"/widget/end": () => new Response(null, {status: 204})});
        await write(page, "Hello");
        await page.give({lang: "ru"});
        expect(page.hasButton("End chat")).toBe(true);
        expect(chat().started).toHaveLength(1);
        expect(asked.some(({url}) => url.includes("lang=ru"))).toBe(false);
        await page.press("End chat");
        await page.press("Назад");
        expect(languageShown(page)).toBe("Язык: Русский");
        // Ending it isn't undone by the change of language.
        expect(chat().started).toHaveLength(1);
    });

    test("a page in a language the agent hasn't got leaves the widget in the one the server answers in", async () => {
        const {page, asked} = await show(widget({mode: "text", languages: ["uz", "en"]}));
        await openPanel(page);
        await page.give({lang: "ru"});
        expect(asked.some(({url}) => url.includes("lang=ru"))).toBe(true);
        expect(languageShown(page)).toBe("Language: English");
    });

    test("a page's language the widget can't read changes nothing", async () => {
        const {page, asked} = await show(widget({mode: "text", languages: ["uz", "en"]}));
        await openPanel(page);
        const before = asked.length;
        await page.give({lang: "kk"});
        await page.give({lang: undefined});
        expect(asked).toHaveLength(before);
        expect(languageShown(page)).toBe("Language: English");
    });

    test("a call hides the language too", async () => {
        const {page} = await show(widget({languages: ["uz", "en"]}));
        await openPanel(page);
        expect(page.hasClass("language-trigger")).toBe(true);
        await callAgent(page);
        expect(page.hasButton("End call")).toBe(true);
        expect(page.hasClass("language-trigger")).toBe(false);
    });

    test("the keys open the menu, move through it and pick, and Escape closes it back onto the button", async () => {
        const {page, asked} = await show(widget({mode: "text", languages: ["uz", "ru", "en"]}));
        await openPanel(page);
        const prevented = vi.fn();
        fire(languageButton(page), "onKeydown", {key: "ArrowDown", preventDefault: prevented});
        await settled();
        expect(prevented).toHaveBeenCalled();
        const list = () => must(page.all().find((node) => node.props.role === "listbox"));
        const key = async (name: string) => {
            fire(list(), "onKeydown", {key: name, preventDefault: () => undefined, stopPropagation: () => undefined});
            await settled();
        };
        const highlighted = () => wordsOf(must(languageOptions(page).find((option) => option.props.id === list().props["aria-activedescendant"])));
        expect(highlighted()).toBe("English");
        await key("ArrowUp");
        expect(highlighted()).toBe("Русский");
        await key("Home");
        expect(highlighted()).toBe("Oʻzbekcha");
        await key("ArrowUp");
        expect(highlighted()).toBe("Oʻzbekcha");
        await key("End");
        await key("ArrowDown");
        expect(highlighted()).toBe("English");

        const stopped = vi.fn();
        fire(list(), "onKeydown", {key: "Escape", preventDefault: () => undefined, stopPropagation: stopped});
        await settled();
        // The panel shuts on Escape too: this one stays with the menu.
        expect(stopped).toHaveBeenCalled();
        expect(languageOptions(page)).toHaveLength(0);
        expect(focused.current).toBe(languageButton(page));
        expect(page.hasClass("panel")).toBe(true);

        fire(languageButton(page), "onKeydown", {key: "ArrowDown", preventDefault: () => undefined});
        await settled();
        await key("ArrowUp");
        await key("Enter");
        expect(languageOptions(page)).toHaveLength(0);
        expect(languageShown(page)).toContain("Русский");
        expect(asked.some(({url}) => url.includes("lang=ru"))).toBe(true);
        expect(focused.current).toBe(languageButton(page));
    });

    test("a press anywhere else closes the menu, and the same language picked again changes nothing", async () => {
        const {page, asked} = await show(widget({mode: "text", languages: ["en", "ru"]}));
        await openPanel(page);
        fire(languageButton(page), "onClick");
        await settled();
        (must(pageEvents.get("pointerdown")) as (event: unknown) => void)({composedPath: () => []});
        await settled();
        expect(languageOptions(page)).toHaveLength(0);
        expect(pageEvents.has("pointerdown")).toBe(false);

        const before = asked.length;
        await pickLanguage(page, "English");
        expect(asked).toHaveLength(before);
        expect(chat().ended).toBe(0);
    });

    test("choosing another before writing opens the conversation in it, and it's kept", async () => {
        const {page, asked} = await show(widget({mode: "text", languages: ["uz", "en"]}));
        await openPanel(page);
        await pickLanguage(page, "Oʻzbekcha");
        expect(asked.some(({url}) => url.includes("lang=uz"))).toBe(true);
        await write(page, "Salom");
        expect(chat().started[0]).toMatchObject({overrides: {language: "uz"}});
        expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBe("uz");
    });

    test("a page's language the agent doesn't speak gives way to the one the server answered in", async () => {
        // The page is in English; the agent speaks Uzbek and Russian, and the server answers in Uzbek.
        const {page} = await show(widget({mode: "text", locale: "uz", languages: ["uz", "ru"]}));
        // The pill speaks Uzbek.
        expect(page.text()).toContain("Yordam kerakmi?");
        await page.press("Shop bilan chatni ochish");
        expect(languageShown(page)).toContain("Oʻzbekcha");
    });

    test("a language the agent doesn't speak asks for nothing it would refuse", async () => {
        const {page} = await show(widget({mode: "text", languages: ["uz"]}));
        await write(page, "Salom");
        expect(chat().started[0]?.overrides).toBeUndefined();
    });

    test("a conversation going on connects in its own language, and the widget follows it, sending nothing back", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "kept", url: "wss://x.uz/ws"}));
        const {page, asked} = await show(widget({mode: "text", languages: ["en", "ru"]}));
        await openPanel(page);
        expect(chat().started[0]).toMatchObject({token: "kept"});
        expect(chat().started[0]?.overrides).toBeUndefined();
        // The conversation is in Russian, whatever the page is in.
        callbacksOf(chat()).onConnect?.({conversationId: "conv_1", status: "ai_handling", language: "ru"});
        await settled();
        expect(composer(page).props.placeholder).toBe("Напишите сообщение…");
        expect(asked.some(({url}) => url.includes("lang=ru"))).toBe(true);
        expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBe("ru");
        expect(chat().started).toHaveLength(1);
        expect(chat().ended).toBe(0);
    });

    test("the agent switching languages moves the words with it, and sends nothing back", async () => {
        const {page} = await show(widget({mode: "text", languages: ["en", "ru"], agent_languages: ["en", "ru"]}));
        await write(page, "Salom");
        // A new conversation asks for the chip's language.
        expect(chat().started[0]).toMatchObject({overrides: {language: "en"}});
        callbacksOf(chat()).onConnect?.({conversationId: "conv_1", status: "new", language: "en"});
        callbacksOf(chat()).onLanguageChange?.({language: "ru"});
        await settled();
        expect(composer(page).props.placeholder).toBe("Напишите сообщение…");
        expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBe("ru");
        expect(chat().started).toHaveLength(1);
        expect(chat().ended).toBe(0);
    });

    test("a language the widget has no words for leaves its words where they are", async () => {
        const {page} = await show(widget({mode: "text", languages: ["en", "ru"]}));
        await write(page, "Salom");
        callbacksOf(chat()).onLanguageChange?.({language: "kk"});
        await settled();
        expect(composer(page).props.placeholder).toBe("Send a message…");
        expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBeNull();
    });

    describe("a language of the widget's its agent doesn't speak (owner, 2026-12-04)", () => {
        const englishWidget = () => widget({languages: ["uz", "ru", "en"], agent_languages: ["uz", "ru"]});

        test("a chat stays in it while the agent answers in its own", async () => {
            const {page, asked} = await show({...englishWidget(), mode: "text"});
            await write(page, "Hello");
            // The widget asks for English, and the server opens the conversation in Uzbek.
            expect(chat().started[0]).toMatchObject({overrides: {language: "en"}});
            callbacksOf(chat()).onConnect?.({conversationId: "conv_1", status: "new", language: "uz"});
            callbacksOf(chat()).onLanguageChange?.({language: "uz"});
            await settled();
            expect(composer(page).props.placeholder).toBe("Send a message…");
            expect(asked.some(({url}) => url.includes("lang=uz"))).toBe(false);
            expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBeNull();
        });

        test("picked, then a call: the call's words stay in it", async () => {
            const {page} = await show(englishWidget(), {lang: "uz"});
            await page.press("Shop bilan chatni ochish");
            await pickLanguage(page, "English");
            await callAgent(page);
            expect(call().started[0]).toMatchObject({overrides: {language: "en"}});
            callbacksOf(call()).onConnect?.({conversationId: "conv_1", status: "new", language: "uz"});
            await settled();
            expect(page.hasButton("End call")).toBe(true);
            expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBe("en");
        });

        test("a page reload on the conversation keeps it too", async () => {
            localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "kept", url: "wss://x.uz/ws"}));
            localStorage.setItem(`neuronai-widget:${KEY}:language`, "en");
            const {page} = await show({...englishWidget(), mode: "text"}, {lang: "uz"});
            await openPanel(page);
            callbacksOf(chat()).onConnect?.({conversationId: "conv_1", status: "ai_handling", language: "uz"});
            await settled();
            expect(composer(page).props.placeholder).toBe("Send a message…");
            expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBe("en");
        });

        test("one the agent speaks still follows the conversation", async () => {
            const {page} = await show({...englishWidget(), mode: "text"}, {lang: "ru"});
            await page.press("Открыть чат с Shop");
            await write(page, "Salom");
            callbacksOf(chat()).onConnect?.({conversationId: "conv_1", status: "new", language: "uz"});
            await settled();
            expect(composer(page).props.placeholder).toBe("Xabaringizni yozing…");
            expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBe("uz");
        });
    });

    test("a page reload on a conversation going on starts in its language, over the page's", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:session`, JSON.stringify({token: "kept", url: "wss://x.uz/ws"}));
        localStorage.setItem(`neuronai-widget:${KEY}:language`, "ru");
        const {page, asked} = await show(widget({mode: "text", languages: ["en", "ru"]}));
        expect(asked[0]?.url).toContain("lang=ru");
        expect(page.text()).toContain("Нужна помощь?");
        await page.press("Открыть чат с Shop");
        expect(chat().started[0]?.overrides).toBeUndefined();
    });

    test("with no conversation going on, the page's language comes before the one kept", async () => {
        localStorage.setItem(`neuronai-widget:${KEY}:language`, "ru");
        const {asked} = await show(widget({mode: "text", languages: ["en", "ru"]}));
        expect(asked[0]?.url).toContain("lang=en");
    });

    test("a language picked on the contact form, with nothing connected, goes with the session it opens", async () => {
        const {page} = await show(widget({mode: "text", languages: ["en", "ru"], contact: {...widget().contact, mode: "before_chat"}}));
        await write(page, "Salom");
        await pickLanguage(page, "Русский");
        expect(chat().started).toEqual([]);
        fire(must(page.all().find((node) => node.props.autocomplete === "name")), "onInput", {target: {value: "Aziz"}});
        await settled();
        fire(must(page.all().find((node) => node.tag === "form")), "onSubmit", {preventDefault: () => undefined});
        await settled();
        expect(chat().started[0]).toMatchObject({overrides: {language: "ru"}});
    });

    test("a call that opens the conversation asks for the chip's language, the chat on its token doesn't, and a switch in the call moves the chip", async () => {
        const {page} = await show(widget({mode: "voice", languages: ["en", "ru"]}));
        await callAgent(page);
        expect(call().started[0]).toMatchObject({token: "session-1", overrides: {language: "en"}});
        expect(chat().started[0]).toMatchObject({token: "resume-1"});
        expect(chat().started[0]?.overrides).toBeUndefined();
        expect(page.hasButton("End call")).toBe(true);
        callbacksOf(call()).onLanguageChange?.({language: "ru"});
        await settled();
        // The call runs on the orb, whose End says so in Russian now.
        expect(page.hasButton("Завершить")).toBe(true);
        expect(localStorage.getItem(`neuronai-widget:${KEY}:language`)).toBe("ru");
        expect(call().started).toHaveLength(1);
        expect(chat().started).toHaveLength(1);
    });
});

describe("an element with only an agent's id", () => {
    test("asks at the agent's address, and has no visitor, log or count", async () => {
        const {page, asked} = await show(widget({mode: "text"}), {widgetKey: undefined, agentId: "agent_1"});
        await write(page, "Salom");
        expect(JSON.parse(asksOf(asked, "/sessions")[0]?.init.body as string)).toEqual({agent_id: "agent_1", mode: "text"});
        expect(chat().started[0]?.overrides).toBeUndefined();
        expect(asksOf(asked, "/messages")).toEqual([]);
        expect(asksOf(asked, "/events")).toEqual([]);
    });

    test("uses the protocol's history for what it can't read from a log", async () => {
        const {page} = await show(widget({mode: "text"}), {widgetKey: undefined, agentId: "agent_1"});
        await write(page, "Salom");
        (chat().callbacks as Record<string, (value: unknown) => void>).onHistory?.([{role: "agent", text: "Oldingi", at: "t", message_id: 1, client_message_id: null}]);
        await settled();
        expect(page.text()).toContain("Oldingi");
    });
});
