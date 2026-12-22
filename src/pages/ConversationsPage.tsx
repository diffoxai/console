import { Link } from "react-router";
import { askedAt, useConversations } from "../ask/asks";
import { useAccount } from "../app/Frame";
import { RightIcon } from "../app/icons";
import { Failed } from "../app/Load";
import { ScreenShape } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";

/**
 * Every conversation the person has in the account, the one asked in last first: its first question, the repository,
 * when it was last asked in, and what its last question came to. ONLY THE READER'S OWN: no role reads another person's.
 * THE SERVER ANSWERS THE NEWEST FIFTY, and says when there are more (`limited`): the page then says how many it lists and
 * that older ones are not here, and never passes a cut list off as all of them.
 */
export function ConversationsPage() {
  const account = useAccount();
  const talks = useConversations(account.installation_id);
  const me = talks.data?.items ?? null;
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("talks.title")}</h1>
          <p className="page-sub">{t("talks.sub", { login: account.login })}</p>
        </div>
        <Link className="button" to={`/a/${account.installation_id}/ask`}>{t("nav.ask")}</Link>
      </header>
      {talks.isPending ? <ScreenShape of="talks" />
        : talks.isError ? <Failed error={talks.error} retry={() => void talks.refetch()} />
        : me === null ? <p className="notice" role="status">{t(talks.data.state === "unreadable" ? "ask.none.unreadable" : "ask.none.no_repository")}</p>
        : (
          <section className="card" aria-label={t("talks.title")}>
            {me.length === 0 ? <p className="quiet card-empty">{t("talks.none")}</p> : (
              <ul className="rows">
                {me.map((talk) => (
                  <li key={talk.conversation_id}>
                    <Link className="talk-row" to={`/a/${account.installation_id}/ask/${talk.conversation_id}`}>
                      <span className="grow">
                        <span className="row-title">{talk.first_question ?? t("talks.forgotten")}</span>
                        <span className="row-sub">
                          <span className="mono">{talk.repository.full_name}</span>, {askedAt(talk.last_asked_at, dayOf)}, {t("talks.questions", { n: talk.questions })}
                          {talk.state !== "answered" && <>, {t(`talks.state.${talk.state}`)}</>}
                        </span>
                      </span>
                      <RightIcon />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {talks.data.limited === true && <p className="quiet-3 card-empty" role="status">{t("talks.cut", { n: me.length })}</p>}
          </section>
        )}
    </>
  );
}
