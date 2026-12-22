import { useState } from "react";
import { CheckIcon } from "../app/icons";
import { t } from "../i18n";
import { NotCopied, Unread } from "./exports";

/**
 * A button that makes something to take away, and the line that says what came of it. The work is the caller's: it
 * answers the words to say once it is done. WHILE IT WORKS THE BUTTON IS SHUT, so one press is one export. A list
 * that could not be read whole says so, and nothing is handed over.
 */
export function ExportButton({ label, working, make }: {
  label: string; working: string;
  /** Makes the thing and answers the words to say. `partial` is for something handed over that is known to lack a part:
   *  it is said as loudly as a refusal, because a file that looks whole is taken for the period. */
  make: () => Promise<string | { partial: string }>;
}) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: "saved" | "refused"; text: string } | null>(null);
  const press = async () => {
    setBusy(true);
    setSaid(null);
    try {
      const made = await make();
      setSaid(typeof made === "string" ? { tone: "saved", text: made } : { tone: "refused", text: made.partial });
    } catch (error) {
      // WHY NOTHING WAS HANDED OVER, SAID AS WHAT IT WAS: a list GitHub did not give, a clipboard the browser kept shut,
      // or a read that failed
      const why = error instanceof Unread ? "export.unreadable" : error instanceof NotCopied ? "export.notCopied" : "export.failed";
      setSaid({ tone: "refused", text: t(why) });
    }
    setBusy(false);
  };
  return (
    <>
      {said !== null && (
        <span className="settings-said export-said" role="status" data-tone={said.tone}>{said.tone === "saved" && <CheckIcon />}{said.text}</span>
      )}
      <button type="button" className="button export" disabled={busy} onClick={() => void press()}>{busy ? working : label}</button>
    </>
  );
}
