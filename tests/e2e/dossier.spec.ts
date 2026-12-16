import { expect, test, type Locator, type Page } from "@playwright/test";
import dayjs from "dayjs";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import {
  CV_TEXT,
  DOSSIER_ID,
  INVITE_SUCCESS_MESSAGE,
  LOGIN_CODE,
  candidate,
} from "../fixtures";
import { A4, recordedRequests, resetRecordedRequests } from "./mock-backend";

const DOSSIER_PATH = `/en/${DOSSIER_ID}`;

// Any uncaught exception or console error fails the test: upgrades often break things
// in ways that only show up there (hydration errors, CSP blocks, missing workers).
let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(`Uncaught: ${error.message}`));
  page.on("console", (message) => {
    // Failed requests are reported below with their URL, which the console message lacks.
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
      problems.push(`console.error: ${message.text()}`);
    }
    if (
      message.type() === "warning" &&
      /Unable to decode image|Jbig2Error|JpxError|missing `(?:wasm|cMap|standardFontData|icc)Url`|Ensure that the `/i.test(
        message.text()
      )
    ) {
      problems.push(`console.warn: ${message.text()}`);
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  page.on("requestfailed", (request) => {
    problems.push(`Request failed (${request.failure()?.errorText}): ${request.url()}`);
  });
  // Accept the cookie banner up front so it doesn't cover the action buttons.
  await page.addInitScript(() => localStorage.setItem("cookieConsent", "true"));
  await resetRecordedRequests();
});

test.afterEach(() => {
  expect(problems, "page errors / console errors").toEqual([]);
});

async function logIn(page: Page) {
  await page.goto(DOSSIER_PATH);
  await expect(page).toHaveURL(new RegExp(`${DOSSIER_PATH}/login/?$`));

  await page.getByRole("button", { name: "Send an SMS With a Code" }).click();
  await page.locator('input[name="token"]').fill(LOGIN_CODE);

  await expect(page).toHaveURL(new RegExp(`${DOSSIER_PATH}/?$`));
  await expect(visible(page.getByText(candidate.vacancyTitle!))).toBeVisible();
}

// The layout renders some content twice (mobile and desktop variants); match what's on screen.
const visible = (locator: Locator) => locator.filter({ visible: true }).first();

// MUI X fields are segmented (DD.MM.YYYY); typing digits from the first segment fills them all.
async function typeIntoPicker(page: Page, field: Locator, digits: string) {
  await field.locator(".MuiPickersSectionList-sectionContent").first().click();
  await page.keyboard.type(digits);
}

test("logs in with the SMS code and shows the dossier", async ({ page }) => {
  await logIn(page);

  await expect(page.getByText("CIO der PEAX AG")).toBeVisible();
  await expect(page.getByText("Umlaute: äöü ß €.")).toBeVisible();

  // Backend HTML is sanitized: the injected onerror handler never ran.
  expect(await page.evaluate(() => (window as { __xss?: boolean }).__xss)).toBeUndefined();

  // Candidate photo, fetched with the session cookie and inlined as a data URI.
  await expect(page.getByAltText("Candidate image")).toHaveAttribute("src", /^data:image\/png/);
});

test("renders the CV with react-pdf", async ({ page }) => {
  await logIn(page);

  const pages = page.locator(".react-pdf__Page");
  await expect(pages).toHaveCount(2, { timeout: 30_000 });
  await expect(pages.first().locator("canvas")).toBeVisible();
  await expect(pages.first().locator(".react-pdf__Page__textContent")).toContainText(
    `${CV_TEXT} 1`,
    { timeout: 30_000 }
  );

  // Page 2 embeds a JBIG2 image centered on the page; verify jbig2.wasm decoded and painted it.
  const page2Canvas = pages.nth(1).locator("canvas");
  await expect(page2Canvas).toBeVisible();
  await expect
    .poll(
      () =>
        page2Canvas.evaluate((canvas: HTMLCanvasElement) => {
          if (canvas.width === 0 || canvas.height === 0) return null;
          const probe = document.createElement("canvas");
          probe.width = 1;
          probe.height = 1;
          const ctx = probe.getContext("2d", { willReadFrequently: true });
          if (!ctx) return null;
          const sample = (x: number, y: number) => {
            ctx.clearRect(0, 0, 1, 1);
            ctx.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
            return Array.from(ctx.getImageData(0, 0, 1, 1).data);
          };
          return {
            center: sample(
              Math.floor(canvas.width / 2),
              Math.floor(canvas.height / 2)
            ),
            corner: sample(4, 4),
          };
        }),
      { timeout: 30_000 }
    )
    .toEqual({
      center: [0, 0, 0, 255],
      corner: [255, 255, 255, 255],
    });
});

test("invites the candidate with an availability slot", async ({ page }) => {
  await logIn(page);

  await page.getByRole("button", { name: "Invite to an interview" }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toContainText("Interview Location & Duration");
  await dialog.getByRole("button", { name: "Next" }).click();
  await expect(dialog).toContainText("Your Availability");

  const slotDate = dayjs().add(7, "day");
  const fields = dialog.locator(".MuiPickersSectionList-root");
  await typeIntoPicker(page, fields.nth(0), slotDate.format("DDMMYYYY"));
  await typeIntoPicker(page, fields.nth(1), "1000");
  await typeIntoPicker(page, fields.nth(2), "1130");
  await dialog.getByRole("button", { name: "Add slot" }).click();

  await expect(dialog).toContainText(slotDate.format("DD.MM.YYYY"));
  await expect(dialog).toContainText("10:00 - 11:30");

  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(dialog).toContainText(INVITE_SUCCESS_MESSAGE);

  const invite = (await recordedRequests()).find((r) => r.path.endsWith("/invite"));
  expect(invite?.path).toBe(`/api/dossier/en/candidate/${DOSSIER_ID}/invite`);
  expect(invite?.body).toMatchObject({
    channel: "online",
    interviewDuration: 30,
    availabilitySlots: [
      { date: slotDate.format("YYYY-MM-DD"), startTime: "10:00", endTime: "11:30" },
    ],
  });
});

test("downloads the generated dossier PDF", async ({ page }) => {
  await logIn(page);

  const downloadPromise = page.waitForEvent("download");
  await page.locator('button[name="PDF"]').click();
  const download = await downloadPromise;

  // The candidate's name, transliterated to a safe ASCII filename.
  expect(download.suggestedFilename()).toBe("Zoe-Muller-Lukasiewicz-Dossier.pdf");

  const pdf = await PDFDocument.load(await readFile(await download.path()));
  const sizes = pdf.getPages().map((p) => [p.getWidth(), p.getHeight()]);
  expect(sizes.length).toBeGreaterThanOrEqual(1);
  expect(sizes.every(([w, h]) => w === A4[0] && h === A4[1])).toBe(true);

  // Production builds fetch the backend's dossier PDF only over HTTPS. The mock offers
  // it over plain HTTP, so it must not even be requested. (Appending it to the generated
  // PDF is covered by the unit tests.)
  const requestedPaths = (await recordedRequests()).map((r) => r.path);
  expect(requestedPaths).not.toContain("/files/dossier.pdf");
});
