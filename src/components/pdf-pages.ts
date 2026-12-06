// A PDF's pages as page photos, made in the browser: pdf.js draws each page
// on a canvas at the size the server keeps a page's copy (src/server/
// page-photos.ts), and it goes up as a JPEG through the same upload as a
// photo (./page-upload.tsx). Nothing about PDFs reaches the server. pdf.js
// (and its worker) loads only when a PDF is picked.
import type * as PdfJs from 'pdfjs-dist';

/** The long side a page is drawn at, in pixels: the server's copy is at most this. */
const LONG_SIDE = 2500;
/** The JPEG's quality: the server makes its own WebP copy of it. */
const QUALITY = 0.92;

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
  /** Page `page` (from 1), drawn as a JPEG. */
  render: (page: number) => Promise<Blob>;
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
    async render(page) {
      const proxy = await doc.getPage(page);
      const natural = proxy.getViewport({ scale: 1 });
      const viewport = proxy.getViewport({
        scale: LONG_SIDE / Math.max(natural.width, natural.height),
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      try {
        await proxy.render({ canvas, viewport }).promise;
        return await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error('The page could not be drawn.'))),
            'image/jpeg',
            QUALITY,
          ),
        );
      } finally {
        proxy.cleanup();
        // A canvas this size holds ~25 MB until it is collected.
        canvas.width = canvas.height = 0;
      }
    },
    close: () => void task.destroy(),
  };
}
