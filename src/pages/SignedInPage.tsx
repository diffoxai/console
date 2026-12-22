import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { Waiting } from "../app/Door";
import { useServices, type Services } from "../app/services";
import { finish, type Outcome } from "../auth/signIn";
import { t } from "../i18n";

/**
 * ONE RETURN IS ANSWERED ONCE, however many times the page mounts (a development build mounts every effect twice):
 * the code is single-use, and a second trade of it ends the whole sign-in at the server. Keyed by the query the
 * server sent, so a later sign-in in the same tab is a new one.
 */
const answered = new Map<string, Promise<Outcome>>();

function finishOnce(services: Services, search: string): Promise<Outcome> {
  let outcome = answered.get(search);
  if (outcome === undefined) {
    outcome = finish(services.tab, services.session, services.token, {
      query: new URLSearchParams(search), redirectUri: services.redirectUri,
    });
    answered.set(search, outcome);
  }
  return outcome;
}

/** Where the server sends a person back to from GitHub: trades the code, then goes where they were headed. */
export function SignedInPage() {
  const services = useServices();
  const navigate = useNavigate();
  const { search } = useLocation();
  useEffect(() => {
    let current = true;
    void finishOnce(services, search).then((outcome) => {
      if (!current) return;
      if (outcome.kind === "signed_in") navigate(outcome.returnTo, { replace: true });
      else navigate(`/sign-in?reason=${outcome.kind}`, { replace: true });
    });
    return () => {
      current = false;
    };
  }, [services, navigate, search]);
  return <Waiting words={t("signedIn.working")} />;
}
