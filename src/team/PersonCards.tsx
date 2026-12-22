import { Link } from "react-router";
import type { DiaryPerson } from "../api/types";
import { RightIcon } from "../app/icons";
import { refOf } from "../home/Notes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { localDay } from "./team";

type Person = NonNullable<DiaryPerson["person"]>;

/** What the person did: their newest changes of the period in the sentence diffox writes for every change, each with
 *  its kind, where it is and its day. The log of the period holds the rest. */
export function PersonSaid({ person, installationId, days, offsetMinutes }: { person: Person; installationId: number; days: number; offsetMinutes: number }) {
  if (person.newest.length === 0) return null;
  const rest = person.changes.current - person.newest.length;
  return (
    <section className="card" aria-labelledby="said-h">
      <div className="card-head"><h2 id="said-h">{t("person.said.title")}</h2><span className="quiet-3">{t("person.said.sub")}</span></div>
      <ul className="rows shipped-lines person-said">
        {person.newest.map((change) => (
          <li key={change.sha} className="shipped-line">
            <span className="quiet-3 shipped-kind">{change.kind === null ? "" : t(`repolog.kind.${change.kind}`)}</span>
            <span className="grow">
              <span className="shipped-says">{change.headline}</span>
              <span className="quiet-3 shipped-by"><span className="mono">{refOf(change)}</span>{`, ${dayOf(localDay(change.at, offsetMinutes))}`}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="shipped-all">
        <Link className="more" to={`/a/${installationId}/log?days=${days}`}>{t(rest > 0 ? "person.said.more" : "person.said.log", { n: rest })}<RightIcon /></Link>
      </p>
    </section>
  );
}

/** Where the person works: the areas their changes touched most, a bar as long as the changes against the busiest
 *  area's, the part that was a fix dark. A change is counted in every area it touched. */
export function PersonAreas({ person }: { person: Person }) {
  if (person.areas.length === 0) return null;
  const most = Math.max(...person.areas.map((one) => one.changes));
  return (
    <section className="card" aria-labelledby="person-areas-h">
      <div className="card-head"><h2 id="person-areas-h">{t("person.areas.title")}</h2><span className="quiet-3">{t("person.areas.sub")}</span></div>
      <ul className="rows places">
        {person.areas.map((one) => (
          <li key={one.area}>
            <span className="place-head"><span className="mono place-name" title={one.area}>{one.area}</span><span className="quiet-3">{t("repo.changes", { n: one.changes })}</span></span>
            <span className="place-bar" aria-hidden="true" style={{ width: `${(one.changes / most) * 100}%` }}>
              {one.fixes > 0 && <i className="kind-fix" style={{ flexGrow: one.fixes }} />}
              {one.changes - one.fixes > 0 && <i className="kind-rest" style={{ flexGrow: one.changes - one.fixes }} />}
            </span>
            <span className="quiet-3">{one.fixes > 0 ? t("repo.files.fixes", { n: one.fixes }) : t("repo.files.noFix")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
