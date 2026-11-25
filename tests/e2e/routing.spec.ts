import { expect, test } from "@playwright/test";
import { DOSSIER_ID } from "../fixtures";

const languageRedirects: [string, string][] = [
  ["de-CH,de;q=0.9,en;q=0.8", "de"],
  ["fr-BE,fr;q=0.8", "fr"],
  ["pl-PL", "en"],
  ["", "en"],
  // Wildcards and malformed tags used to make every request fail with a 500.
  ["fr-CH, fr;q=0.9, en;q=0.8, *;q=0.5", "fr"],
  ["en_US", "en"],
];

for (const [acceptLanguage, locale] of languageRedirects) {
  test(`redirects / to /${locale} for Accept-Language ${JSON.stringify(acceptLanguage)}`, async ({
    request,
  }) => {
    const response = await request.get("/", {
      headers: { "Accept-Language": acceptLanguage },
      maxRedirects: 0,
    });
    expect(response.status()).toBe(307);
    const location = new URL(response.headers()["location"], "http://localhost");
    expect(location.pathname).toMatch(new RegExp(`^/${locale}(/|$)`));
  });
}

test("static files load even with a malformed Accept-Language header", async ({ request }) => {
  const response = await request.get("/robots.txt", { headers: { "Accept-Language": "de-CH, *" } });
  expect(response.status()).toBe(200);
});

test("an unknown dossier shows the not-found page", async ({ page }) => {
  const response = await page.goto("/en/unknown-dossier-0000");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("We couldn’t find a page for this link.")).toBeVisible();
});

test("pages are served with the security headers", async ({ request }) => {
  const response = await request.get(`/en/${DOSSIER_ID}/login`);
  expect(response.status()).toBe(200);

  const headers = response.headers();
  expect(headers["content-security-policy"]).toMatch(/script-src [^;]*'nonce-[^']+'/);
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
});
