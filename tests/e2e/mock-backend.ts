// A small stand-in for the Digitalent dossier API (see openApi.yml), so the end-to-end tests
// run without network access or real candidate data. Started by global-setup.ts.
//
// It behaves like the real backend where the app depends on it: the login sets a
// `token-<id>` cookie, every data endpoint requires it, and the browser calls it
// cross-origin with credentials (CORS).
import { createServer, type IncomingMessage } from "node:http";
import {
  PDFDocument,
  PDFName,
  StandardFonts,
  concatTransformationMatrix,
  drawObject,
  popGraphicsState,
  pushGraphicsState,
} from "pdf-lib";
import {
  APP_ORIGIN,
  CV_TEXT,
  DOSSIER_ID,
  INVITE_SUCCESS_MESSAGE,
  LOGIN_CODE,
  MOCK_API_ORIGIN,
  MOCK_API_PORT,
  candidate,
  relationshipManager,
  user,
} from "../fixtures";

const TOKEN = "mock-session-token";
export const A4: [number, number] = [595, 842];
export const A5: [number, number] = [420, 595];
const LOCALE = "(en|de|fr)";
const ID = "([^/]+)";

// 1×1 PNG for the candidate photo.
const PHOTO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

// Valid 8×8 solid-black JBIG2 stream (ITU-T T.88 embedded segments: Page Info + MMR Generic Region + End of Page).
// Exercises pdf.js's WASM image decoder (jbig2.wasm via wasmUrl), which scanned MRC PDFs depend on.
const JBIG2_BLACK_8X8 = Buffer.from(
  "AAAAADAAAQAAABMAAAAIAAAACAAAAAAAAAAAAAAAAAAAAScAAQAAABkAAAAIAAAACAAAAAAAAAAAAAEmov/+ACACAAAAAjEAAQAAAAA=",
  "base64"
);

export type RecordedRequest = { method: string; path: string; body: unknown };

async function makePdf(
  label: string,
  pages: number,
  size: [number, number],
  { withJbig2OnPage2 = false }: { withJbig2OnPage2?: boolean } = {}
) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage(size);
    page.drawText(`${label} ${i}`, { x: 40, y: size[1] - 60, size: 24, font });

    if (withJbig2OnPage2 && i === 2) {
      const imgRef = doc.context.register(
        doc.context.stream(JBIG2_BLACK_8X8, {
          Type: "XObject",
          Subtype: "Image",
          Width: 8,
          Height: 8,
          ColorSpace: "DeviceGray",
          BitsPerComponent: 1,
          Filter: "JBIG2Decode",
        })
      );
      page.node.setXObject(PDFName.of("ImJbig2"), imgRef);
      // Draw a 200×200 pt black square centered on the page.
      page.pushOperators(
        pushGraphicsState(),
        concatTransformationMatrix(
          200,
          0,
          0,
          200,
          (size[0] - 200) / 2,
          (size[1] - 200) / 2
        ),
        drawObject("ImJbig2"),
        popGraphicsState()
      );
    }
  }
  return Buffer.from(await doc.save());
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : undefined);
      } catch {
        resolve(data);
      }
    });
  });
}

function isAuthenticated(req: IncomingMessage, id: string) {
  return (req.headers.cookie ?? "")
    .split(";")
    .some((c) => c.trim() === `token-${id}=${TOKEN}`);
}

export async function startMockBackend() {
  const recorded: RecordedRequest[] = [];
  const files: Record<string, { type: string; body: Buffer }> = {
    "/files/cv.pdf": {
      type: "application/pdf",
      body: await makePdf(CV_TEXT, 2, A4, { withJbig2OnPage2: true }),
    },
    // A5, so tests can tell the appended backend dossier apart from the generated A4 pages.
    "/files/dossier.pdf": {
      type: "application/pdf",
      body: await makePdf("MOCK DOSSIER PAGE", 1, A5),
    },
    "/files/photo.png": { type: "image/png", body: PHOTO },
  };

  const server = createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const path = new URL(req.url ?? "/", MOCK_API_ORIGIN).pathname;

    res.setHeader("Access-Control-Allow-Origin", APP_ORIGIN);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
    if (method === "OPTIONS") return void res.writeHead(204).end();

    const body = await readBody(req);
    const json = (status: number, value: unknown, headers: Record<string, string> = {}) => {
      res.writeHead(status, { "Content-Type": "application/json", ...headers });
      res.end(JSON.stringify(value));
    };
    const match = (m: string, pattern: string) =>
      method === m ? path.match(new RegExp(`^/api/dossier${pattern}$`)) : null;
    const record = () => recorded.push({ method, path, body });

    // Test helpers, not part of the real API.
    if (path === "/__test/requests") return json(200, recorded);
    if (path === "/__test/reset") {
      recorded.length = 0;
      return json(200, {});
    }

    let m: RegExpMatchArray | null;

    if (path in files) {
      record();
      if (!isAuthenticated(req, DOSSIER_ID)) return json(401, { error: "Unauthorized" });
      res.writeHead(200, { "Content-Type": files[path].type });
      return void res.end(files[path].body);
    }

    if ((m = match("POST", `/${LOCALE}/auth/sendCode/${ID}`))) {
      record();
      return json(200, "SMS code sent (mock backend)");
    }
    if ((m = match("POST", `/auth/login/${ID}`))) {
      record();
      const code = (body as { code?: string } | undefined)?.code;
      if (code !== LOGIN_CODE) return json(401, { error: "wrongCode" });
      return json(200, {}, {
        "Set-Cookie": `token-${m[1]}=${TOKEN}; Path=/; HttpOnly; SameSite=Lax`,
      });
    }
    if ((m = match("POST", `/auth/logout/${ID}`))) {
      record();
      return json(200, {}, { "Set-Cookie": `token-${m[1]}=; Path=/; Max-Age=0` });
    }
    if ((m = match("GET", `/auth/isLoggedIn/${ID}`))) {
      if (m[1] !== DOSSIER_ID) return json(404, { error: "Not found" });
      return json(200, { isLoggedIn: isAuthenticated(req, m[1]) });
    }

    // Everything below needs a logged-in user, like the real API.
    const dataRoute = path.match(new RegExp(`^/api/dossier(?:/${LOCALE})?/[^/]+/${ID}`));
    const routeId = dataRoute?.[2] ?? path.split("/").pop() ?? "";
    if (routeId !== DOSSIER_ID) return json(404, { error: "Not found" });
    if (!isAuthenticated(req, routeId)) return json(401, { error: "Unauthorized" });

    if (match("GET", `/${LOCALE}/candidate/${ID}`)) return json(200, candidate);
    if (match("GET", `/${LOCALE}/candidate/${ID}/pdf`))
      return json(200, `${MOCK_API_ORIGIN}/files/dossier.pdf`);
    if (match("GET", `/${LOCALE}/user/${ID}`)) return json(200, user);
    if (match("GET", `/${LOCALE}/relationshipManager/${ID}`)) return json(200, relationshipManager);
    if (match("POST", `/${LOCALE}/candidate/${ID}/invite`)) {
      record();
      return json(200, INVITE_SUCCESS_MESSAGE);
    }
    if (match("POST", `/candidate/${ID}/reject`) || match("POST", `/sendMessage/${ID}`)) {
      record();
      return json(200, {});
    }

    return json(404, { error: `Mock backend has no route for ${method} ${path}` });
  });

  await new Promise<void>((resolve) => server.listen(MOCK_API_PORT, resolve));
  return () => new Promise<void>((resolve) => server.close(() => resolve()));
}

// Lets a test inspect what the app sent to the backend.
export async function recordedRequests(): Promise<RecordedRequest[]> {
  return (await fetch(`${MOCK_API_ORIGIN}/__test/requests`)).json();
}

export async function resetRecordedRequests() {
  await fetch(`${MOCK_API_ORIGIN}/__test/reset`, { method: "POST" });
}
