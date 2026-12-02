/**
 * What a widget keeps in the visitor's browser, by the widget it's for. A page can forbid storage, or a browser can
 * throw when asked: then it lasts as long as the page does, and the visitor starts over next time.
 */
/** A followed link reopens the panel on the page it leads to, not on a visit later on. */
const RESUME_OPEN_FOR_MS = 15_000;
/** The greetings kept out of sight, newest last: a few conversations' worth is plenty. */
const HIDDEN_REPLIES_KEPT = 20;

export interface WidgetStorage {
    visitorToken(): string | null;
    setVisitorToken(token: string): void;
    session(): {token: string; url: string} | null;
    setSession(session: {token: string; url: string}): void;
    forgetSession(): void;
    termsAccepted(): boolean;
    acceptTerms(): void;
    lastOpenedAt(): number | null;
    setLastOpenedAt(at: number): void;
    language(): string | null;
    setLanguage(language: string): void;
    /** A link the visitor followed with the panel open, for the page it brings them to. */
    takeResumeOpen(): boolean;
    setResumeOpen(): void;
    /** The greetings of conversations the visitor opened by writing, as "conversation:event", so the log's copy stays out too. */
    hiddenReplies(): string[];
    hideReply(reply: string): void;
}

type Area = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function memoryArea(): Area {
    const values = new Map<string, string>();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => {
            values.set(key, value);
        },
        removeItem: (key) => {
            values.delete(key);
        },
    };
}

/** An area that never throws: what it can't keep, it keeps in memory. */
function safely(open: () => Area | undefined): Area {
    const memory = memoryArea();
    const attempt = <Result>(run: (area: Area) => Result, otherwise: (area: Area) => Result): Result => {
        try {
            const area = open();
            return area === undefined ? otherwise(memory) : run(area);
        } catch {
            return otherwise(memory);
        }
    };
    return {
        getItem: (key) => memory.getItem(key) ?? attempt((area) => area.getItem(key), () => null),
        setItem: (key, value) => {
            memory.setItem(key, value);
            attempt((area) => {
                area.setItem(key, value);
            }, () => undefined);
        },
        removeItem: (key) => {
            memory.removeItem(key);
            attempt((area) => {
                area.removeItem(key);
            }, () => undefined);
        },
    };
}

export function createStorage(
    id: string,
    areas: {local?: () => Area | undefined; session?: () => Area | undefined} = {},
): WidgetStorage {
    const local = safely(areas.local ?? (() => globalThis.localStorage));
    const tab = safely(areas.session ?? (() => globalThis.sessionStorage));
    const key = (name: string) => `neuronai-widget:${id}:${name}`;

    function hiddenReplies(): string[] {
        try {
            const kept = JSON.parse(local.getItem(key("hidden-replies")) ?? "[]") as unknown;
            return Array.isArray(kept) ? kept.filter((reply): reply is string => typeof reply === "string") : [];
        } catch {
            return [];
        }
    }

    return {
        visitorToken: () => local.getItem(key("visitor")),
        setVisitorToken: (token) => {
            local.setItem(key("visitor"), token);
        },
        session() {
            const kept = local.getItem(key("session"));
            if (kept === null) return null;
            try {
                const session = JSON.parse(kept) as {token?: unknown; url?: unknown};
                return typeof session.token === "string" && typeof session.url === "string" ? {token: session.token, url: session.url} : null;
            } catch {
                return null;
            }
        },
        setSession: (session) => {
            local.setItem(key("session"), JSON.stringify(session));
        },
        forgetSession: () => {
            local.removeItem(key("session"));
        },
        termsAccepted: () => local.getItem(key("terms")) === "1",
        acceptTerms: () => {
            local.setItem(key("terms"), "1");
        },
        lastOpenedAt() {
            const at = Number(local.getItem(key("opened-at")));
            return Number.isFinite(at) && at > 0 ? at : null;
        },
        setLastOpenedAt: (at) => {
            local.setItem(key("opened-at"), String(at));
        },
        language: () => local.getItem(key("language")),
        setLanguage: (language) => {
            local.setItem(key("language"), language);
        },
        takeResumeOpen() {
            const at = Number(tab.getItem(key("resume-open")));
            tab.removeItem(key("resume-open"));
            return at > 0 && Date.now() - at < RESUME_OPEN_FOR_MS;
        },
        setResumeOpen: () => {
            tab.setItem(key("resume-open"), String(Date.now()));
        },
        hiddenReplies,
        hideReply(reply) {
            const kept = hiddenReplies().filter((other) => other !== reply);
            local.setItem(key("hidden-replies"), JSON.stringify([...kept, reply].slice(-HIDDEN_REPLIES_KEPT)));
        },
    };
}
