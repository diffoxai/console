import type { DiaryAreas, DiaryFiles, DiaryPeople } from "../api/types";
import { t } from "../i18n";

/** How many rows each card draws: the busiest ones, as the server ranked them. */
export const PLACES_SHOWN = 6;

/** Where the period's changes landed, an area a row: a bar as long as its changes against the busiest area's. */
export function AreasCard({ answer }: { answer: DiaryAreas }) {
  const areas = (answer.areas?.areas ?? []).slice(0, PLACES_SHOWN);
  if (answer.areas === null || areas.length === 0) return null;
  const most = Math.max(...areas.map((one) => one.changes));
  return (
    <section className="card" aria-labelledby="areas-h">
      <div className="card-head"><h2 id="areas-h">{t("repo.areas.title")}</h2><span className="quiet-3">{t("repo.over", { n: answer.areas.over })}</span></div>
      <ul className="rows places">
        {areas.map((one) => (
          <li key={one.area}>
            <span className="place-head"><span className="mono place-name" title={one.area}>{one.area}</span><span className="quiet-3">{t("repo.changes", { n: one.changes })}</span></span>
            <span className="place-bar" aria-hidden="true" style={{ width: `${(one.changes / most) * 100}%` }}><i className="kind-rest" style={{ flexGrow: 1 }} /></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The files that changed most and how much of that was a fix: a file that keeps changing and keeps being fixed is the
 *  likeliest address of the next bug. The dark part of a bar is the fixes. */
export function FilesCard({ answer }: { answer: DiaryFiles }) {
  const files = (answer.files?.items ?? []).slice(0, PLACES_SHOWN);
  if (answer.files === null || files.length === 0) return null;
  const most = Math.max(...files.map((one) => one.changes));
  return (
    <section className="card" aria-labelledby="files-h">
      <div className="card-head"><h2 id="files-h">{t("repo.files.title")}</h2><span className="quiet-3">{t("repo.over", { n: answer.files.over })}</span></div>
      <ul className="rows places">
        {files.map((one) => (
          <li key={one.path}>
            <span className="place-head"><span className="mono place-name" title={one.path}>{one.path}</span><span className="quiet-3">{t("repo.changes", { n: one.changes })}</span></span>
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

/** Who made the period's changes, by name, each with their part of the changes people made. NO RANKING IS DRAWN: the
 *  rows stand in the alphabet's order, and a thin line says a part, never a score. */
export function PeopleCard({ answer }: { answer: DiaryPeople }) {
  const people = answer.people;
  if (people === null || people.accounts.length === 0) return null;
  const named = [...people.accounts].sort((a, b) => (a.login ?? "￿").localeCompare(b.login ?? "￿", "en"));
  return (
    <section className="card" aria-labelledby="people-h">
      <div className="card-head"><h2 id="people-h">{t("repo.people.title")}</h2><span className="quiet-3">{t("repo.over", { n: people.over })}</span></div>
      <ul className="rows people">
        {named.map((one) => {
          const name = one.login ?? t("repo.people.nobody");
          return (
            <li key={one.login ?? ""}>
              <span className="person"><span className="tile" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span><span className="person-name" title={name}>{name}</span></span>
              <span className="share-line" aria-hidden="true"><i style={{ width: `${people.over === 0 ? 0 : (one.changes / people.over) * 100}%` }} /></span>
              <span className="quiet-3 person-count">{one.changes}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
