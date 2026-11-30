import {defineComponent, h} from "vue";
import {useWidget} from "../context";
import {isSafeLink} from "../links";

/** A short card before the first call or message: the terms, the policy link, Cancel back to the card, and Accept. */
export const Terms = defineComponent({
    name: "Terms",
    emits: ["accept"],
    setup(_props, {emit}) {
        const {settings, colors, i18n, close} = useWidget();
        const {t} = i18n;
        return () => {
            const {terms} = settings.value;
            const url = terms?.url ?? null;
            return (
                <div class="screen form-screen terms">
                    <div class="form-body">
                        <h3 class="form-title">{t("terms.title")}</h3>
                        <p class="form-text">{terms?.text ?? t("terms.default")}</p>
                        {url !== null && isSafeLink(url) ? (
                            <a class="form-link" href={url} target="_blank" rel="noopener noreferrer">
                                {t("terms.link")}
                            </a>
                        ) : null}
                        <div class="form-actions">
                            <button type="button" class="quiet-button" onClick={close}>
                                {t("terms.cancel")}
                            </button>
                            <button
                                type="button"
                                class="primary-button"
                                style={{background: colors.value.brand, color: colors.value.onBrand}}
                                onClick={() => {
                                    emit("accept");
                                }}
                            >
                                {t("terms.accept")}
                            </button>
                        </div>
                    </div>
                </div>
            );
        };
    },
});
