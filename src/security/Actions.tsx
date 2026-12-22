import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Security } from "../api/types";
import { CheckIcon, ShieldIcon } from "../app/icons";
import { useServices } from "../app/services";
import { t } from "../i18n";
import { askCodeScan, askRuleCheck, securityRefusal, type Queued } from "./writes";

type Row = Security["repositories"][number];

/**
 * The two things a reader can start for ONE repository, the one the screen is narrowed to: a rule check, and a code
 * scan where the server offers one there (its code cell is not `null`). WITH NO REPOSITORY CHOSEN NEITHER IS OFFERED,
 * and the screen says to choose one: a scan of every repository at a press is nobody's intent. THE CODE SCAN ASKS ONCE
 * MORE, because it runs on the account's own key. What was queued is said in a line, and the screen is read again, so
 * a cell that is now being checked says so.
 */
export function SecurityActions({ installationId, row }: { installationId: number; row: Row | null }) {
  const { api } = useServices();
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: "saved" | "refused"; text: string } | null>(null);
  if (row === null) return <p className="quiet-3 security-pick">{t("security.act.pick")}</p>;
  const repo = row.repository.full_name;
  const start = async (ask: () => Promise<Queued>, queued: "security.said.check" | "security.said.scan") => {
    setAsking(false);
    setBusy(true);
    try {
      const answer = await ask();
      setSaid({ tone: "saved", text: t(answer.created ? queued : `${queued}.waiting`, { repo }) });
      await client.invalidateQueries({ queryKey: ["security", installationId] });
    } catch (error) {
      setSaid({ tone: "refused", text: securityRefusal(error) });
    }
    setBusy(false);
  };
  return (
    <div className="security-acts">
      {said !== null && (
        <p className="settings-said" role="status" data-tone={said.tone}>{said.tone === "saved" && <CheckIcon />}{said.text}</p>
      )}
      {asking ? (
        <div className="security-ask" role="group" aria-label={t("security.act.scan")}>
          <span>{t("security.act.scan.ask", { repo })}</span>
          <button type="button" className="button primary" disabled={busy}
                  onClick={() => void start(() => askCodeScan(api, installationId, row.repository.repository_id), "security.said.scan")}>
            {t("security.act.scan.yes")}
          </button>
          <button type="button" className="button" onClick={() => setAsking(false)}>{t("security.act.no")}</button>
        </div>
      ) : (
        <>
          <button type="button" className="button" disabled={busy}
                  onClick={() => void start(() => askRuleCheck(api, installationId, row.repository.repository_id), "security.said.check")}>
            {t("security.act.check")}
          </button>
          {row.code !== null && (
            <button type="button" className="button primary" disabled={busy} onClick={() => setAsking(true)}>
              <ShieldIcon />{t("security.act.scan")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
