import type { Security, SecurityCell, SecurityKind, SecurityProblem } from "../api/types";
import { t } from "../i18n";
import { ofThem } from "../i18n/numbers";
import { cellOf, checksOf, KINDS, squaresOf } from "./cells";
import { severityOf } from "./words";

function Cell({ cell, repository, kind, known }: {
  cell: SecurityCell | null; repository: string; kind: SecurityKind; known: SecurityProblem[] | null;
}) {
  if (cell === null) return <span className="cell-quiet" aria-label={t("security.cell.off")}>–</span>;
  if (cell.state === "open") {
    return (
      <span className="cell-squares" role="img" aria-label={t("security.cell.open", { n: cell.open ?? 0, worst: severityOf(cell.worst ?? "unknown") })}>
        {squaresOf(cell, repository, kind, known).map((tone, at) => <i key={at} className={`mark bar ${tone === "critical" ? "critical" : "warn"}`} />)}
      </span>
    );
  }
  if (cell.state === "clean") return <i className="mark bar clean" role="img" aria-label={t("security.cell.clean")} />;
  if (cell.state === "never") return <i className="mark bar open" role="img" aria-label={t("security.cell.never")} />;
  if (cell.state === "nothing_to_read") return <span className="cell-quiet" aria-label={t("security.cell.nothing_to_read")}>–</span>;
  return <span className="cell-quiet">{t(cell.state === "running" ? "security.cell.running" : "security.cell.failed")}</span>;
}

/**
 * The security screen's stage: how many problems are open, and each repository's checks as a table with a square an
 * open problem. "NONE FOUND" AND "NOT LOOKED AT" ARE NEVER ONE CELL: clean is a hollow square, not looked at a dashed
 * one, nothing there to read a dash, and a look under way or one that failed says so in words. `known` is every open
 * problem of the page where the list in hand is whole, and `null` where it is not.
 */
export function SecurityStage({ security, known }: { security: Security; known: SecurityProblem[] | null }) {
  const rows = security.repositories;
  const open = security.tabs?.all ?? null;
  const critical = known === null ? null : known.filter((one) => one.severity === "critical").length;
  const keys = security.figures?.secret?.repositories_with_open?.length ?? 0;
  const checks = checksOf(rows);
  const shown = security.figures?.code === null ? KINDS.filter((kind) => kind !== "code") : KINDS;
  return (
    <section className="stage" aria-label={t("security.label")}>
      <div className="stage-lead">
        <div className="stage-label">{t("security.label")}</div>
        <div className="stage-figure">{open === null ? "—" : open}</div>
        <div className="stage-lines">
          {(critical !== null && critical > 0 || keys > 0) && (
            <p>{[critical !== null && critical > 0 ? t("security.critical", { n: ofThem(critical) }) : "",
                 keys > 0 ? t("security.keys", { n: keys }) : ""].filter((words) => words !== "").join(", ")}</p>
          )}
          <p>{t("security.checks", { all: checks.all, done: ofThem(checks.made) })}</p>
          <p>{t("security.note")}</p>
        </div>
      </div>
      <div className="stage-side">
        <div className="stage-key">
          {/* EVERY MARK THE MATRIX DRAWS IS NAMED, counted where the open problems in hand are all of them and named without
              a count where they are not: there a cell still draws its gravest as one orange square (`squaresOf`), and a
              square with no word beside it in the key is a colour nobody can read */}
          {critical !== null
            ? <span><i className="mark critical" />{t("security.key.critical", { n: critical })}</span>
            : open !== null && open > 0 && <span><i className="mark critical" />{t("security.key.critical.some")}</span>}
          {critical !== null && open !== null
            ? <span><i className="mark warn" />{t("security.key.other", { n: open - critical })}</span>
            : open !== null && open > 0 && <span><i className="mark warn" />{t("security.key.open.some")}</span>}
          <span><i className="mark clean" />{t("security.key.clean")}</span>
          <span><i className="mark open" />{t("security.key.never")}</span>
          <span>{t("security.key.nothing")}</span>
        </div>
        <div className="wide-box">
          <table className="matrix" aria-label={t("security.matrix")}>
            <thead>
              <tr>
                <th scope="col"><span className="sr">{t("security.col.repository")}</span></th>
                {shown.map((kind) => <th key={kind} scope="col">{t(`security.col.${kind}`)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.repository.repository_id}>
                  <th scope="row" className="mono">{row.repository.full_name}</th>
                  {shown.map((kind) => (
                    <td key={kind}><Cell cell={cellOf(row, kind)} repository={row.repository.full_name} kind={kind} known={known} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
