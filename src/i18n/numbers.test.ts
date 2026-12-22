import { describe, expect, it } from "vitest";
import { dayOf, duration, ofThem } from "./numbers";

describe("the console's numbers in Turkish", () => {
  it("ends a number as it is read aloud", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map(ofThem)).toEqual(["1’i", "2’si", "3’ü", "4’ü", "5’i", "6’sı", "7’si", "8’i", "9’u"]);
    expect([10, 20, 30, 40, 50, 60, 70, 80, 90].map(ofThem))
      .toEqual(["10’u", "20’si", "30’u", "40’ı", "50’si", "60’ı", "70’i", "80’i", "90’ı"]);
    expect([13, 19, 25, 100, 113, 1000, 0].map(ofThem)).toEqual(["13’ü", "19’u", "25’i", "100’ü", "113’ü", "1000’i", "0’ı"]);
  });

  it("writes a day as its number and its month's short name, off the date's own digits", () => {
    expect(dayOf("2026-11-10")).toBe("10 Kas");
    expect(dayOf("2026-12-09")).toBe("9 Ara");
    expect(dayOf("2027-01-01")).toBe("1 Oca");
    expect(["02", "03", "04", "05", "06", "07", "08", "09", "10"].map((month) => dayOf(`2026-${month}-31`)))
      .toEqual(["31 Şub", "31 Mar", "31 Nis", "31 May", "31 Haz", "31 Tem", "31 Ağu", "31 Eyl", "31 Eki"]);
    // what is no date is handed back as it came, never as "NaN undefined"
    expect([dayOf(""), dayOf("2026-13-01"), dayOf("bugün")]).toEqual(["", "2026-13-01", "bugün"]);
  });

  it("says how long in the largest unit that says it whole", () => {
    expect(duration(20)).toEqual({ n: 1, unit: "minutes" });
    expect(duration(45 * 60)).toEqual({ n: 45, unit: "minutes" });
    expect(duration(3600)).toEqual({ n: 1, unit: "hours" });
    expect(duration(14400)).toEqual({ n: 4, unit: "hours" });
    expect(duration(47 * 3600)).toEqual({ n: 47, unit: "hours" });
    expect(duration(48 * 3600)).toEqual({ n: 2, unit: "days" });
  });
});
