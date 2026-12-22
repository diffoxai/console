import type { KeyboardEvent } from "react";
import type { AskBox } from "../api/types";
import { t } from "../i18n";

/**
 * The box a question is written in: the question, which repository it is asked of, and the button that sends it.
 * ENTER SENDS AND SHIFT+ENTER BREAKS THE LINE. NOTHING IS SENT FOR AN EMPTY BOX, and nothing while one is being sent.
 * The words are the caller's to keep (`text`, `write`), so a suggestion can put a question in the box without sending it.
 */
export function Composer({ id, text, write, repositories, repositoryId, choose, placeholder, sending, send }: {
  id: string; text: string; write: (text: string) => void; repositories: AskBox["repositories"]; repositoryId: number;
  /** Chooses the repository, where there is more than one to choose from. Left out where the question's repository is
   *  settled (a follow-up's, which is given that one alone). */
  choose?: (repositoryId: number) => void; placeholder: string; sending: boolean; send: () => void;
}) {
  const ready = text.trim() !== "" && !sending;
  const key = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    if (ready) send();
  };
  const name = repositories.find((one) => one.repository_id === repositoryId)?.full_name ?? "";
  return (
    <form className="composer" onSubmit={(event) => { event.preventDefault(); if (ready) send(); }}>
      <label className="sr" htmlFor={id}>{t("ask.box.label")}</label>
      <textarea id={id} rows={choose === undefined ? 1 : 3} placeholder={placeholder} value={text}
                onChange={(event) => write(event.target.value)} onKeyDown={key} />
      <div className="composer-foot">
        {repositories.length > 1 ? (
          <select className="composer-repo mono" aria-label={t("ask.box.repo")} value={repositoryId}
                  onChange={(event) => choose?.(Number(event.target.value))}>
            {repositories.map((one) => <option key={one.repository_id} value={one.repository_id}>{one.full_name}</option>)}
          </select>
        ) : <span className="composer-repo mono"><span className="sr">{t("ask.box.repo")}: </span>{name}</span>}
        <span className="composer-send">
          <span className="quiet-3" aria-hidden="true">{t("ask.box.keys")}</span>
          <button type="submit" className="send" aria-label={t("ask.box.send")} disabled={!ready}>
            <svg className="icon" aria-hidden="true" width={18} height={18} viewBox="0 0 24 24"><path d="M12 19.5V5M6 11L12 5L18 11" /></svg>
          </button>
        </span>
      </div>
    </form>
  );
}
