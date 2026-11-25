import { NextRequest } from "next/server";
import {
  getCandidate,
  getUser,
  getPdfDossierUrl,
  isLocale,
  isValidDossierId,
  mergePdfs,
} from "@/utils";
import createNewPdf from "./createNewPdf";
import { transliterate as tr } from "transliteration";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;

    const locale = searchParams.get("locale");
    const id = searchParams.get("id");

    if (!locale || !id) {
      return new Response("Missing locale or id", {
        status: 400,
        headers: { "Content-Type": "text/plain" },
      });
    }

    // Both values end up in backend URL paths; this route isn't covered by proxy.ts.
    if (!isLocale(locale) || !isValidDossierId(id)) {
      return new Response("Invalid locale or id", {
        status: 400,
        headers: { "Content-Type": "text/plain" },
      });
    }

    const cookie = req.cookies.get(`token-${id}`);

    const pdfDossierUrl = await getPdfDossierUrl(locale, id, cookie);

    const pdfDossierPromise = pdfDossierUrl
      ? fetch(pdfDossierUrl, {
          headers: {
            Cookie: cookie ? `${cookie.name}=${cookie.value}` : "",
          },
        }).catch((error) => {
          console.error("PDF Dossier Fetch Error:", error);
          return null;
        })
      : undefined;

    const [candidate, user] = await Promise.all([
      getCandidate(locale, id, cookie),
      getUser(locale, id, cookie),
    ]);

    const newPdf = createNewPdf(candidate, locale, user);
    const mergedPdf = await mergePdfs(newPdf, pdfDossierPromise);

    const filename = `${tr(
      candidate?.firstName ? candidate.firstName + "-" : ""
    )}${tr(candidate?.lastName ?? "")}-Dossier.pdf`;

    const pdfArrayBuffer = new ArrayBuffer(mergedPdf.byteLength);
    new Uint8Array(pdfArrayBuffer).set(mergedPdf);
    const pdfBlob = new Blob([pdfArrayBuffer], { type: "application/pdf" });

    return new Response(pdfBlob, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename=${filename}`,
      },
    });
  } catch (error) {
    console.error("Error generating PDF:", error);

    return new Response("Failed to generate PDF", {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
