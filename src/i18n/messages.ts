import type { tr } from "./tr";

/** A message's name. Turkish is the language every screen is written in first, so its table is the list of names. */
export type MessageKey = keyof typeof tr;
/** One language's words: every name, and no other. A table that misses one, or adds one, does not compile. */
export type Messages = Record<MessageKey, string>;
