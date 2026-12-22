import { NavLink } from "react-router";
import { PlusIcon } from "../app/icons";
import { t } from "../i18n";
import { RAIL_TALKS, useConversations } from "./asks";

/**
 * The questions in the side menu, on every screen: the way to a new one, the conversations asked in last, and the way to
 * all of them. DRAWN ONLY WHERE THERE IS SOMETHING TO OPEN: an account where the person can ask nothing and has asked
 * nothing gets no row, as the menu names only what exists; and while the list is not read, nothing is drawn of it.
 */
export function RailTalks({ installationId, close }: { installationId: number; close: () => void }) {
  const talks = useConversations(installationId);
  if (talks.data === undefined) return null;
  const items = talks.data.items ?? [];
  if (talks.data.ask === null && items.length === 0) return null;
  return (
    <nav className="nav talks" aria-label={t("nav.talks")}>
      {talks.data.ask !== null && (
        <NavLink className="row" to={`/a/${installationId}/ask`} end onClick={close}><PlusIcon />{t("nav.ask")}</NavLink>
      )}
      {items.length > 0 && <div className="talks-h">{t("nav.talks.recent")}</div>}
      {items.slice(0, RAIL_TALKS).map((talk) => (
        <NavLink key={talk.conversation_id} className="row talk-link" to={`/a/${installationId}/ask/${talk.conversation_id}`} onClick={close}>
          {talk.first_question ?? t("talks.forgotten")}
        </NavLink>
      ))}
      {items.length > 0 && (
        <NavLink className="row talk-link quiet" to={`/a/${installationId}/conversations`} onClick={close}>{t("nav.talks.all")}</NavLink>
      )}
    </nav>
  );
}
