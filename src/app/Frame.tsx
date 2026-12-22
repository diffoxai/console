import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useOutletContext, useParams } from "react-router";
import { useInstallations, useMe } from "../api/queries";
import type { Installation } from "../api/types";
import mark from "../assets/diffox-mark.png";
import { t } from "../i18n";
import { homeOf } from "../pages/AccountsPage";
import { RailTalks } from "../ask/RailTalks";
import { Palette } from "../search/Palette";
import { AccountMenu } from "./AccountMenu";
import { CalendarIcon, CoinIcon, FlagIcon, GearIcon, GridIcon, HouseIcon, PanelIcon, PeopleIcon, ReviewsIcon, SearchIcon, ShieldIcon } from "./icons";
import { Guard } from "./Crash";
import { Stopped } from "./Door";
import { FrameShape } from "./Shapes";

/** The account a screen inside the frame is drawn for. */
export function useAccount(): Installation {
  return useOutletContext<Installation>();
}

/**
 * The console's frame around every screen of one account: the side menu, with the chip at its foot that says which
 * account and who is signed in (`AccountMenu`). THE MENU NAMES ONLY SCREENS THAT EXIST: a destination is added
 * with its screen. On a narrow screen the menu folds under its own top row and opens from the button there.
 */
export function Frame() {
  const { installationId } = useParams();
  const accounts = useInstallations();
  const me = useMe();
  const [railOpen, setRailOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  // ⌘K AND CTRL+K OPEN THE SEARCH FROM ANY SCREEN, and close it again
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearching((now) => !now);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  if (accounts.isPending) return <FrameShape />;
  if (accounts.isError) return <Stopped error={accounts.error} retry={() => void accounts.refetch()} />;
  const account = accounts.data.items.find((one) => String(one.installation_id) === installationId);
  if (account === undefined) {
    return (
      <main className="door">
        <div className="door-card">
          <h1>{t("account.missing.title")}</h1>
          <p className="quiet">{t("account.missing.lead")}</p>
          <Link className="button" to="/">{t("account.missing.back")}</Link>
        </div>
      </main>
    );
  }

  return (
    <div className="app">
      <aside className="rail" aria-label={t("frame.rail")} data-open={railOpen ? "" : undefined}>
        <div className="rail-top">
          <Link className="brand" to={homeOf(account)}>
            <img src={mark} alt="" width={26} height={26} />{t("brand")}
          </Link>
          <button type="button" className="icon-button rail-toggle" aria-expanded={railOpen} aria-controls="rail-body"
                  aria-label={t("frame.railToggle")} onClick={() => setRailOpen(!railOpen)}>
            <PanelIcon />
          </button>
        </div>
        <div className="rail-body" id="rail-body">
          <button type="button" className="row find" ref={opener} aria-haspopup="dialog"
                  onClick={() => { setRailOpen(false); setSearching(true); }}>
            <SearchIcon /><span className="grow">{t("search.open")}</span><kbd aria-hidden="true">⌘K</kbd>
          </button>
          <nav className="nav" aria-label={t("frame.nav")}>
            <NavLink className="row" to={homeOf(account)} onClick={() => setRailOpen(false)}>
              <HouseIcon />{t("nav.home")}
            </NavLink>
            <NavLink className="row" to={`/a/${account.installation_id}/reviews`} onClick={() => setRailOpen(false)}>
              <ReviewsIcon />{t("nav.reviews")}
            </NavLink>
            <NavLink className="row" to={`/a/${account.installation_id}/findings`} onClick={() => setRailOpen(false)}>
              <FlagIcon />{t("nav.findings")}
            </NavLink>
            <NavLink className="row" to={`/a/${account.installation_id}/security`} onClick={() => setRailOpen(false)}>
              <ShieldIcon />{t("nav.security")}
            </NavLink>
            <hr className="nav-sep" />
            <NavLink className="row" to={`/a/${account.installation_id}/repos`} onClick={() => setRailOpen(false)}>
              <GridIcon />{t("nav.repos")}
            </NavLink>
            <NavLink className="row" to={`/a/${account.installation_id}/team`} onClick={() => setRailOpen(false)}>
              <PeopleIcon />{t("nav.team")}
            </NavLink>
            <NavLink className="row" to={`/a/${account.installation_id}/log`} onClick={() => setRailOpen(false)}>
              <CalendarIcon />{t("nav.repolog")}
            </NavLink>
            <hr className="nav-sep" />
            {/* ONLY FOR WHOEVER READS THE WHOLE TEAM (`oversees`): the server answers anybody else's visit as a page that
                does not exist, so the menu names no screen they could not open */}
            {account.oversees && (
              <NavLink className="row" to={`/a/${account.installation_id}/costs`} onClick={() => setRailOpen(false)}>
                <CoinIcon />{t("nav.costs")}
              </NavLink>
            )}
            <NavLink className="row" to={`/a/${account.installation_id}/settings`} onClick={() => setRailOpen(false)}>
              <GearIcon />{t("nav.settings")}
            </NavLink>
          </nav>
          <RailTalks installationId={account.installation_id} close={() => setRailOpen(false)} />
          <AccountMenu account={account} accounts={accounts.data.items} login={me.data?.login} />
        </div>
      </aside>
      {searching && (
        <Palette installationId={account.installation_id}
                 close={() => { setSearching(false); opener.current?.focus(); }} />
      )}
      <main className="content">
        <div className="content-in">
          <Guard place="screen"><Outlet context={account} /></Guard>
        </div>
      </main>
    </div>
  );
}
