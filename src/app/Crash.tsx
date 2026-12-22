import { Component, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { t } from "../i18n";
import { Brand } from "./Door";
import { accountOf, screenOf } from "./screen";
import { useServices } from "./services";

interface Held {
  error: Error | null;
}

/**
 * WHAT A SCREEN THAT BROKE WHILE IT WAS DRAWN SHOWS. Without this the whole page is taken down and left empty, with
 * nothing to say why. A screen that breaks says so, with the way to try again, the way back, and the error itself, written so that whoever
 * reads it can pass it on. `place` is whether it stands in a whole page or inside the frame, whose menu stays usable.
 */
class Catch extends Component<{ place: "page" | "screen"; at: string; report: (error: Error) => void; children: ReactNode }, Held> {
  state: Held = { error: null };

  static getDerivedStateFromError(error: unknown): Held {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown): void {
    console.error("diffox console: a screen broke while it was drawn", error);
    this.props.report(error instanceof Error ? error : new Error(String(error)));
  }

  // LEAVING A BROKEN SCREEN LEAVES IT: a new address draws its screen again. Only a broken one: a guard that drew
  // everything again at every address would throw away what every screen had already read.
  componentDidUpdate(before: { at: string }): void {
    if (this.state.error !== null && before.at !== this.props.at) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    const said = `${error.name}: ${error.message}`;
    const card = (
      <div className="door-card stopped" role="alert">
        {this.props.place === "page" && <Brand size={24} />}
        <h1>{t("crash.title")}</h1>
        <p className="quiet">{t("crash.lead")}</p>
        <div className="door-acts">
          <button type="button" className="button primary" onClick={() => this.setState({ error: null })}>{t("load.retry")}</button>
          <Link className="button" to="/">{t("account.missing.back")}</Link>
        </div>
        <details className="crash-detail">
          <summary>{t("crash.detail")}</summary>
          <pre className="mono">{`${said}\n${window.location.pathname}`}</pre>
        </details>
      </div>
    );
    return this.props.place === "page" ? <main className="door">{card}</main> : <div className="crash-screen">{card}</div>;
  }
}

/** The build this console is, as its publishing job named it (`VITE_SOURCE`); `null` where no job did. */
const SOURCE: string | null = import.meta.env.VITE_SOURCE ?? null;

/**
 * A screen's guard, which knows the address so that leaving a broken screen leaves it, AND TELLS THE SERVER THAT IT BROKE
 * (`POST /console-errors`): the place, the screen's pattern and never its address
 * (`screenOf`), the error's name and message, the account the address is drawn for, and the build. Nothing of the person.
 * Said once, as the card is drawn; a report that does not reach the server is dropped, because a screen that broke must
 * not break again over its own report — the card the person sees is the same either way.
 */
export function Guard({ place, children }: { place: "page" | "screen"; children: ReactNode }) {
  const { pathname } = useLocation();
  const { api } = useServices();
  const report = (error: Error) => {
    api.send("POST", "/console-errors", {
      body: { place, screen: screenOf(pathname), name: error.name, message: error.message,
              installation_id: accountOf(pathname), build: SOURCE },
    }).catch(() => undefined);
  };
  return <Catch place={place} at={pathname} report={report}>{children}</Catch>;
}
