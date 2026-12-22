import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FindingList, PullList, Timeline } from "../api/types";
import { useServices } from "../app/services";

/**
 * What the search asks. IT ADDS NO READ OF ITS OWN: it asks the three lists the screens already read, each narrowed by
 * the words typed (`q=`), over the widest period they offer, a few rows of each. So what it finds is what the reader may
 * read, by the same rule as on each screen.
 */
export const SEARCH_LEAST = 2;
export const SEARCH_HITS = 3;
export const SEARCH_DAYS = 90;
/** How long after the last key the search asks: long enough that a word typed is asked for once. */
export const SEARCH_WAIT_MS = 200;

/** `value` as it was `waitMs` ago, once it has stopped changing. No wait at all hands `value` over as it is. */
export function useSettled<T>(value: T, waitMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (waitMs <= 0) return undefined;
    const timer = setTimeout(() => setSettled(value), waitMs);
    return () => clearTimeout(timer);
  }, [value, waitMs]);
  return waitMs <= 0 ? value : settled;
}

/** The three reads of a search. NOTHING IS ASKED for fewer than `SEARCH_LEAST` characters. */
export function useSearch(installationId: number, q: string) {
  const { api } = useServices();
  const enabled = q.length >= SEARCH_LEAST;
  const base = `/installations/${installationId}`;
  const findings = useQuery({
    queryKey: ["search", installationId, "findings", q], enabled,
    queryFn: ({ signal }) => api.get<FindingList>(`${base}/findings`, { signal, query: { days: SEARCH_DAYS, q, page: 1, page_size: SEARCH_HITS } }),
  });
  const pulls = useQuery({
    queryKey: ["search", installationId, "pulls", q], enabled,
    queryFn: ({ signal }) => api.get<PullList>(`${base}/pulls`, { signal, query: { days: SEARCH_DAYS, q, page: 1, page_size: SEARCH_HITS } }),
  });
  const changes = useQuery({
    queryKey: ["search", installationId, "changes", q], enabled,
    queryFn: ({ signal }) => api.get<Timeline>(`${base}/diary/timeline`, {
      signal, query: { days: SEARCH_DAYS, q, all: "true", page: 1, page_size: SEARCH_HITS },
    }),
  });
  return { enabled, findings, pulls, changes };
}

/**
 * Whether `text` holds `q`, as the server's own searches compare words (`diary_analysis.fold`): case is not counted, and
 * the Turkish dotted İ and dotless ı fold with the i a keyboard without them types. Lower-cased WITHOUT a locale, so a
 * capital I is an i too; under the Turkish rule it would be an ı, and "ILIK" would not hold "ilik".
 */
export function holds(text: string, q: string): boolean {
  const fold = (words: string) => words.replace(/İ/g, "i").replace(/ı/g, "i").toLowerCase();
  return fold(text).includes(fold(q));
}
