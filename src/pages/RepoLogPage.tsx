import { Link, useNavigate, useSearchParams } from "react-router";
import { useTimeline } from "../api/queries";
import type { AttentionRule, ChangeKind } from "../api/types";
import { useAccount } from "../app/Frame";
import { addressed, pageOf, Pager, RepositoryPicker, SearchBox } from "../app/listing";
import { Failed } from "../app/Load";
import { Period, periodOf } from "../app/Period";
import { useServices } from "../app/services";
import { ExportButton } from "../exports/Export";
import { NOTE_SECTIONS, notesOf, releaseNotes, toClipboard } from "../exports/exports";
import { ScreenShape, ShapeRows } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";
import { ChangeRows } from "../repolog/ChangeRows";
import { dayBefore, rulesBySha } from "../repolog/days";
import { LogStage } from "../repolog/LogStage";

/** The kinds of work the list offers a tab for, in the order it draws them, and how many changes a page holds. */
export const KINDS: readonly ChangeKind[] = ["feat", "fix", "docs", "auto", "other"];
export const PAGE_SIZE = 25;
/** The attention rules the list can be narrowed to: the ones a change can trip. */
export const RULES: readonly AttentionRule[] = ["agent", "schema", "money", "deploy", "deps", "critical"];

/** The rule the address asks for, or none for anything else it says. */
export function ruleOf(asked: string | null): "" | AttentionRule {
  return RULES.find((one) => one === asked) ?? "";
}

/** The kind the address asks for, or every kind for anything else it says. */
export function kindOf(asked: string | null): "" | ChangeKind {
  return KINDS.find((one) => one === asked) ?? "";
}

/**
 * The account's repository log: every merged change of the period, whoever wrote it. The stage draws a square a change
 * by day and marks the ones that want a look; the list under it is the same changes day by day, under a tab a kind of
 * work and a search. THE STAGE IS ALWAYS THE WHOLE PERIOD of the repository asked: a tab, a rule or a search narrows the
 * list alone, and the tabs' counts are the whole period's. A RULE (`?rule=`) is where a note of the home page leads: the
 * list is then the server's own list of the changes that tripped it, and the rule stands above the list as a chip that
 * takes it off. What is asked for is in the address (`?days=&repo=&kind=&rule=&q=&page=`).
 */
export function RepoLogPage() {
  const account = useAccount();
  const { api, copy } = useServices();
  const navigate = useNavigate();
  const [asked] = useSearchParams();
  const days = periodOf(asked.get("days"));
  const repository = asked.get("repo") ?? "";
  const kind = kindOf(asked.get("kind"));
  const rule = ruleOf(asked.get("rule"));
  const q = asked.get("q") ?? "";
  const page = pageOf(asked.get("page"));
  const narrowedList = kind !== "" || rule !== "" || q !== "" || page !== 1;
  const whole = useTimeline(account.installation_id, { days, repository, kind: "", rule: "", q: "", page: 1, pageSize: PAGE_SIZE });
  const narrowed = useTimeline(account.installation_id, { days, repository, kind, rule, q, page, pageSize: PAGE_SIZE });
  const list = narrowedList ? narrowed : whole;
  const dots = whole.data?.dots ?? null;
  const window = whole.data?.window ?? null;
  const counts = dots === null ? null : Object.fromEntries(KINDS.map((one) => [one, dots.filter((dot) => dot.kind === one).length]));
  const shown = list.data?.list ?? null;
  const go = (changes: Record<string, string>) => void navigate({ search: addressed(asked, changes) });
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("repolog.title")}</h1>
          <p className="page-sub">
            {window !== null && `${dayOf(dayBefore(window.to, window.days))} – ${dayOf(window.to)}, `}{account.login}
            {whole.data !== undefined && whole.data.state === "ok" && `, ${t("reviews.repos", { n: whole.data.repositories_offered.length })}`}
          </p>
        </div>
        <div className="page-tools">
          <RepositoryPicker offered={whole.data?.repositories_offered ?? null} chosen={repository} choose={(repo) => go({ repo })} />
          <Period days={days} to={(one) => addressed(asked, { days: String(one) })} />
          <ExportButton label={t("export.notes")} working={t("export.notes.working")} make={async () => {
            // THE LIST'S OWN MATCHES, under the filters it is under, as the server groups them for notes
            const notes = await notesOf(api, account.installation_id, { days, repository, kind, rule, q });
            const n = NOTE_SECTIONS.reduce((sum, section) => sum + notes[section].length, 0);
            if (n === 0) return t("export.notes.none");
            await toClipboard(releaseNotes(notes, repository === ""), copy);
            return t("export.notes.done", { n });
          }} />
        </div>
      </header>
      {whole.isPending ? <ScreenShape of="stage" />
        : whole.isError ? <Failed error={whole.error} retry={() => void whole.refetch()} />
          : <LogStage whole={whole.data} />}
      {whole.data !== undefined && whole.data.state === "ok" && (
        <section className="card below" aria-label={t("repolog.list")}>
          <div className="list-tools">
            <nav className="tabs" aria-label={t("repolog.tabs")}>
              {(["", ...KINDS] as const).map((one) => (
                <Link key={one} className="tab" to={{ search: addressed(asked, { kind: one }) }} aria-current={one === kind ? "true" : undefined}>
                  {one === "" ? t("repolog.tab.all") : t(`repolog.kind.${one}`)}
                  {counts !== null && dots !== null && <span>{one === "" ? dots.length : counts[one]}</span>}
                </Link>
              ))}
            </nav>
            <SearchBox label={t("repolog.search")} q={q} search={(said) => go({ q: said })} />
          </div>
          {rule !== "" && (
            <p className="list-chips">
              <Link className="chip-off" to={{ search: addressed(asked, { rule: "" }) }}
                    aria-label={t("repolog.rule.chip", { rule: t(`repolog.rule.${rule}`) })}>
                {t(`repolog.rule.${rule}`)} <span aria-hidden="true">✕</span>
              </Link>
            </p>
          )}
          {list.isPending ? <ShapeRows n={7} />
            : list.isError ? <Failed error={list.error} retry={() => void list.refetch()} />
              : shown === null || shown.items.length === 0
                ? <p className="quiet-3 card-empty">{t(kind === "" && rule === "" && q === "" ? "repolog.empty" : "repolog.empty.filtered", { days })}</p>
                : (
                  <>
                    <ChangeRows items={shown.items} rules={rulesBySha(list.data?.dots ?? [])} offsetMinutes={list.data?.window?.utc_offset_minutes ?? 0} />
                    <Pager at={shown.page} pages={shown.pages} shown={shown.items.length} total={shown.total} size={PAGE_SIZE}
                           to={(one) => addressed(asked, { page: one === 1 ? "" : String(one) })} />
                  </>
                )}
        </section>
      )}
    </>
  );
}
