import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useSignedIn } from "./services";

/**
 * The screens behind the door. A person who is not signed in is sent to it, with the path they asked for; and when a
 * sign-in ends, everything read under it is dropped, so the next person in this tab never sees it.
 */
export function RequireSession() {
  const signedIn = useSignedIn();
  const location = useLocation();
  const queries = useQueryClient();
  useEffect(() => {
    if (!signedIn) queries.clear();
  }, [signedIn, queries]);
  if (!signedIn) {
    const asked = `${location.pathname}${location.search}`;
    return <Navigate to={`/sign-in?return=${encodeURIComponent(asked)}`} replace />;
  }
  return <Outlet />;
}
