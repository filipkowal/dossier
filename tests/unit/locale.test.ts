import { describe, expect, it } from "vitest";
import { getLocale } from "@/utils/helpers";

const localeFor = (acceptLanguage: string | null) =>
  getLocale(new Headers(acceptLanguage === null ? {} : { "accept-language": acceptLanguage }));

describe("getLocale: Accept-Language header → app locale", () => {
  it.each<[string | null, string]>([
    [null, "en"],
    ["", "en"],
    ["*", "en"],
    ["en-US,en;q=0.9", "en"],
    ["de-CH,de;q=0.9,en;q=0.8", "de"],
    ["fr-BE,fr;q=0.8", "fr"],
    ["gsw-CH", "de"], // Swiss German
    ["de-AT", "de"],
    ["it-CH,it;q=0.9", "en"],
    ["pl-PL,pl;q=0.9", "en"],
    // Wildcards and malformed tags are ignored instead of throwing (which made every request a 500).
    ["fr-CH, fr;q=0.9, en;q=0.8, de;q=0.7, *;q=0.5", "fr"],
    ["de-CH, *", "de"],
    ["en_US", "en"],
    ["de_CH,de;q=0.9", "de"],
    ["xx-!!, fr", "fr"],
  ])("%j → %s", (header, expected) => {
    expect(localeFor(header)).toBe(expected);
  });
});
