"use client";

import { useId, useState } from "react";

export default function Tooltip({
  children,
  content,
  ariaLabel,
}: {
  children: React.ReactNode;
  content: string;
  ariaLabel: string;
}) {
  const [isVisible, setIsVisible] = useState(false);
  const tooltipId = useId();

  return (
    <span className="relative inline-block">
      <span
        onMouseEnter={() => setIsVisible(true)}
        onMouseLeave={() => setIsVisible(false)}
        onFocus={() => setIsVisible(true)}
        onBlur={() => setIsVisible(false)}
        aria-describedby={isVisible ? tooltipId : undefined}
      >
        {children}
      </span>

      <div
        id={tooltipId}
        role="tooltip"
        className={`absolute left-1/2 -translate-x-1/2 bg-white text-digitalent-blue p-4 transition-all duration-300 ${
          isVisible
            ? "opacity-100 z-10 pointer-events-auto"
            : "opacity-0 -z-10 pointer-events-none"
        }`}
        style={{ top: "calc(100% + 24px)" }}
        aria-label={ariaLabel}
      >
        <div className="relative">
          <div
            style={{
              whiteSpace: "normal",
              overflowWrap: "break-word",
              wordWrap: "break-word",
              width: "max-content",
              maxWidth: "10rem",
            }}
          >
            {content}
          </div>

          {/* arrow */}
          <div
            className="absolute top-[-24px] left-1/2 -translate-x-1/2"
            style={{
              width: "0",
              height: "0",
              border: "solid",
              borderWidth: "0 10px 10px 10px",
              borderColor: "transparent transparent white transparent",
            }}
          />
        </div>
      </div>
    </span>
  );
}
