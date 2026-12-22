import { useRef, useState, type FormEvent } from "react";
import type { KeyState } from "../api/types";
import { CheckIcon } from "../app/icons";
import { t } from "../i18n";
import { dayWithYear } from "../i18n/numbers";
import { SettingRow } from "./ReviewCard";
import { keepKey, removeKey, type Run } from "./saves";

/**
 * The account's own Anthropic key: whether one is stored, its last four characters, and for an owner who stored it and
 * when. An owner can replace it and remove it.
 *
 * 🔴 THE KEY IS TYPED INTO A FIELD THAT HIDES IT AND LEAVES THE FIELD THE MOMENT IT IS SENT: the field is emptied before
 * the request goes, whatever the answer turns out to be, so a refused key is pasted again and is never left on the
 * screen. REMOVING ASKS ONCE MORE: the reviews run on this key, and a link pressed by mistake would stop them. SAVING AN
 * EMPTY FIELD SAYS WHAT IS MISSING, beside the field, and sends nothing: a button that is only greyed out says nothing of
 * why. It is closed only where the server cannot keep a key at all, and the row's help says so.
 *
 * WHAT A SAVE DID IS SAID IN THE CARD, where it was pressed. The page's one line at its head says it too, and is
 * out of sight from here: the card is far down the page, and a key replaced in silence can only be told by reading its
 * last four characters against the old ones. So the card says the new key's last four, the old key's when one
 * was replaced, and a refusal beside the field it refused; and the button says it is asking Anthropic while it does.
 */

/** What the last press in this card came to, said in the card. */
type Outcome =
  | { tone: "working" }
  | { tone: "saved"; tail: string | null; before: string | null; released: number }
  | { tone: "removed" }
  | { tone: "refused"; text: string };
export function KeyCard({ stored, writes, run }: { stored: KeyState; writes: boolean; run: Run }) {
  const [typed, setTyped] = useState("");
  const [empty, setEmpty] = useState(false);
  const [asking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const sealed = stored.vault_ready !== false;
  const keep = (event: FormEvent) => {
    event.preventDefault();
    const key = typed.trim();
    if (key === "") {
      setEmpty(true);
      field.current?.focus();
      return;
    }
    setTyped("");
    const before = stored.present ? stored.tail : null;
    let kept: KeyState | null = null;
    setOutcome({ tone: "working" });
    void run(async (desk) => {
      kept = await keepKey(desk, key);
      const released = kept.released_held_work ?? 0;
      return released > 0 ? t("settings.key.saved.released", { n: released }) : t("settings.key.saved");
    }).then((said) => {
      const saved = kept as KeyState | null;
      setOutcome(said.tone === "saved" && saved !== null
        ? { tone: "saved", tail: saved.tail, before, released: saved.released_held_work ?? 0 }
        : { tone: "refused", text: said.text });
    });
  };
  const remove = () => {
    setAsking(false);
    setOutcome({ tone: "working" });
    void run(async (desk) => { await removeKey(desk); return t("settings.key.removed"); }).then((said) => {
      setOutcome(said.tone === "saved" ? { tone: "removed" } : { tone: "refused", text: said.text });
    });
  };
  const working = outcome?.tone === "working";
  return (
    <section className="card settings-card" id="key" aria-labelledby="key-h">
      <div className="card-head">
        <div className="card-title">
          <h2 id="key-h">{t("settings.key.title")}</h2>
          <span className="quiet-3">{t("settings.key.sub")}</span>
        </div>
      </div>
      {stored.present && stored.tail !== null ? (
        <div className="key-held">
          <span className={outcome?.tone === "saved" ? "key-tail mono fresh" : "key-tail mono"}
                aria-label={t("settings.key.tail", { tail: stored.tail })}>
            <span aria-hidden="true">····{stored.tail}</span>
          </span>
          {stored.set_by !== null && stored.set_at !== null && (
            <span className="quiet-3">{t("settings.key.by", { login: stored.set_by.login, day: dayWithYear(stored.set_at.slice(0, 10)) })}</span>
          )}
          {writes && !asking && (
            <button type="button" className="link-button key-remove" onClick={() => setAsking(true)}>{t("settings.key.remove")}</button>
          )}
          {writes && asking && (
            <div className="key-ask" role="group" aria-label={t("settings.key.remove")}>
              <span>{t("settings.key.remove.ask")}</span>
              <button type="button" className="button" onClick={remove}>{t("settings.key.remove.yes")}</button>
              <button type="button" className="button" onClick={() => setAsking(false)}>{t("settings.key.remove.no")}</button>
            </div>
          )}
        </div>
      ) : <p className="key-held quiet">{t("settings.key.absent")}</p>}
      {outcome !== null && outcome.tone !== "working" && <KeySaid outcome={outcome} />}
      <p className="quiet-3 settings-lead">{t("settings.key.lead")}</p>
      {writes && (
        <SettingRow name={t(stored.present ? "settings.key.new" : "settings.key.first")}
                    help={sealed ? t(stored.present ? "settings.key.new.help" : "settings.key.first.help") : t("settings.refused.key.vault")}>
          <form className="key-form" onSubmit={keep}>
            <input ref={field} className="field key-field mono" type="password" autoComplete="off" spellCheck={false}
                   aria-label={t("settings.key.field")} placeholder="sk-ant-…" disabled={!sealed}
                   aria-invalid={empty || undefined} aria-describedby={empty ? "key-empty" : undefined}
                   value={typed} onChange={(event) => { setTyped(event.target.value); setEmpty(false); }} />
            <button type="submit" className="button primary" disabled={!sealed || working} aria-busy={working || undefined}>
              {/* BOTH WORDS ARE LAID IN ONE CELL and the one not said is hidden, so the button keeps the width of the
                  longer and nothing beside it moves while Anthropic is asked */}
              <span className="button-swap">
                <span>{t(working ? "settings.key.checking" : "settings.key.save")}</span>
                <span aria-hidden="true">{t(working ? "settings.key.save" : "settings.key.checking")}</span>
              </span>
            </button>
            {empty && <span className="limit-wrong key-empty" id="key-empty" role="alert">{t("settings.key.empty")}</span>}
          </form>
        </SettingRow>
      )}
    </section>
  );
}

/** What the last press came to, in the card: the new key by its last four and the one it replaced, the key gone, or why
 *  nothing was kept. A status, so a screen reader says it once it is written. */
function KeySaid({ outcome }: { outcome: Exclude<Outcome, { tone: "working" }> }) {
  if (outcome.tone === "refused") {
    return <p className="key-said" role="status" data-tone="refused">{outcome.text}</p>;
  }
  if (outcome.tone === "removed") {
    return (
      <p className="key-said" role="status" data-tone="saved">
        <CheckIcon /><span>{t("settings.key.said.removed")}</span>
      </p>
    );
  }
  const replaced = outcome.before !== null && outcome.before !== outcome.tail;
  return (
    <p className="key-said" role="status" data-tone="saved">
      <CheckIcon />
      <span>
        <b>{t("settings.key.said.saved", { tail: outcome.tail ?? "" })}</b>
        {replaced && <> {t("settings.key.said.replaced", { tail: outcome.before ?? "" })}</>}
        {outcome.released > 0 && <> {t("settings.key.said.released", { n: outcome.released })}</>}
      </span>
    </p>
  );
}
