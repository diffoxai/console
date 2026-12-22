import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { ApiProblem } from "../api/problem";
import type { Conversation, Question } from "../api/types";
import { Answer } from "../ask/Answer";
import { ask, askedAt, askRefusal, conversationsKey, failureSaid, thumb, useConversation } from "../ask/asks";
import { Composer } from "../ask/Composer";
import { useAccount } from "../app/Frame";
import { ThumbIcon } from "../app/icons";
import { Failed } from "../app/Load";
import { useServices } from "../app/services";
import { ScreenShape } from "../app/Shapes";
import { t } from "../i18n";
import { dayOf } from "../i18n/numbers";

/** One question of the conversation and what came of it: the answer, the wait for it, or why there is none. */
function Turn({ question, repo, rate }: { question: Question; repo: string; rate: (value: "up" | "down" | null) => void }) {
  const answer = question.answer;
  return (
    <li className="turn">
      <div className="asked">
        <p className="asked-text">{question.text}</p>
        <span className="quiet-3">{repo}, {askedAt(question.asked_at, dayOf)}</span>
      </div>
      {question.state === "pending" && <p className="answer-wait" role="status">{t("ask.pending")}</p>}
      {question.state === "failed" && <p className="notice">{failureSaid(question.failure)}</p>}
      {question.state === "answered" && answer !== null && (
        <>
          <Answer question={{ ...question, answer }} />
          <div className="thumbs" role="group" aria-label={t("ask.thumbs")}>
            {(["up", "down"] as const).map((value) => (
              <button key={value} type="button" className="icon-button" aria-pressed={question.feedback === value}
                      aria-label={t(`ask.thumb.${value}`)} onClick={() => rate(question.feedback === value ? null : value)}>
                <ThumbIcon down={value === "down"} />
              </button>
            ))}
          </div>
        </>
      )}
    </li>
  );
}

/**
 * One conversation: each question with its answer, and the box for the next one. WHILE AN ANSWER IS COMING THE PAGE
 * READS AGAIN (`useConversation`) and says diffox is writing; it asks nothing again by itself, whatever the question came
 * to. The next question is offered only where the server says one may be asked now (`can_follow_up`). A conversation
 * that is not the person's, or is not there, is said to be missing: the server answers both the same.
 */
export function ConversationPage() {
  const account = useAccount();
  const { api } = useServices();
  const client = useQueryClient();
  const { conversationId = "" } = useParams();
  const talk = useConversation(account.installation_id, conversationId);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  if (talk.isPending) return <ScreenShape of="talk" />;
  if (talk.isError) {
    if (talk.error instanceof ApiProblem && talk.error.status === 404) {
      return (
        <div className="ask">
          <header className="ask-head"><h1>{t("ask.missing.title")}</h1><p>{t("ask.missing.lead")}</p></header>
          <p><Link className="button" to={`/a/${account.installation_id}/ask`}>{t("nav.ask")}</Link></p>
        </div>
      );
    }
    return <Failed error={talk.error} retry={() => void talk.refetch()} />;
  }
  const { repository, questions, can_follow_up: canFollowUp, conversation_id: id } = talk.data;
  const key = [...conversationsKey(account.installation_id), conversationId];
  const rate = async (questionId: number, value: "up" | "down" | null) => {
    try {
      const kept = await thumb(api, account.installation_id, questionId, value);
      client.setQueryData<Conversation>(key, (now) => now === undefined ? now : {
        ...now, questions: now.questions.map((one) => (one.question_id === questionId ? { ...one, feedback: kept.feedback } : one)),
      });
    } catch (error) {
      setRefused(askRefusal(error));
    }
  };
  const send = async () => {
    setSending(true);
    setRefused(null);
    try {
      await ask(api, account.installation_id, { repositoryId: repository.repository_id, text: text.trim(), conversationId: id });
      setText("");
      await client.invalidateQueries({ queryKey: conversationsKey(account.installation_id) });
    } catch (error) {
      setRefused(askRefusal(error));
    } finally {
      setSending(false);
    }
  };
  const waiting = questions.some((one) => one.state === "pending");
  return (
    <div className="talk">
      <h1 className="sr">{questions[0]?.text ?? t("nav.talks")}</h1>
      <ol className="turns">
        {questions.map((question) => (
          <Turn key={question.question_id} question={question} repo={repository.full_name}
                rate={(value) => void rate(question.question_id, value)} />
        ))}
      </ol>
      {refused !== null && <p className="notice" role="alert">{refused}</p>}
      {canFollowUp ? (
        <Composer id="follow" text={text} write={setText} repositories={[repository]} repositoryId={repository.repository_id}
                  placeholder={t("ask.box.follow")} sending={sending} send={() => void send()} />
      ) : <p className="quiet-3 talk-foot">{t(waiting ? "ask.follow.pending" : "ask.follow.off")}</p>}
    </div>
  );
}
