import { useQuery } from "@tanstack/react-query";
import type { Api } from "../api/client";
import { ApiProblem, Unreachable } from "../api/problem";
import type { AskedAnswer, Conversation, ConversationList } from "../api/types";
import { useServices } from "../app/services";
import { t } from "../i18n";
import { language } from "../i18n/language";

/**
 * The question box's reads and writes.
 *
 * 🔴 A QUESTION RUNS ON THE ACCOUNT'S OWN ANTHROPIC KEY, so somebody pays for each one. THE CONSOLE ASKS ONLY WHEN THE
 * PERSON SENDS: nothing here asks on a page's opening, on a suggestion's press, or again after a failure. A conversation
 * is its asker's alone, and what is read here is only the reader's own.
 */

/** How long between two reads of a conversation while one of its answers is still being written. */
export const ANSWER_POLL_MS = 3000;
/** How many conversations the side menu names. */
export const RAIL_TALKS = 4;

export const conversationsKey = (installationId: number) => ["conversations", installationId] as const;

/** The person's conversations in an account, the one asked in last first, and the box to start another. */
export function useConversations(installationId: number) {
  const { api } = useServices();
  return useQuery({
    queryKey: conversationsKey(installationId),
    queryFn: ({ signal }) => api.get<ConversationList>(`/installations/${installationId}/conversations`, { signal }),
  });
}

/** One conversation whole. READ AGAIN WHILE AN ANSWER IS COMING, and no longer once every question has ended. */
export function useConversation(installationId: number, conversationId: string) {
  const { api, answerPollMs } = useServices();
  return useQuery({
    queryKey: [...conversationsKey(installationId), conversationId],
    queryFn: ({ signal }) => api.get<Conversation>(
      `/installations/${installationId}/conversations/${encodeURIComponent(conversationId)}`, { signal }),
    refetchInterval: (query) =>
      (query.state.data?.questions.some((question) => question.state === "pending") ? (answerPollMs ?? ANSWER_POLL_MS) : false),
    staleTime: 0,
  });
}

/** Asks one question of one repository: a new conversation, or the next question of `conversationId`. THE ANSWER IS
 *  ASKED FOR IN THE LANGUAGE THE PAGE SPEAKS, which is the reader's. */
export function ask(api: Api, installationId: number, asked: {
  repositoryId: number; text: string; conversationId?: number;
}): Promise<AskedAnswer> {
  return api.send<AskedAnswer>("POST", `/installations/${installationId}/questions`, {
    body: {
      repository_id: asked.repositoryId, text: asked.text, lang: language(),
      ...(asked.conversationId === undefined ? {} : { conversation_id: asked.conversationId }),
    },
  });
}

/** The asker's thumb on an answer: up, down, or taken back with `null`. */
export function thumb(api: Api, installationId: number, questionId: number, value: "up" | "down" | null) {
  const path = `/installations/${installationId}/questions/${questionId}/feedback`;
  return value === null ? api.send<{ feedback: null }>("DELETE", path)
    : api.send<{ feedback: "up" | "down" }>("PUT", path, { body: { value } });
}

/** The words for a question that was not taken, by the code the server named. */
export function askRefusal(error: unknown): string {
  if (error instanceof Unreachable) return t("ask.refused.unreachable");
  if (!(error instanceof ApiProblem)) return t("ask.refused.any");
  switch (error.code) {
    case "question_empty": return t("ask.refused.empty");
    case "question_too_long":
      return typeof error.extra.most === "number" ? t("ask.refused.long", { most: error.extra.most }) : t("ask.refused.any");
    case "key_missing": return t("ask.refused.key");
    case "ask_rate_limited": return t("ask.refused.many");
    case "answer_pending": return t("ask.refused.pending");
    case "account_not_allowed": return t("ask.refused.account");
    case "github_unavailable": return t("ask.refused.github");
    case "not_found": return t("ask.refused.gone");
    default: return t("ask.refused.any");
  }
}

/** Why a question was not answered, by the code the server gave it. A code not here is said as the plain failure. */
export function failureSaid(code: string | null): string {
  switch (code) {
    case "key_refused": return t("ask.failed.key_refused");
    case "key_no_credit": return t("ask.failed.key_no_credit");
    case "key_missing": return t("ask.failed.key_missing");
    case "repository_unreadable": return t("ask.failed.repository_unreadable");
    default: return t("ask.failed.other");
  }
}

/** The suggestions the box offers, by the server's code. A code not here (the command to scan among them: a scan is a
 *  job, not a question, and is started where the scans are) is not offered. */
export function suggestionSaid(code: string): string | null {
  switch (code) {
    case "what_changed": return t("ask.suggest.what_changed");
    case "what_it_does": return t("ask.suggest.what_it_does");
    case "newcomer": return t("ask.suggest.newcomer");
    default: return null;
  }
}

/** When something was asked, as the console writes an instant: the server's day and its hour, said to be UTC. */
export function askedAt(iso: string, dayOf: (day: string) => string): string {
  return `${dayOf(iso.slice(0, 10))} ${iso.slice(11, 16)} UTC`;
}
