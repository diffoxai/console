import { Link } from "react-router";
import type { Carried, DiaryShipped, NoteChange } from "../api/types";
import { RightIcon } from "../app/icons";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { bareRefOf } from "./RepoNotes";

/** How many releases the card draws: the newest ones. It says how many more the period holds. */
export const RELEASES_SHOWN = 4;

/** One change in diffox's own sentence: what kind of work, the sentence, where it is and whose. */
function Sentence({ change }: { change: NoteChange }) {
  return (
    <li className="shipped-line">
      <span className="quiet-3 shipped-kind">{change.kind === null ? "" : t(`repolog.kind.${change.kind}`)}</span>
      <span className="grow">
        <span className="shipped-says">{change.headline}</span>
        <span className="quiet-3 shipped-by"><span className="mono">{bareRefOf(change)}</span>{change.author !== null && `, ${change.author}`}</span>
      </span>
    </li>
  );
}

/** What a release carried, in a row: on the left what it is and how much it carried (a bar as long as its changes
 *  against the busiest row's, the fixes dark), on the right the newest changes people made in it, in diffox's sentences. */
function Row({ head, carried, most, counted, more }: { head: React.ReactNode; carried: Carried; most: number; counted: string; more: string }) {
  const rest = carried.changes - carried.newest.length;
  return (
    <li className="shipped-row">
      <div className="shipped-head">
        {head}
        {carried.records > 0 && (
          <span className="shipped-bar" aria-hidden="true" style={{ width: `${(carried.records / most) * 100}%` }}>
            {carried.fixes > 0 && <i className="kind-fix" style={{ flexGrow: carried.fixes }} />}
            {carried.records - carried.fixes > 0 && <i className="kind-rest" style={{ flexGrow: carried.records - carried.fixes }} />}
          </span>
        )}
        <span className="quiet-3 shipped-count">{counted}</span>
      </div>
      <div className="shipped-body">
        {carried.newest.length > 0 && <ul className="shipped-lines">{carried.newest.map((change) => <Sentence key={change.sha} change={change} />)}</ul>}
        {rest > 0 && <Link className="quiet-3 more shipped-more" to={more}>{t("shipped.more", { n: rest })}<RightIcon /></Link>}
      </div>
    </li>
  );
}

/**
 * What shipped: the repository's releases of the period, newest first, each with the changes it carried out in
 * diffox's own sentences; and above them the changes no release has carried yet. WHICH RELEASE CARRIED A CHANGE IS THE
 * SERVER'S ANSWER, and so is every count. A release whose count is not whole (the server says which) is said to count
 * "of this period": it may have carried older changes too, and the card does not call that count the release's size.
 * The card draws the newest releases and says how many more the period holds; where the period holds none it is not drawn.
 */
export function Shipped({ answer, installationId, repository, days }: { answer: DiaryShipped; installationId: number; repository: string; days: number }) {
  const releases = answer.releases;
  const waiting = answer.waiting;
  // NOTHING SHIPPED IN THE PERIOD: the card is not drawn. A repository that cuts no release would otherwise read as one
  // whose every change is still waiting for one.
  if (releases === null || waiting === null || releases.total === 0) return null;
  const shown = releases.items.slice(0, RELEASES_SHOWN);
  const most = Math.max(1, waiting.records, ...shown.map((one) => one.records));
  const log = `/a/${installationId}/log?days=${days}&repo=${encodeURIComponent(repository)}`;
  const counted = (carried: Carried, whole: boolean) => t(whole ? "shipped.count" : "shipped.count.period", { n: carried.records, fixes: carried.fixes });
  return (
    <section className="card" aria-labelledby="shipped-h">
      <div className="card-head">
        <h2 id="shipped-h">{t("shipped.title")}</h2>
        <span className="quiet-3">{t("shipped.sub")}</span>
      </div>
      <ul className="rows shipped">
        {waiting.records > 0 && (
          <Row head={<span className="shipped-tag"><span className="tag">{t("shipped.waiting")}</span></span>} carried={waiting} most={most}
               counted={counted(waiting, true)} more={log} />
        )}
        {shown.map((one) => (
          <Row key={one.sha} carried={one} most={most} counted={counted(one, one.whole)} more={log}
               head={<span className="shipped-tag"><span className="tag mono">{one.tag ?? one.sha.slice(0, 7)}</span><span className="quiet-3">{dayOf(one.day)}</span></span>} />
        ))}
      </ul>
      {shown.some((one) => !one.whole) && <p className="quiet-3 shipped-note">{t("shipped.period.note")}</p>}
      {releases.total > shown.length && (
        <p className="shipped-all"><Link className="more" to={log}>{t("shipped.releases.more", { n: releases.total - shown.length })}<RightIcon /></Link></p>
      )}
    </section>
  );
}
