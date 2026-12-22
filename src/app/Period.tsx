import { Link } from "react-router";
import { t } from "../i18n";

/** The periods a page can be read over, and the one it opens on. The address names it (`?days=`), so a link keeps it. */
export const PERIODS = [7, 30, 90] as const;
export const PERIOD = 30;

/** The period the address asks for, or `PERIOD` for anything else it says. */
export function periodOf(asked: string | null): number {
  const days = Number(asked);
  return PERIODS.some((one) => one === days) ? days : PERIOD;
}

/** The period switch. `to` is the page's own address for a period, so a page keeps what else its address says. */
export function Period({ days, to }: { days: number; to: (days: number) => string }) {
  return (
    <nav className="period" aria-label={t("period.label")}>
      {PERIODS.map((one) => (
        <Link key={one} to={{ search: to(one) }} replace aria-current={one === days ? "true" : undefined}>
          {t("period.days", { n: one })}
        </Link>
      ))}
    </nav>
  );
}
