import type { AccountSettings, Product } from "../api/types";
import { CheckIcon } from "../app/icons";
import { t } from "../i18n";
import { productName } from "./RepositoriesCard";
import { saveAccount, type AccountChange, type Run } from "./saves";
import { Switch } from "./Switch";

/** The languages a review is written in, by the code the server names each with. A code not here is shown as it is. */
const LANGUAGES: Record<string, string> = {
  en: "English", tr: "Türkçe", de: "Deutsch", fr: "Français", es: "Español", it: "Italiano",
};

export function languageName(code: string): string {
  return Object.hasOwn(LANGUAGES, code) ? (LANGUAGES[code] ?? code) : code;
}

/** One setting's row: what it is called, what it does, and its control. */
export function SettingRow({ name, help, children }: { name: string; help: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <div>
        <div className="setting-name">{name}</div>
        <div className="quiet-3 setting-help">{help}</div>
      </div>
      {children}
    </div>
  );
}

/**
 * How the account's reviews are made: the product, the language, and whether the first review says what the change
 * does. THE PRODUCT IS A CHOICE ONLY WHERE THE SERVER OFFERS ONE: an account that is offered nothing else is shown no
 * choice of one.
 */
export function ReviewCard({ settings, writes, run }: { settings: AccountSettings; writes: boolean; run: Run }) {
  const save = (body: AccountChange, what: string) =>
    void run(async (desk) => { await saveAccount(desk, body); return t("settings.said.saved", { what }); });
  const choice = (product: Product) => {
    const on = settings.product.runs === product;
    return (
      <button type="button" className="product-choice" role="radio" aria-checked={on} disabled={!writes}
              onClick={() => { if (!on) save({ product: product === "ultra" ? "ultra" : null }, t("settings.review.product")); }}>
        <span className="product-dot" aria-hidden="true">{on && <CheckIcon />}</span>
        <span>
          <span className="setting-name">{productName(product)}</span>
          <span className="quiet-3 setting-help">
            {t(product === "ultra" ? "settings.review.product.ultra" : "settings.review.product.diffox")}
          </span>
        </span>
      </button>
    );
  };
  return (
    <section className="card settings-card" id="review" aria-labelledby="review-h">
      <div className="card-head">
        <div className="card-title">
          <h2 id="review-h">{t("settings.review.title")}</h2>
          <span className="quiet-3">{t("settings.review.sub")}</span>
        </div>
      </div>
      {settings.product.offered.includes("ultra") && (
        <div className="setting-block">
          <div className="setting-name" id="product-h">{t("settings.review.product")}</div>
          <div className="quiet-3 setting-help">{t("settings.review.product.help")}</div>
          <div className="product-choices" role="radiogroup" aria-labelledby="product-h">
            {choice("diffox")}{choice("ultra")}
          </div>
        </div>
      )}
      <SettingRow name={t("settings.review.lang")} help={t("settings.review.lang.help")}>
        <select className="field select wide" aria-label={t("settings.review.lang")} disabled={!writes}
                value={settings.lang.value ?? ""}
                onChange={(event) => save({ lang: event.target.value === "" ? null : event.target.value }, t("settings.review.lang"))}>
          <option value="">{t("settings.review.lang.default")}</option>
          {settings.lang.offered.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}
        </select>
      </SettingRow>
      <SettingRow name={t("settings.review.notes")} help={t("settings.review.notes.help")}>
        <Switch on={settings.change_notes} label={t("settings.review.notes")} disabled={!writes}
                flip={() => save({ change_notes: !settings.change_notes }, t("settings.review.notes"))} />
      </SettingRow>
    </section>
  );
}
