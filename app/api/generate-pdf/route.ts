import { NextRequest } from "next/server";
import {
  getCandidate,
  getUser,
  getPdfDossierUrl,
  HttpError,
  isLocale,
  isValidDossierId,
  mergePdfs,
  SERVER_URL,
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

    const [candidate, user] = await Promise.all([
      getCandidate(locale, id, cookie),
      getUser(locale, id, cookie),
    ]);

    if (!user.canDownloadPdf) {
      return new Response("Forbidden", {
        status: 403,
        headers: { "Content-Type": "text/plain" },
      });
    }

    const pdfDossierUrl = await getPdfDossierUrl(locale, id, cookie);

    let pdfDossierPromise: Promise<Response | null> | undefined;
    if (pdfDossierUrl) {
      try {
        const parsedDossierUrl = new URL(pdfDossierUrl);
        const serverOrigin = new URL(SERVER_URL).origin;
        const allowedProtocol =
          parsedDossierUrl.protocol === "https:" ||
          (process.env.NODE_ENV === "development" &&
            parsedDossierUrl.protocol === "http:");
        const isTrustedOrigin =
          parsedDossierUrl.origin === serverOrigin ||
          parsedDossierUrl.hostname === "digitalent.cloud" ||
          parsedDossierUrl.hostname.endsWith(".digitalent.cloud");

        if (allowedProtocol) {
          pdfDossierPromise = fetch(pdfDossierUrl, {
            headers:
              isTrustedOrigin && cookie?.value
                ? { Cookie: `${cookie.name}=${cookie.value}` }
                : undefined,
          }).catch((error) => {
            console.error("PDF Dossier Fetch Error:", error);
            return null;
          });
        }
      } catch (error) {
        console.error("Invalid PDF Dossier URL:", error);
      }
    }

    const newPdf = createNewPdf(candidate, locale, user);
    const mergedPdf = await mergePdfs(newPdf, pdfDossierPromise);

    const rawName = `${tr(
      candidate?.firstName ? `${candidate.firstName}-` : ""
    )}${tr(candidate?.lastName ?? "")}-Dossier`;
    const safeBasename =
      rawName
        .replace(/[^A-Za-z0-9._-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "candidate-Dossier";
    const filename = `${safeBasename}.pdf`;

    const pdfArrayBuffer = new ArrayBuffer(mergedPdf.byteLength);
    new Uint8Array(pdfArrayBuffer).set(mergedPdf);
    const pdfBlob = new Blob([pdfArrayBuffer], { type: "application/pdf" });

    return new Response(pdfBlob, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    if (
      error instanceof HttpError &&
      (error.status === 401 ||
        error.status === 403 ||
        error.status === 404 ||
        error.status === 410)
    ) {
      return new Response("Failed to generate PDF", {
        status: error.status,
        headers: { "Content-Type": "text/plain" },
      });
    }

    console.error("Error generating PDF:", error);

    return new Response("Failed to generate PDF", {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
