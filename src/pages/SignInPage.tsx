import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { Entry } from "../app/Door";
import { GitHubMark } from "../app/icons";
import { useServices, useSignedIn } from "../app/services";
import { begin, safeReturn } from "../auth/signIn";
import { t, type MessageKey } from "../i18n";

/** A MAP, NOT AN OBJECT: the reason comes from the address, and `constructor` is a key of every object. */
const REASONS = new Map<string, MessageKey>([
  ["declined", "signIn.reason.declined"],
  ["unavailable", "signIn.reason.unavailable"],
  ["not_started", "signIn.reason.not_started"],
  ["refused", "signIn.reason.refused"],
]);

/** The door: one button that sends the person to the server's sign-in, and why the last try ended if it did. */
export function SignInPage() {
  const { apiBase, tab, redirectUri, leave } = useServices();
  const signedIn = useSignedIn();
  const [params] = useSearchParams();
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // A PERSON WHO COMES BACK WITH THE BROWSER'S BACK BUTTON gets this page as it was left, button disabled: the
  // browser says so (`persisted`), and the button is theirs again.
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);
  const returnTo = safeReturn(params.get("return"));
  if (signedIn) return <Navigate to={returnTo} replace />;
  const reason = failed ? "signIn.reason.unavailable" : REASONS.get(params.get("reason") ?? "");

  async function go() {
    setLeaving(true);
    setFailed(false);
    try {
      leave(await begin(tab, { authorizeUrl: `${apiBase}/auth/authorize`, redirectUri, returnTo }));
    } catch {
      // the sign-in could not even be started (the tab's storage refused it): say so and hand the button back
      setFailed(true);
      setLeaving(false);
    }
  }

  return (
    <Entry>
      <h1>{t("signIn.title")}</h1>
      <p className="lead">{t("signIn.lead")}</p>
      {reason !== undefined && <p className="notice" role="alert">{t(reason)}</p>}
      <button type="button" className="button primary github" onClick={go} disabled={leaving}>
        <GitHubMark />{t("signIn.button")}
      </button>
    </Entry>
  );
}
