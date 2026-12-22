import { describe, expect, it } from "vitest";
import tokens from "./tokens.css?raw";

type Colour = { r: number; g: number; b: number; a: number };

/** A theme's tokens as tokens.css writes them: the light ones, and for the dark theme its own over them. */
function themeOf(dark: boolean): Record<string, string> {
  const block = (selector: string) => {
    const at = tokens.indexOf(`${selector} {`);
    if (at < 0) throw new Error(`tokens.css has no ${selector}`);
    const body = tokens.slice(at, tokens.indexOf("}", at));
    return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((one) => [one[1] ?? "", (one[2] ?? "").trim()]));
  };
  const light = block(":root");
  return dark ? { ...light, ...block(':root[data-theme="dark"]') } : light;
}

function colourOf(value: string | undefined): Colour {
  const hex = /^#([0-9a-f]{6})$/i.exec(value ?? "");
  if (hex !== null) {
    const n = Number.parseInt(hex[1] ?? "", 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value ?? "");
  if (rgba === null) throw new Error(`not a colour tokens.css writes: ${value}`);
  return { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a: Number(rgba[4]) };
}

const over = (top: Colour, under: Colour): Colour => ({
  r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1,
});
const lightness = (c: Colour) => {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
};
/** WCAG's contrast ratio of two opaque colours. */
const contrast = (a: Colour, b: Colour) => {
  const [hi, lo] = [lightness(a), lightness(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

/** The grounds the quietest words are set on: the page, a card, the menu, an inset, each as it is and as a pointer over
 *  it or a choice of it paints it (a chosen tab, a chosen search hit, the menu's own row). A raised surface is a
 *  button's, whose words are the first ink. */
const GROUNDS = ["--page", "--surface", "--rail", "--inset"];
const STATES = [null, "--hover", "--selected"];

describe("the quietest ink", () => {
  it("is measured as WCAG measures it", () => {
    expect(contrast(colourOf("#FFFFFF"), colourOf("#000000"))).toBeCloseTo(21, 5);
    expect(contrast(colourOf("#777777"), colourOf("#FFFFFF"))).toBeCloseTo(4.48, 2);
  });

  it.each([["light", false], ["dark", true]] as const)("reads at 4.5:1 or more on every ground of the %s theme", (_name, dark) => {
    const theme = themeOf(dark);
    const ink = colourOf(theme["--ink-3"]);
    const grounds = GROUNDS.flatMap((ground) => STATES.map((state) => {
      const base = colourOf(theme[ground]);
      return { at: `${ground}${state === null ? "" : ` ${state}`}`, ground: state === null ? base : over(colourOf(theme[state]), base) };
    }));
    expect(grounds).toHaveLength(12);
    const low = grounds.filter((one) => contrast(ink, one.ground) < 4.5).map((one) => `${one.at} ${contrast(ink, one.ground).toFixed(2)}`);
    expect(low).toEqual([]);
  });

  it("was not, in the dark, at the grey it replaced", () => {
    // THE CONTROL: the grey the dark theme had before reads 4.1 on a chosen tab, and this test says so
    const theme = themeOf(true);
    const chosen = over(colourOf(theme["--selected"]), colourOf(theme["--surface"]));
    expect(contrast(colourOf("#8E8E8A"), chosen)).toBeLessThan(4.5);
    expect(contrast(colourOf(theme["--ink-3"]), chosen)).toBeGreaterThanOrEqual(4.5);
  });
});
