import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import createNewPdf from "@/app/api/generate-pdf/createNewPdf";
import getHelpers from "@/app/api/generate-pdf/getHelpers";
import { mergePdfs } from "@/utils/helpers";
import { candidate, user } from "../fixtures";

async function summaryText(html: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  return getHelpers(font, font, 842).getTexts({ interviewSummary: html }, {}).interviewSummary;
}

describe("backend HTML → text in the generated PDF (html-to-text)", () => {
  it.each([
    ["<p>Plain paragraph.</p>", "Plain paragraph."],
    [
      "<p>First with <strong>bold</strong> and <em>italic</em>.</p><p>Second &amp; entity &lt;tag&gt; &uuml;ber Zürich &euro;100&#39;000.</p>",
      "First with bold and italic.\nSecond & entity <tag> über Zürich €100'000.",
    ],
    [
      "<ul><li>Item one</li><li>Item two with <b>bold</b></li></ul><p>After list</p>",
      "• Item one\n• Item two with bold\n\nAfter list",
    ],
    ["<ol><li>First</li><li>Second</li><li>Third</li></ol>", " 1. First\n 2. Second\n 3. Third"],
    ["<p>Line<br>break<br/>here</p><div>div content</div>", "Line\nbreak\nhere\ndiv content"],
    ['<p>Link <a href="https://example.com">example</a></p>', "Link example [https://example.com]"],
  ])("%s", async (html, expected) => {
    expect(await summaryText(html)).toBe(expected);
  });

  it("does not wrap long lines (the PDF code wraps them itself)", async () => {
    const long = "word ".repeat(60).trim();
    expect(await summaryText(`<p>${long}</p>`)).toBe(long);
  });
});

describe("dossier PDF", () => {
  it("renders a candidate with the embedded brand fonts and logo", async () => {
    const pdf = await createNewPdf(candidate, "de", user);
    const reloaded = await PDFDocument.load(await pdf.save());
    expect(reloaded.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("appends the backend's dossier PDF after the generated pages", async () => {
    const generatedPages = (await createNewPdf(candidate, "de", user)).getPageCount();

    const backendPdf = await PDFDocument.create();
    backendPdf.addPage([420, 595]);
    backendPdf.addPage([420, 595]);
    const backendResponse = new Response(new Uint8Array(await backendPdf.save()).buffer);

    const merged = await PDFDocument.load(
      await mergePdfs(createNewPdf(candidate, "de", user), Promise.resolve(backendResponse))
    );
    expect(merged.getPageCount()).toBe(generatedPages + 2);
    expect(merged.getPage(generatedPages).getSize()).toEqual({ width: 420, height: 595 });
  });
});
