import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { ask, askRefusal, conversationsKey, suggestionSaid, useConversations } from "../ask/asks";
import { Composer } from "../ask/Composer";
import { useAccount } from "../app/Frame";
import { RightIcon } from "../app/icons";
import { Failed } from "../app/Load";
import { useServices } from "../app/services";
import { ScreenShape } from "../app/Shapes";
import { t } from "../i18n";

/** The id of the box's field, which a suggestion puts its question in. */
const BOX = "ask";

/**
 * A new question: the box, which repository it is asked of, and the places to start the server suggests for it.
 * A SUGGESTION PUTS ITS QUESTION IN THE BOX AND SENDS NOTHING: a question runs on the account's own key, and it is the
 * person who sends it. Once sent, the page gives way to the conversation, where the answer arrives. The earlier
 * conversations are not here on purpose: the side menu holds them on every screen.
 */
export function AskPage() {
  const [asked] = useSearchParams();
  const seeded = asked.get("q") ?? "";
  // DRAWN AGAIN FOR EACH SET OF WORDS IT IS HANDED (`?q=`, the search's first line): they are put in the box, and not sent
  return <AskBox key={seeded} seeded={seeded} />;
}

function AskBox({ seeded }: { seeded: string }) {
  const account = useAccount();
  const { api } = useServices();
  const client = useQueryClient();
  const navigate = useNavigate();
  const talks = useConversations(account.installation_id);
  const [text, setText] = useState(seeded);
  const [chosen, setChosen] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [said, setSaid] = useState<{ tone: "refused" | "scan"; text: string } | null>(null);
  if (talks.isPending) return <ScreenShape of="talks" />;
  if (talks.isError) return <Failed error={talks.error} retry={() => void talks.refetch()} />;
  const box = talks.data.ask;
  const first = box?.repositories[0];
  const head = (
    <header className="ask-head">
      <h1>{t("ask.title")}</h1>
      <p>{t("ask.lead")}</p>
    </header>
  );
  if (box === null || first === undefined) {
    const why = talks.data.state === "unreadable" ? "ask.none.unreadable"
      : talks.data.state === "no_repository" ? "ask.none.no_repository" : "ask.none.off";
    return <div className="ask">{head}<p className="notice" role="status">{t(why)}</p></div>;
  }
  const repository = box.repositories.find((one) => one.repository_id === chosen) ?? first;
  const send = async () => {
    setSending(true);
    setSaid(null);
    try {
      const asked = await ask(api, account.installation_id, { repositoryId: repository.repository_id, text: text.trim() });
      void client.invalidateQueries({ queryKey: conversationsKey(account.installation_id) });
      if (asked.kind === "question") {
        // THE BOX STAYS SHUT: the page is giving way to the conversation, and until it has, a second Enter would find the
        // same words in an open box and ask them again, on the account's key
        void navigate(`/a/${account.installation_id}/ask/${asked.conversation_id}`);
        return;
      }
      setText("");
      setSaid({ tone: "scan", text: t("ask.scan.started") });
    } catch (error) {
      setSaid({ tone: "refused", text: askRefusal(error) });
    }
    setSending(false);
  };
  const starts = box.suggestions.map(suggestionSaid).filter((one): one is string => one !== null);
  return (
    <div className="ask">
      {head}
      <Composer id={BOX} text={text} write={setText} repositories={box.repositories} repositoryId={repository.repository_id}
                choose={setChosen} placeholder={t("ask.box.placeholder")} sending={sending} send={() => void send()} />
      {said !== null && <p className="notice" role={said.tone === "refused" ? "alert" : "status"}>{said.text}</p>}
      {starts.length > 0 && (
        <section aria-labelledby="starts-h">
          <h2 id="starts-h" className="ask-starts-h">{t("ask.starts", { repo: repository.full_name })}</h2>
          <ul className="ask-starts">
            {starts.map((question) => (
              <li key={question}>
                <button type="button" onClick={() => { setText(question); document.getElementById(BOX)?.focus(); }}>
                  <span>{question}</span><RightIcon />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
