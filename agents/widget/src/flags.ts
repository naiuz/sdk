import type {Locale} from "./settings";

/**
 * The flags of the widget's languages, as flag-icons draws them (MIT), the ones the dashboard shows. They're drawn rather
 * than emoji, which Windows shows as two letters. `ID` stands for each flag's own prefix, since the Uzbek one repeats its
 * star by reference and two flags on the panel would otherwise share ids.
 */
const MARKUP: Record<Locale, string> = {
    uz: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" preserveAspectRatio="none"><path fill="#1eb53a" d="M0 320h640v160H0z"/><path fill="#0099b5" d="M0 0h640v160H0z"/><path fill="#ce1126" d="M0 153.6h640v172.8H0z"/><path fill="#fff" d="M0 163.2h640v153.6H0z"/><circle cx="134.4" cy="76.8" r="57.6" fill="#fff"/><circle cx="153.6" cy="76.8" r="57.6" fill="#0099b5"/><g fill="#fff" transform="translate(261.1 122.9)scale(1.92)"><g id="ID-e"><g id="ID-d"><g id="ID-c"><g id="ID-b"><path id="ID-a" d="M0-6-1.9-.3 1 .7"/><use href="#ID-a" transform="scale(-1 1)"/></g><use href="#ID-b" transform="rotate(72)"/></g><use href="#ID-b" transform="rotate(-72)"/><use href="#ID-c" transform="rotate(144)"/></g><use href="#ID-d" y="-24"/><use href="#ID-d" y="-48"/></g><use href="#ID-e" x="24"/><use href="#ID-e" x="48"/><use href="#ID-d" x="-48"/><use href="#ID-d" x="-24"/><use href="#ID-d" x="-24" y="-24"/></g></svg>`,
    ru: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" preserveAspectRatio="none"><path fill="#fff" d="M0 0h640v160H0z"/><path fill="#0039a6" d="M0 160h640v160H0z"/><path fill="#d52b1e" d="M0 320h640v160H0z"/></svg>`,
    en: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" preserveAspectRatio="none"><path fill="#012169" d="M0 0h640v480H0z"/><path fill="#fff" d="m75 0 244 181L562 0h78v62L400 241l240 178v61h-80L320 301 81 480H0v-60l239-178L0 64V0z"/><path fill="#c8102e" d="m424 281 216 159v40L369 281zm-184 20 6 35L54 480H0zM640 0v3L391 191l2-44L590 0zM0 0l239 176h-60L0 42z"/><path fill="#fff" d="M241 0v480h160V0zM0 160v160h640V160z"/><path fill="#c8102e" d="M0 193v96h640v-96zM273 0v480h96V0z"/></svg>`,
};

/** A language's flag as markup, its ids under `prefix`. */
export function flagMarkup(locale: Locale, prefix: string): string {
    return MARKUP[locale].replaceAll("ID-", `${prefix}-`);
}
