/** Onest for the widget, and IBM Plex Mono for a call's clock, from Google Fonts. */
export const FONTS_URL = "https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600&family=IBM+Plex+Mono:wght@400&display=swap";

/**
 * A shadow root can't declare a font, so the page gets the fonts' stylesheet, once however many widgets it has. Where a
 * site's Content-Security-Policy refuses it, the widget falls back to the system's sans-serif.
 */
export function loadFonts(): void {
    const head = document.head as HTMLHeadElement | null;
    if (head === null) return;
    const already = Array.from(head.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")).some((link) => link.getAttribute("href") === FONTS_URL);
    if (already) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONTS_URL;
    head.append(link);
}
