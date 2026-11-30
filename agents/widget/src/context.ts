import {inject, provide} from "vue";
import type {ComputedRef, InjectionKey, Ref} from "vue";
import type {BrandColors} from "./brand";
import type {WidgetI18n} from "./i18n";
import type {Locale, WidgetSettings} from "./settings";
import type {WidgetConversation} from "./useWidgetConversation";

/** What the open panel shows. A call runs in the card, so it has no screen of its own. */
export type Screen = "chat" | "contact" | "terms";

/** What every part of the widget shares. The settings can change while it runs, on the channel page's preview. */
export interface WidgetContext {
    i18n: WidgetI18n;
    settings: Ref<WidgetSettings>;
    colors: ComputedRef<BrandColors>;
    orbColors: ComputedRef<[string, string]>;
    conversation: WidgetConversation;
    /** The channel page's preview: it shows the look, and nothing goes anywhere. */
    preview: boolean;
    /** What the preview shows in the chat: a sample conversation, or a first look with its welcome. */
    previewSample: Ref<boolean>;
    /** The preview's Call: the card as it is on a call. */
    previewCall: Ref<boolean>;
    fullScreen: Ref<boolean>;
    screen: Ref<Screen>;
    /** The panel at its large size, on a computer. */
    expanded: Ref<boolean>;
    /** Goes through the terms and the contact form, if they're still to come, and then there. */
    go: (target: "chat" | "call", question?: string) => void;
    /** Opens the chat. On a call it's the call's transcript, and nothing new connects. */
    openChat: () => void;
    /** Shuts the panel, back to the card. */
    close: () => void;
    /** Shrinks the card to the orb in the corner. */
    minimize: () => void;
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
