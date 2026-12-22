import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/home.css";
import "./styles/reviews.css";
import "./styles/findings.css";
import "./styles/security.css";
import "./styles/repolog.css";
import "./styles/repos.css";
import "./styles/repo.css";
import "./styles/team.css";
import "./styles/review.css";
import "./styles/settings.css";
import "./styles/ask.css";
import "./styles/costs.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { newQueryClient } from "./api/queries";
import { App } from "./app/App";
import { browserServices, ServicesProvider } from "./app/services";
import { chosen, setLanguage, storedLanguage } from "./i18n/language";

// THE LANGUAGE BEFORE THE FIRST WORD: the reader's own choice, else their browser's, else English (`chosen`).
setLanguage(chosen(storedLanguage(window.localStorage), navigator.languages));

const root = document.getElementById("root");
if (root === null) throw new Error("the page has no #root");

createRoot(root).render(
  <StrictMode>
    <ServicesProvider services={browserServices()}>
      <QueryClientProvider client={newQueryClient()}>
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ServicesProvider>
  </StrictMode>,
);
