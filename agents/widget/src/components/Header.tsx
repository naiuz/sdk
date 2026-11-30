import {AgentOrb} from "@naiuz/agents-vue";
import {defineComponent, h, ref, watch} from "vue";
import {useWidget} from "../context";
import {isLocale} from "../i18n";
import {isSafeLink} from "../links";
import {Icon} from "./Icon";

const FLAGS: Record<string, string> = {uz: "🇺🇿", ru: "🇷🇺", en: "🇬🇧"};
const NAMES: Record<string, string> = {uz: "Oʻzbekcha", ru: "Русский", en: "English"};

/** The agent's face: the customer's image if they set one, otherwise the orb. */
export const Face = defineComponent({
    name: "Face",
    props: {size: {type: Number, default: 40}},
    setup(props) {
        const {settings, orbColors} = useWidget();
        const failed = ref(false);
        watch(
            () => settings.value.branding.logo_url,
            () => {
                failed.value = false;
            },
        );
        return () => {
            const logo = settings.value.branding.logo_url ?? null;
            return logo !== null && !failed.value && isSafeLink(logo) ? (
                <img
                    class="face"
                    src={logo}
                    alt=""
                    width={props.size}
                    height={props.size}
                    onError={() => {
                        failed.value = true;
                    }}
                />
            ) : (
                <AgentOrb state="idle" colors={orbColors.value} size={props.size} />
            );
        };
    },
});

/**
 * The language, when the agent has more than one: the flag and a chevron on the card, the flag and the language's own name
 * in the panel. A native select lies over it, so it works by touch and by keys as the page's own would.
 */
export const LanguageChip = defineComponent({
    name: "LanguageChip",
    props: {named: {type: Boolean, default: false}},
    setup(props) {
        const {settings, i18n, chooseLanguage} = useWidget();
        return () => {
            const languages = settings.value.languages.filter(isLocale);
            if (languages.length < 2) return null;
            const current = i18n.locale.value;
            return (
                <label class="language-chip">
                    <span class="flag" aria-hidden="true">
                        {FLAGS[current]}
                    </span>
                    {props.named ? <span aria-hidden="true">{NAMES[current]}</span> : null}
                    <Icon name="down" size={12} />
                    <select
                        aria-label={i18n.t("header.language")}
                        value={current}
                        onChange={(event: Event) => {
                            const chosen = (event.target as HTMLSelectElement).value;
                            if (isLocale(chosen)) chooseLanguage(chosen);
                        }}
                    >
                        {languages.map((language) => (
                            <option key={language} value={language} selected={language === current}>
                                {FLAGS[language]} {NAMES[language]}
                            </option>
                        ))}
                    </select>
                </label>
            );
        };
    },
});

/** A square icon button on the widget's white: hovers in slate, and says what it does to a screen reader. */
export function HeaderButton(props: {label: string; icon: Parameters<typeof Icon>[0]["name"]; onClick: () => void}) {
    return (
        <button type="button" class="header-button" aria-label={props.label} onClick={props.onClick}>
            <Icon name={props.icon} size={18} />
        </button>
    );
}

/** The panel's top: the agent's face and name, the language, and the panel's size, or on a phone the way back to the page. */
export const PanelHeader = defineComponent({
    name: "PanelHeader",
    setup() {
        const {settings, i18n, fullScreen, expanded, close} = useWidget();
        const {t} = i18n;
        return () => (
            <header class="panel-header">
                <Face size={32} />
                <h2 class="title">{settings.value.texts.title}</h2>
                <LanguageChip named />
                {fullScreen.value ? (
                    <HeaderButton label={t("header.close")} icon="down" onClick={close} />
                ) : (
                    <HeaderButton
                        label={expanded.value ? t("header.shrink") : t("header.expand")}
                        icon={expanded.value ? "minimize" : "maximize"}
                        onClick={() => {
                            expanded.value = !expanded.value;
                        }}
                    />
                )}
            </header>
        );
    },
});
