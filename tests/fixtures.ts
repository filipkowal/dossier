// Shared test data for unit tests, the mock backend and the end-to-end tests.
import type { Candidate, RelationshipManager, User } from "@/utils";

export const APP_PORT = 3100;
export const APP_ORIGIN = `http://localhost:${APP_PORT}`;
export const MOCK_API_PORT = 4010;
export const MOCK_API_ORIGIN = `http://localhost:${MOCK_API_PORT}`;
export const MOCK_API_URL = `${MOCK_API_ORIGIN}/api/dossier`;

export const DOSSIER_ID = "e2e-dossier-1";
export const LOGIN_CODE = "123456";

export const candidate: Candidate = {
  firstName: "Zoë",
  lastName: "Müller-Łukasiewicz",
  gender: "f",
  candidateImage: `${MOCK_API_ORIGIN}/files/photo.png`,
  vacancyTitle: "Senior Consultant (CIO Advisory)",
  currentPosition: "Head of IT @ Example AG",
  employerName: "Example AG",
  birthDate: "01.01.1990",
  candidateAge: "35",
  address: {
    street: "Wiener Str. 55",
    city: "Bern",
    zip: "3000",
    country: "Switzerland",
  },
  phoneNumber: "+41 79 000 00 00",
  email: "zoe@example.com",
  // Full URL, as the real backend sends it (the PDF code strips the first 25 characters).
  linkedIn: "https://www.linkedin.com/in/example",
  desiredSalary: "130000",
  noticePeriod: "3 Monate",
  desiredWorkload: "100",
  reasonForChange:
    "<p>Die Gruppe wurde <strong>verkauft</strong> &amp; konsolidiert.</p><p>Sie sucht eine neue Herausforderung.</p>",
  // The <img onerror> must never run: the app sanitizes backend HTML before rendering it.
  interviewSummary:
    '<p>Seit vielen Jahren in der Informationstechnik unterwegs.</p><ul><li>CIO der PEAX AG</li><li>Enterprise Architecture Board</li></ul><img src="x" onerror="window.__xss = true"><p>Umlaute: äöü ß €.</p>',
  educationSummary:
    "<ul><li>2021 Berufsbildnerkurs</li><li>2020 Dipl. Betriebswirtschafter HF</li></ul>",
  file: `${MOCK_API_ORIGIN}/files/cv.pdf`,
};

export const user: User = {
  canDownloadPdf: true,
  canViewSalary: true,
  isInterviewLocationInputVisible: true,
  isInterviewAvailabilityInputVisible: true,
  isInviteButtonVisible: true,
  isRejectButtonVisible: true,
  address: { street: "Bahnhofstrasse 1", city: "Zürich", country: "Switzerland" },
};

export const relationshipManager: RelationshipManager = {
  name: "Alex Example",
  phoneNumber: "+41 44 000 00 00",
};

// Text the mock backend puts into its generated PDFs, so tests can find it.
export const CV_TEXT = "MOCK CV PAGE";
export const INVITE_SUCCESS_MESSAGE = "Invitation sent (mock backend)";
