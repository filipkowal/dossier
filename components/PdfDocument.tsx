"use client";
import React, { useState, useEffect } from "react";
import { Document, Page } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import { pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";

interface PdfDocumentProps {
  fileUrl: string;
  parentWidth?: number;
}

// Bundle the worker and serve it from our own origin (no third-party CDN, CSP-friendly).
// Must stay in this module, next to <Document>, per react-pdf's docs.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

// Static pdf.js runtime assets (JBIG2/CCITT/OpenJPEG/QCMS WASM decoders, CMaps,
// standard fonts and ICC profiles), copied from pdfjs-dist into public/pdfjs/.
// Defined at module scope so the object identity stays stable across renders.
const pdfOptions = {
  cMapUrl: "/pdfjs/cmaps/",
  iccUrl: "/pdfjs/iccs/",
  standardFontDataUrl: "/pdfjs/standard_fonts/",
  wasmUrl: "/pdfjs/wasm/",
};

const PdfDocument: React.FC<PdfDocumentProps> = ({ fileUrl, parentWidth }) => {
  const [numPages, setNumPages] = useState(0);
  const [fileContent, setFileContent] = useState<Blob | null>(null);

  useEffect(() => {
    async function fetchPdf() {
      try {
        const res = await fetch(fileUrl, { credentials: "include" });

        if (!res.ok) {
          throw new Error(`HTTP ERROR! ${fileUrl} status: ${res.status}`);
        }

        const blob = await res.blob();
        setFileContent(blob);
      } catch (error) {}
    }

    fetchPdf();
  }, [fileUrl]);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };

  if (!fileContent) {
    return null;
  }

  return (
    <Document
      file={fileContent}
      options={pdfOptions}
      // react-pdf v11 enables Suspense by default; keep the inline loading/error behaviour instead of throwing to the route's error boundary
      suspense={false}
      onLoadError={(error) => {}}
      onLoadSuccess={onDocumentLoadSuccess}
      className={"flex flex-col items-center justify-center"}
      // workaround for sendWithPromise issue  https://github.com/wojtekmaj/react-pdf/issues/974#issuecomment-3306589769
      key={`${fileUrl}-${numPages}`}
    >
      {Array.from(new Array(numPages), (el, index) => (
        <Page
          key={`page_${index + 1}`}
          pageNumber={index + 1}
          width={parentWidth && parentWidth < 1000 ? parentWidth : 1000}
        />
      ))}
    </Document>
  );
};

export default PdfDocument;
