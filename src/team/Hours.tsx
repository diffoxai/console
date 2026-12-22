import type { DiaryHours } from "../api/types";
import { t } from "../i18n";
import { ofThem } from "../i18n/numbers";
import { stepsOf, strengthOf } from "../repos/figures";
import { LATE_FROM, offHours } from "./team";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/**
 * When the changes merge: a square an hour of a weekday, stronger the more merged in it, in the account's own working
 * zone (the server's grid). Of everybody together: nobody's own hours are drawn here. The sentence over the grid says
 * how many merged in the evening and at the weekend.
 */
export function Hours({ answer }: { answer: DiaryHours }) {
  const hours = answer.hours;
  if (hours === null || hours.over === 0) return null;
  const steps = stepsOf(Math.max(0, ...hours.grid.flat()));
  const off = offHours(hours.grid);
  return (
    <section className="card" aria-labelledby="hours-h">
      <div className="card-head">
        <h2 id="hours-h">{t("team.hours.title")}</h2>
        <span className="quiet-3">{t("team.hours.zone")}</span>
      </div>
      <p className="quiet-3 hours-said">{t("team.hours.sub", { over: hours.over, late: ofThem(off.late), from: LATE_FROM, weekend: ofThem(off.weekend) })}</p>
      <div className="wide-box">
        <table className="hours-grid" aria-label={t("team.hours.title")}>
          <thead>
            <tr><th />{Array.from({ length: 24 }, (_hour, at) => <th key={at} scope="col">{at % 6 === 0 ? String(at).padStart(2, "0") : ""}</th>)}</tr>
          </thead>
          <tbody>
            {DAYS.map((day, row) => (
              <tr key={day}>
                <th scope="row">{t(`team.day.${day}`)}</th>
                {(hours.grid[row] ?? []).map((n, hour) => (
                  <td key={hour}><i className={`hour h${strengthOf(n, steps)}`} title={t("team.hours.cell", { day: t(`team.day.${day}`), hour: String(hour).padStart(2, "0"), n })} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
