// A PDF's pages as page photos, made in the browser: pdf.js draws each page
// on a canvas at the size of a page's copy, and it goes up through the same
// upload as a photo (./page-upload.tsx), as its copies (./page-copies.ts).
// Nothing about PDFs reaches the server. pdf.js (and its worker) loads only
// when a PDF is picked.
import type * as PdfJs from 'pdfjs-dist';

import { PAGE_COPY } from '~/lib/photos';

let library: Promise<typeof PdfJs> | undefined;

// Loaded once, on the first PDF: the library and its worker's URL. Never
// on the server, whose build leaves both out (the Worker would otherwise
// ship pdf.js's 1.3 MB worker as a module of its own).
function pdfjs() {
  if (import.meta.env.SSR) return Promise.reject(new Error('PDFs are read in the browser.'));
  library ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  });
  return library;
}

/** A SHA-256 as hex, as the upload names a photo. */
export async function sha256(data: BufferSource) {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A PDF opened for its pages. */
export interface PdfPages {
  /** How many pages it has. */
  count: number;
  /**
   * What page `page` (from 1) is uploaded as: the same for the same PDF
   * whenever it is added, so an upload added again skips the pages that
   * went up already, as it does photos.
   */
  hash: (page: number) => Promise<string>;
  /** Page `page` (from 1), drawn on a canvas as large as a page's copy; the caller lets go of it. */
  draw: (page: number) => Promise<HTMLCanvasElement>;
  /** Lets go of the PDF (and pdf.js's copy of it). */
  close: () => void;
}

/** Whether a picked file is a PDF. */
export const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

/** Opens a PDF for its pages; rejects one pdf.js can't read (broken, or locked by a password). */
export async function openPdf(file: File): Promise<PdfPages> {
  const lib = await pdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  // Before pdf.js takes the bytes: it hands them to its worker.
  const fileHash = await sha256(data);
  const task = lib.getDocument({ data });
  const doc = await task.promise;
  return {
    count: doc.numPages,
    hash: (page) => sha256(new TextEncoder().encode(`${fileHash}:${page}`)),
    async draw(page) {
      const proxy = await doc.getPage(page);
      const natural = proxy.getViewport({ scale: 1 });
      const viewport = proxy.getViewport({
        scale: PAGE_COPY.size / Math.max(natural.width, natural.height),
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      try {
        await proxy.render({ canvas, viewport }).promise;
        return canvas;
      } catch (error) {
        canvas.width = canvas.height = 0;
        throw error;
      } finally {
        proxy.cleanup();
      }
    },
    close: () => void task.destroy(),
  };
}
