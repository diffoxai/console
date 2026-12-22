import type { CostSum } from "../api/types";
import { t } from "../i18n";
import { language } from "../i18n/language";

function format(fraction: number): Intl.NumberFormat {
  return new Intl.NumberFormat(language(), {
    style: "currency", currency: "USD", minimumFractionDigits: fraction, maximumFractionDigits: fraction,
  });
}

/**
 * Dollars as the page's language writes them, to the cent: `$2,27` in Turkish, `$2.27` in English, `2,27 $` in German.
 * MORE THAN NOTHING AND UNDER HALF A CENT IS `<$0,01`, as the pull request's comment writes it: `$0,00` would say the work
 * cost nothing.
 */
export function dollars(usd: number): string {
  if (usd > 0 && usd < 0.005) return `<${format(2).format(0.01)}`;
  return format(2).format(usd);
}

/** A sum as the page says it: its dollars, with "at least" before them where a job in it has no whole cost, and a dash
 *  where not one job in it could be priced: what is not known is never written as $0. */
export function sumOf(sum: { usd: number | null; at_least: boolean }): string {
  if (sum.usd === null) return "—";
  return sum.at_least ? t("costs.atLeast", { usd: dollars(sum.usd) }) : dollars(sum.usd);
}

/** A sum's dollars over its jobs, the average one cost; `null` where the sum is not known or there are no jobs. */
export function eachOf(sum: CostSum): number | null {
  return sum.usd === null || sum.n === 0 ? null : sum.usd / sum.n;
}

/** A step of the chart's scale, with as few digits as it needs: `$1`, `$0,50`, `$0,05`. */
export function stepDollars(usd: number): string {
  return format(usd >= 1 && Number.isInteger(usd) ? 0 : 2).format(usd);
}

/** The figure's parts, so the page can set the currency's sign and the cents smaller than the whole dollars. */
export function figureParts(usd: number): { part: string; small: boolean }[] {
  if (usd > 0 && usd < 0.005) return [{ part: dollars(usd), small: false }];
  return format(2).formatToParts(usd).map((one) => ({
    part: one.value, small: one.type === "currency" || one.type === "decimal" || one.type === "fraction" || one.type === "literal",
  }));
}

/** A whole share of `whole`, as a number of percent; `null` for a share of nothing. */
export function shareOf(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}
