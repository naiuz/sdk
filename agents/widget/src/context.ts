import {inject, provide} from "vue";
import type {ComputedRef, InjectionKey, Ref} from "vue";
import type {BrandColors} from "./brand";
import type {WidgetI18n} from "./i18n";
import type {Locale, Quote, WidgetSettings} from "./settings";
import type {WidgetConversation} from "./useWidgetConversation";

/**
 * What the open panel shows: the start, with the orb that calls and the field that writes, where a call also runs; the
 * messages; and the terms or the contact form on the way to either.
 */
export type Screen = "home" | "chat" | "contact" | "terms";

/** What every part of the widget shares. The settings can change while it runs, on the channel page's preview. */
export interface WidgetContext {
    i18n: WidgetI18n;
    settings: Ref<WidgetSettings>;
    colors: ComputedRef<BrandColors>;
    orbColors: ComputedRef<[string, string]>;
    conversation: WidgetConversation;
    /** The channel page's preview: it shows the look, and nothing goes anywhere. */
    preview: boolean;
    /** What the preview shows in the messages: a sample conversation, or nothing yet. */
    previewSample: Ref<boolean>;
    /** The preview's Call: the start as it is on a call. */
    previewCall: Ref<boolean>;
    fullScreen: Ref<boolean>;
    screen: Ref<Screen>;
    /** Whether a conversation is going on: a call, or a chat the server holds open. End is there while it is. */
    live: ComputedRef<boolean>;
    /** Goes through the terms and the contact form, if they're still to come, and then calls or writes. */
    go: (target: "chat" | "call", question?: string) => void;
    /** Sends what the visitor wrote, through the terms and the form first if they're still to come. */
    send: (text: string, replyTo: Quote | null) => void;
    /** The messages, without starting anything. */
    showChat: () => void;
    /** Back to the start. */
    showHome: () => void;
    /** Shuts the panel, back to the pill. A call goes on. */
    close: () => void;
    /** Ends the conversation: the call, and the chat on the server too. */
    end: () => void;
    chooseLanguage: (locale: Locale) => void;
    openImage: (url: string, name: string) => void;
}

const KEY: InjectionKey<WidgetContext> = Symbol("neuronai-widget");

export function provideWidget(context: WidgetContext): void {
    provide(KEY, context);
}

export function useWidget(): WidgetContext {
    const context = inject(KEY);
    if (context === undefined) throw new Error("The widget's context isn't provided.");
    return context;
}
