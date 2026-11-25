import { CopyButton } from "@/components";
import { Candidate, Dictionary } from "@/utils";
import Image from "next/image";
import Link from "next/link";
import LinkedInIcon from "@/public/linkedin.png";
import ShareIcon from "@/public/share.png";

export default function ContactDetails({
  candidate,
  dict,
}: {
  candidate: Candidate;
  dict: Dictionary;
}) {
  return (
    <>
      <h2 className="text-xl font-title mb-4 sm:mb-8">
        {dict.candidate.contactDetails}
      </h2>
      <div className="flex flex-col leading-7 gap-8 xl:w-76">
        <div>
          {candidate?.phoneNumber ? <p>{candidate.phoneNumber}</p> : ""}
          {candidate.email ? (
            <div className="flex gap-2">
              <p className="overflow-hidden text-ellipsis">{candidate.email}</p>
              <CopyButton value={candidate.email} dict={dict.toastMessages} />
            </div>
          ) : (
            ""
          )}

          {candidate.linkedIn && /^https?:\/\//i.test(candidate.linkedIn) && (
            <Link
              href={candidate.linkedIn}
              target="_blank"
              rel="noopener noreferrer"
              className="block whitespace-nowrap overflow-hidden text-ellipsis max-w-full"
            >
              <Image
                alt="linked-in"
                src={LinkedInIcon}
                className="inline mb-[0.3rem]"
                width={18}
              />{" "}
              {candidate.linkedIn?.replace(/\/$/, "").slice(27)}
              <Image
                alt="open-linkedin"
                src={ShareIcon}
                className="inline mb-[0.3rem] ml-2"
                width={20}
              />
            </Link>
          )}
        </div>

        <div>
          {candidate?.birthDate ? (
            <p className="whitespace-nowrap">
              {candidate.birthDate + " "}
              {candidate?.candidateAge
                ? "(" + candidate.candidateAge + ")"
                : ""}
            </p>
          ) : (
            ""
          )}

          {candidate?.address?.street ? (
            <p className="overflow-hidden text-ellipsis">
              {candidate.address?.street || ""}
            </p>
          ) : (
            ""
          )}
          {candidate?.address?.zip || candidate?.address?.city ? (
            <p className="overflow-hidden text-ellipsis">
              {(candidate.address?.zip ? candidate.address?.zip + " " : "") +
                (candidate?.address?.city || "")}
            </p>
          ) : (
            ""
          )}
          {candidate?.address?.country ? (
            <p>{candidate.address?.country || ""}</p>
          ) : (
            ""
          )}
        </div>
      </div>
    </>
  );
}
