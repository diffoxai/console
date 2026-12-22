import { Navigate, Route, Routes } from "react-router";
import { LanguageRoot } from "../i18n/LanguageRoot";
import { Guard } from "./Crash";
import { AccountsPage } from "../pages/AccountsPage";
import { AskPage } from "../pages/AskPage";
import { ConversationPage } from "../pages/ConversationPage";
import { ConversationsPage } from "../pages/ConversationsPage";
import { CostsPage } from "../pages/CostsPage";
import { FindingsPage } from "../pages/FindingsPage";
import { HomePage } from "../pages/HomePage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { PersonPage } from "../pages/PersonPage";
import { RepoLogPage } from "../pages/RepoLogPage";
import { RepoPage } from "../pages/RepoPage";
import { ReposPage } from "../pages/ReposPage";
import { ReviewPage } from "../pages/ReviewPage";
import { ReviewsPage } from "../pages/ReviewsPage";
import { SecurityPage } from "../pages/SecurityPage";
import { SettingsPage } from "../pages/SettingsPage";
import { SignedInPage } from "../pages/SignedInPage";
import { SignInPage } from "../pages/SignInPage";
import { TeamPage } from "../pages/TeamPage";
import { Frame } from "./Frame";
import { RequireSession } from "./RequireSession";

/** The console's addresses. Every screen of an account lives under `/a/{installation_id}`. */
export function App() {
  return (
    <LanguageRoot>
    <Guard place="page">
    <Routes>
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/signed-in" element={<SignedInPage />} />
      <Route element={<RequireSession />}>
        <Route path="/" element={<AccountsPage />} />
        <Route path="/a/:installationId" element={<Frame />}>
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<HomePage />} />
          <Route path="reviews" element={<ReviewsPage />} />
          <Route path="reviews/:reviewId" element={<ReviewPage />} />
          <Route path="findings" element={<FindingsPage />} />
          <Route path="security" element={<SecurityPage />} />
          <Route path="repos" element={<ReposPage />} />
          <Route path="repos/:owner/:name" element={<RepoPage />} />
          <Route path="team" element={<TeamPage />} />
          <Route path="team/:login" element={<PersonPage />} />
          <Route path="log" element={<RepoLogPage />} />
          <Route path="costs" element={<CostsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="ask" element={<AskPage />} />
          <Route path="ask/:conversationId" element={<ConversationPage />} />
          <Route path="conversations" element={<ConversationsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Guard>
    </LanguageRoot>
  );
}
