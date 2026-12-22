import { Link, useParams, useSearchParams } from "react-router";
import { ApiProblem } from "../api/problem";
import { usePerson } from "../api/queries";
import { useAccount } from "../app/Frame";
import { OutIcon } from "../app/icons";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { PersonCost } from "../costs/PersonCost";
import { ScreenShape } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { LaneChart } from "../repo/LaneChart";
import { changesPerLaneSquare } from "../repo/lanes";
import { moved } from "../repos/ReposStage";
import { PersonAreas, PersonSaid } from "../team/PersonCards";
import { personLanes, teamAddress } from "../team/team";

/**
 * One person's own page: what they merged in the period and where, read as load and focus, and what their work cost on
 * the account's key (`PersonCost`, its own answer under the same rule). THE SERVER DECIDES WHO GETS IT: whoever manages
 * the account, whoever its owner named, and the person themself. Anybody else is answered as a page that does not exist
 * is, and this page says exactly that and asks for nothing more. Nothing here is about a finding: what diffox wrote stays
 * with the change it was written on.
 */
export function PersonPage() {
  const account = useAccount();
  const { login = "" } = useParams();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const whole = usePerson(account.installation_id, login, days);
  const person = whole.data?.person ?? null;
  const window = whole.data?.window ?? null;
  const span = whole.data?.days ?? [];
  const lanes = person === null ? [] : personLanes(person, span);
  const each = changesPerLaneSquare(lanes);
  // NOT THEIRS TO OPEN, OR NOBODY'S: the server answers the two alike, and so does the page
  const none = whole.error instanceof ApiProblem && whole.error.status === 404;
  const back = <Link className="back quiet-3" to={teamAddress(account.installation_id, days)}>{t("person.back")}</Link>;
  const name = person?.login ?? login;
  return (
    <>
      {back}
      <header className="page-head">
        <div>
          <h1 className="mono-title">{name}</h1>
          <p className="page-sub">
            {window !== null && `${dayOf(window.from)} – ${dayOf(window.to)}`}
            {person !== null && person.repositories.length > 0 && <>{", "}<span className="mono">{person.repositories.map((one) => one.repository.full_name).join(", ")}</span></>}
          </p>
        </div>
        <div className="head-acts">
          <Period days={days} to={(one) => `?days=${one}`} />
          {person !== null && (
            <a className="button" href={`https://github.com/${encodeURIComponent(person.login)}`} target="_blank" rel="noreferrer">
              {t("repo.github")}{" "}<span className="sr">{t("menu.newTab")}</span><OutIcon />
            </a>
          )}
        </div>
      </header>
      {whole.isPending ? <ScreenShape of="stage-two" />
        : none ? <p className="notice" role="status">{t("person.none")}</p>
          : whole.isError ? <Failed error={whole.error} retry={() => void whole.refetch()} />
            : person === null ? <section className="stage unread" aria-label={t("person.stage.label")}><p role="status">{t(`team.state.${whole.data.state === "ok" ? "unreadable" : whole.data.state}`)}</p></section>
              : (
                <>
                  <section className="stage" aria-label={t("person.stage.label")}>
                    <div className="stage-lead">
                      <div className="stage-label">{t("repos.stage.figure")}</div>
                      <div className="stage-figure">{person.changes.current}</div>
                      <div className="stage-lines">
                        <p>{moved(window?.days ?? days, person.changes.current, person.changes.previous)}</p>
                        <p>{each === 1 ? t("repolog.note") : t("repolog.note.each", { n: each })}</p>
                      </div>
                    </div>
                    <div className="stage-side">
                      <dl className="stage-stats">
                        <div><dt>{t("repo.lane.fix")}</dt><dd><strong>{person.kinds.fix}</strong></dd></div>
                        <div><dt>{t("repo.lane.feat")}</dt><dd><strong>{person.kinds.feat}</strong></dd></div>
                        <div><dt>{t("repo.lane.rest")}</dt><dd><strong>{person.kinds.rest}</strong></dd></div>
                      </dl>
                      {person.repositories.length === 0 ? <p className="stage-empty">{t("person.empty", { days: window?.days ?? days })}</p>
                        : <LaneChart lanes={lanes} each={each} label={t("person.chart.label", { n: person.changes.current, repos: person.repositories.length })} />}
                    </div>
                  </section>
                  <div className="two">
                    <div className="wide"><PersonSaid person={person} installationId={account.installation_id} days={days} offsetMinutes={window?.utc_offset_minutes ?? 0} /></div>
                    <div className="narrow"><PersonAreas person={person} /></div>
                  </div>
                  <div className="below"><PersonCost installationId={account.installation_id} login={person.login} days={days} oversees={account.oversees} /></div>
                  <p className="quiet-3 person-rule">{t("person.rule")} {t("person.rule.findings")}</p>
                </>
              )}
    </>
  );
}
