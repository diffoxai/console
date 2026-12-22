import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSecurityProblem } from "../api/queries";
import { OutIcon } from "../app/icons";
import { Failed } from "../app/Load";
import { useServices } from "../app/services";
import { githubAddress } from "../home/FindingBlock";
import { ShapeRows } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { kindOf, placeOf, remedyOf, severityOf, titleOf } from "./words";
import { closeIssue, securityRefusal } from "./writes";

/**
 * One open problem whole: how grave, what kind and where; its title; what to do about it; the line it is on, as the
 * server masked it (A SECRET'S VALUE IS IN NO ANSWER, so none is drawn), or a code finding's lines with its own
 * marked; and the way to the file on GitHub at the commit that was read. A code finding says the three things the
 * model wrote about it, in the language it wrote them in. A CODE FINDING CAN BE CLOSED HERE, after one more yes: it
 * stays closed while its code stays the same, so a press by mistake would hide a real problem. Once closed the screen is
 * read again and `closed` is told, so the pane moves to what is still open.
 */
export function ProblemPane({ installationId, problemId, closed }: { installationId: number; problemId: string; closed: () => void }) {
  const { api } = useServices();
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const read = useSecurityProblem(installationId, problemId);
  if (problemId === "") return <p className="quiet-3 card-empty">{t("security.pick")}</p>;
  if (read.isPending) return <ShapeRows n={4} />;
  if (read.isError) return <Failed error={read.error} retry={() => void read.refetch()} />;
  const problem = read.data;
  const place = placeOf(problem.place);
  const address = githubAddress(problem.blob_url);
  const remedy = problem.rule === undefined ? "" : remedyOf(problem.rule.remedy);
  const model = problem.code?.model;
  const fingerprint = problem.code?.fingerprint;
  const close = async () => {
    if (fingerprint === undefined) return;
    setAsking(false);
    setRefused(null);
    try {
      await closeIssue(api, installationId, problem.repository.repository_id, fingerprint);
      await client.invalidateQueries({ queryKey: ["security", installationId] });
      closed();
    } catch (error) {
      setRefused(securityRefusal(error));
    }
  };
  return (
    <div className="finding">
      <div className="finding-label">
        {severityOf(problem.severity)}, {kindOf(problem.kind)}, <span className="mono">{problem.repository.full_name}</span>
        {problem.code?.cwe !== null && problem.code?.cwe !== undefined && <>, {problem.code.cwe}</>}
      </div>
      <h3>{titleOf(problem.title)}</h3>
      {remedy !== "" && <p className="problem-says">{remedy}</p>}
      {problem.rule?.development === true && <p className="quiet-3">{t("security.development")}</p>}
      <div className="finding-place mono">{place}</div>
      {problem.rule !== undefined && problem.rule.masked_line !== null && (
        <ol className="code mono" start={problem.place.line ?? 1} aria-label={t("security.lines", { place })}>
          <li className="flagged" value={problem.place.line ?? 1}>
            <span className="code-n" aria-hidden="true">{problem.place.line ?? ""}</span><code>{problem.rule.masked_line}</code>
          </li>
        </ol>
      )}
      {problem.code !== undefined && problem.code.excerpt.length > 0 && (
        <ol className="code mono" aria-label={t("security.lines", { place })}>
          {problem.code.excerpt.map((one, at) => (
            <li key={at} value={one.line ?? undefined} className={one.hit ? "flagged" : undefined}>
              <span className="code-n" aria-hidden="true">{one.line ?? ""}</span><code>{one.text}</code>
            </li>
          ))}
        </ol>
      )}
      {model !== undefined && (
        <dl className="problem-model">
          {model.attack_path !== null && <div><dt>{t("security.attack")}</dt><dd>{model.attack_path}</dd></div>}
          {model.impact !== null && <div><dt>{t("security.impact")}</dt><dd>{model.impact}</dd></div>}
          {model.fix !== null && <div><dt>{t("security.fix")}</dt><dd>{model.fix}</dd></div>}
        </dl>
      )}
      {fingerprint !== undefined && (
        <div className="problem-close">
          {refused !== null && <p className="notice" role="alert">{refused}</p>}
          {asking ? (
            <div className="security-ask" role="group" aria-label={t("security.close")}>
              <span>{t("security.close.ask")}</span>
              <button type="button" className="button" onClick={() => void close()}>{t("security.close.yes")}</button>
              <button type="button" className="button" onClick={() => setAsking(false)}>{t("security.act.no")}</button>
            </div>
          ) : <button type="button" className="link-button" onClick={() => setAsking(true)}>{t("security.close")}</button>}
        </div>
      )}
      <div className="finding-foot">
        {problem.code?.first_seen_at !== null && problem.code?.first_seen_at !== undefined
          ? <span className="quiet-3">{t("security.firstSeen", { date: dayOf(problem.code.first_seen_at.slice(0, 10)) })}</span> : <span />}
        {address !== null && (
          <a className="button" href={address} target="_blank" rel="noreferrer">
            {t("security.open")}{" "}<span className="sr">{t("menu.newTab")}</span><OutIcon />
          </a>
        )}
      </div>
    </div>
  );
}
