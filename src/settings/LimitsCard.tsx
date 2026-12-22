import { useState } from "react";
import type { AccountSettings } from "../api/types";
import { t } from "../i18n";
import { SettingRow } from "./ReviewCard";
import { saveAccount, type Run } from "./saves";

type LimitName = "daily" | "weekly" | "per_pull_request";

/** What a limit's field asks to be stored: a whole number, `null` for an empty field (the default), or `undefined` for
 *  anything else, which is not sent. */
export function limitOf(typed: string): number | null | undefined {
  const text = typed.trim();
  if (text === "") return null;
  return /^\d{1,9}$/.test(text) ? Number(text) : undefined;
}

/** One limit's field. It keeps what is typed until the field is left or Enter is pressed, and then saves it if it differs
 *  from what is stored. Something that is not a whole number is said beside the field and is not sent. */
function LimitField({ name, label, stored, placeholder, writes, run }: {
  name: LimitName; label: string; stored: number | null; placeholder: string; writes: boolean; run: Run;
}) {
  const [typed, setTyped] = useState(stored === null ? "" : String(stored));
  const asked = limitOf(typed);
  const wrong = asked === undefined;
  const commit = () => {
    if (asked === undefined || asked === stored) return;
    void run(async (desk) => { await saveAccount(desk, { limits: { [name]: asked } }); return t("settings.said.saved", { what: label }); });
  };
  return (
    <div className="limit">
      <input className="field number mono" type="text" inputMode="numeric" aria-label={label} placeholder={placeholder}
             aria-invalid={wrong || undefined} aria-describedby={wrong ? `${name}-wrong` : undefined} disabled={!writes}
             value={typed} onChange={(event) => setTyped(event.target.value)} onBlur={commit}
             onKeyDown={(event) => { if (event.key === "Enter") commit(); }} />
      {wrong && <span className="limit-wrong" id={`${name}-wrong`} role="alert">{t("settings.limits.notNumber")}</span>}
    </div>
  );
}

/**
 * The account's own review limits. AN EMPTY FIELD IS THE DEFAULT, and its placeholder says what that is. Each field is
 * drawn again from what the server stores whenever that moves (its `key` is the stored value): after a save, and after a
 * read that found somebody else's change. A number the server refused stays in its field, and the line at the head of the
 * screen says it was not kept.
 */
export function LimitsCard({ settings, writes, run }: { settings: AccountSettings; writes: boolean; run: Run }) {
  const { daily, weekly, per_pull_request: perPull } = settings.limits;
  const shown = (value: number | null) => (value === null ? t("settings.limits.none") : String(value));
  return (
    <section className="card settings-card" id="limits" aria-labelledby="limits-h">
      <div className="card-head">
        <div className="card-title">
          <h2 id="limits-h">{t("settings.limits.title")}</h2>
          <span className="quiet-3">{t("settings.limits.sub")}</span>
        </div>
      </div>
      <SettingRow name={t("settings.limits.daily")}
                  help={t("settings.limits.daily.help", { n: shown(daily.default), used: daily.used_today })}>
        <LimitField key={`daily-${daily.value}`} name="daily" label={t("settings.limits.daily")} stored={daily.value}
                    placeholder={shown(daily.default)} writes={writes} run={run} />
      </SettingRow>
      <SettingRow name={t("settings.limits.weekly")} help={t("settings.limits.weekly.help", { used: weekly.used_this_week })}>
        <LimitField key={`weekly-${weekly.value}`} name="weekly" label={t("settings.limits.weekly")} stored={weekly.value}
                    placeholder={shown(weekly.default)} writes={writes} run={run} />
      </SettingRow>
      <SettingRow name={t("settings.limits.perPull")} help={t("settings.limits.perPull.help", { n: shown(perPull.default) })}>
        <LimitField key={`per-pull-${perPull.value}`} name="per_pull_request" label={t("settings.limits.perPull")}
                    stored={perPull.value} placeholder={shown(perPull.default)} writes={writes} run={run} />
      </SettingRow>
    </section>
  );
}
