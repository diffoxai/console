import { Link } from "react-router";
import type { Dashboard, DiaryRepositories, DiaryShare, RepositoryDiary, Security } from "../api/types";
import { t } from "../i18n";
import { dayOf, percent } from "../i18n/numbers";
import { repoAddress } from "../repo/address";
import { foundOf, percentOf, pooled, securityOf } from "./figures";

/** A figure and the line under it that says what it is over. */
function Two({ big, small }: { big: string; small?: string }) {
  return <><span className="repo-big">{big}</span>{small !== undefined && small !== "" && <span className="quiet-3 repo-small">{small}</span>}</>;
}

/** A whole percent as the page's language writes one, or a dash where there is nothing to take a share of. */
const rateSaid = (rate: number | null) => (rate === null ? "—" : percent(rate));

function Share({ share, unit }: { share: DiaryShare; unit?: string }) {
  const rate = percentOf(share);
  return rate === null ? <Two big="—" /> : <Two big={percent(rate)} small={`${share.part} / ${share.whole}${unit ?? ""}`} />;
}

/** How a repository's changes stand against the period before, as the line under its count: `+12`, `−3`, `aynı`, and
 *  nothing where the diary does not hold that period of it. */
function delta(row: RepositoryDiary["records"]): string {
  if (row.previous === null) return t("repos.row.delta.none");
  if (row.previous === row.current) return t("repos.row.delta.same");
  return `${row.current > row.previous ? "+" : "−"}${Math.abs(row.current - row.previous)}`;
}

/** What is said under a repository's name: who worked in it, and the newest release of the period. */
function under(row: RepositoryDiary): string {
  const newest = row.releases.newest;
  const release = newest === null ? t("repos.row.noRelease")
    : t(newest.tag === null ? "repos.row.release.plain" : "repos.row.release", { tag: newest.tag ?? "", date: dayOf(newest.at.slice(0, 10)) });
  return row.accounts === 0 ? release : `${t("repos.stat.people", { n: row.accounts })}, ${release}`;
}

type Checked = Security["repositories"][number];

function SecurityCell({ checked }: { checked: Checked | undefined }) {
  if (checked === undefined) return <Two big="—" />;
  const seen = securityOf(checked);
  if (seen.state === "open") {
    return <Two big={t("repos.security.open", { n: seen.open })} small={seen.critical ? t("repos.security.critical") : t("repos.security.none")} />;
  }
  if (seen.state === "clean") return <Two big={t("repos.security.clean")} small={t("repos.security.clean.note")} />;
  if (seen.state === "partial") return <Two big={t("repos.security.clean")} small={t("repos.security.partial", { made: seen.made, all: seen.all })} />;
  return <Two big={t("repos.security.never")} small={t("repos.security.never.note")} />;
}

/**
 * Every listed repository in a row: what merged, how much of it was a fix, how much of its code came with a test, how
 * many of diffox's findings were fixed before the merge, and what its security checks hold open. THE LAST TWO COLUMNS
 * ARE OTHER SCREENS' ANSWERS, joined by the repository's id: the dashboard names the repositories with the most findings
 * and the security screen the ones it checks, so a repository neither names is a dash, never a zero. `board` and
 * `security` are `undefined` while they are read or where they could not be.
 */
export function ReposTable({ whole, board, security, installationId }: {
  whole: DiaryRepositories; board: Dashboard | undefined; security: Security | undefined; installationId: number;
}) {
  const rows = whole.repositories;
  const total = whole.total;
  if (rows === null || total === null || whole.window === null || rows.length === 0) return null;
  const days = whole.window.days;
  const found = board?.by_repository ?? [];
  const checked = new Map<number, Checked>((security?.repositories ?? []).map((one) => [one.repository.repository_id, one]));
  const fixed = board?.fixed_before_merge ?? null;
  const open = security?.tabs?.all ?? null;
  const unread = rows.filter((row) => !row.history.read).length;
  return (
    <section className="card" aria-labelledby="repos-h">
      <div className="card-head">
        <h2 id="repos-h">{t("repos.table.title")}</h2>
        <span className="quiet-3">{t("repos.table.sub", { days })}</span>
      </div>
      <div className="wide-box">
        <table className="repo-table">
          <thead>
            <tr>
              <th scope="col">{t("repos.col.repository")}</th>
              <th scope="col">{t("repos.col.changes")}</th>
              <th scope="col">{t("repos.col.fix")}</th>
              <th scope="col">{t("repos.col.test")}</th>
              <th scope="col">{t("repos.col.findings")}</th>
              <th scope="col">{t("repos.col.security")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const mine = foundOf(found, row.repository);
              return (
                <tr key={row.repository.repository_id}>
                  <th scope="row">
                    <Link className="repo-name" to={repoAddress(installationId, row.repository.full_name, days)}>
                      <span className="mono">{row.repository.full_name}</span>
                    </Link>
                    <span className="quiet-3 repo-small">{under(row)}</span>
                  </th>
                  <td><Two big={String(row.records.current)} small={delta(row.records)} /></td>
                  <td><Share share={row.fix_share} /></td>
                  <td><Share share={row.test_share} /></td>
                  <td>{mine === undefined || mine.fixed_before_merge === null ? <Two big="—" />
                    : <Share share={{ part: mine.fixed_before_merge.numerator, whole: mine.fixed_before_merge.denominator }} unit={t("repos.findings.unit")} />}</td>
                  <td><SecurityCell checked={checked.get(row.repository.repository_id)} /></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{t("repos.row.all")}</th>
              <td>{total.records.current}</td>
              <td>{rateSaid(percentOf(pooled(rows.map((row) => row.fix_share))))}</td>
              <td>{rateSaid(percentOf(pooled(rows.map((row) => row.test_share))))}</td>
              <td>{fixed === null || fixed.denominator === 0 ? "—" : percent(Math.round((fixed.numerator / fixed.denominator) * 100))}</td>
              <td>{open === null ? "—" : t("repos.security.open", { n: open })}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {unread > 0 && <p className="quiet-3 repo-quiet">{t("repos.unread", { n: unread })}</p>}
      {(whole.quiet ?? 0) > 0 && <p className="quiet-3 repo-quiet">{t("repos.quiet", { n: whole.quiet ?? 0, days })}</p>}
      <p className="quiet-3 repo-quiet">{t("repos.table.note")}</p>
    </section>
  );
}
