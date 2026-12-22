import { Unreachable } from "../api/problem";
import { t } from "../i18n";

/**
 * A read that failed, SAID AS A FAILURE and never drawn as an empty result, with the way to try again.
 * The two kinds are worded apart: no answer at all, and an answer that said no.
 */
export function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="notice" role="alert">
      <p>{t(error instanceof Unreachable ? "load.unreachable" : "load.failed")}</p>
      <button type="button" className="button" onClick={retry}>{t("load.retry")}</button>
    </div>
  );
}
