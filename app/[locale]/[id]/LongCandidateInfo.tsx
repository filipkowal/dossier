import { Candidate, Dictionary } from "@/utils";
import sanitizeHtml from "sanitize-html";

export default function LongCandidateInfo({
  candidate,
  dict,
}: {
  candidate: Candidate;
  dict: Dictionary["candidate"];
}) {
  return (
    <>
      <Section
        dict={dict}
        content={candidate.interviewSummary}
        name="interviewSummary"
      />
      <Section
        dict={dict}
        content={candidate.reasonForChange}
        name="reasonForChange"
      />
    </>
  );
}

function Section({
  dict,
  content,
  name,
}: {
  dict: Dictionary["candidate"];
  content?: string;
  name: "reasonForChange" | "interviewSummary" | "educationSummary";
}) {
  if (!content) return null;

  return (
    <>
      <h2 className="text-xl font-title mb-4 mt-8 sm:my-8">{dict[name]}</h2>
      <div
        // Backend rich text: sanitize on the server (default allowlist strips scripts,
        // event handlers, javascript: URLs, iframes and inline styles).
        dangerouslySetInnerHTML={{
          __html: sanitizeHtml(content),
        }}
        className="[&>ul]:my-2 [&>ol]:my-2"
      ></div>
    </>
  );
}
