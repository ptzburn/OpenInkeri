// A page photo's two copies made in the browser: the page, at most
// PAGE_COPY.size px on its long side, and its THUMB_COPY.size px thumbnail,
// as WebP, which is all the upload sends (./page-upload.tsx); the server
// only checks and stores them (src/server/page-photos.ts). That is a tenth
// of the bytes of an original, and no Cloudflare Images transformation,
// whose free allowance would run out within a few thousand pages. Drawing
// on a canvas also leaves out the photo's metadata (a phone's GPS).
//
// A browser that can't (one that can't decode the photo, like a HEIC
// outside Safari, or can't write WebP, like Safari) sends the original
// instead, and the server has Cloudflare Images make the copies, as before.
import { PAGE_COPY, THUMB_COPY } from '~/lib/photos';

/** The two copies of a page photo, made here. */
export interface PageCopies {
  page: Blob;
  thumb: Blob;
}

/** What one page's upload sends: its copies, or the original for the server to copy. */
export type PageBody = { copies: PageCopies } | { original: Blob };

// `image` drawn at most `size` px on its long side (never larger than it is).
function drawn(image: CanvasImageSource, width: number, height: number, size: number) {
  const scale = Math.min(1, size / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// The canvas as `type`, or null where the browser writes another type (a
// browser that can't write WebP hands back a PNG).
const encoded = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) =>
    canvas.toBlob((blob) => resolve(blob?.type === type ? blob : null), type, quality / 100),
  );

// A canvas holds its pixels (~25 MB at 2500 px) until it is collected.
const release = (canvas: HTMLCanvasElement) => (canvas.width = canvas.height = 0);

/** The copies of `image` (`width` by `height`), or null where this browser can't write WebP. */
async function copiesOf(
  image: CanvasImageSource,
  width: number,
  height: number,
): Promise<PageCopies | null> {
  const page = drawn(image, width, height, PAGE_COPY.size);
  const thumb = drawn(page, page.width, page.height, THUMB_COPY.size);
  try {
    const [pageWebp, thumbWebp] = await Promise.all([
      encoded(page, 'image/webp', PAGE_COPY.quality),
      encoded(thumb, 'image/webp', THUMB_COPY.quality),
    ]);
    return pageWebp && thumbWebp ? { page: pageWebp, thumb: thumbWebp } : null;
  } finally {
    release(page);
    release(thumb);
  }
}

/** What a photo's upload sends: its copies made here, or else the photo itself. */
export async function photoBody(file: File): Promise<PageBody> {
  if (typeof createImageBitmap !== 'function') return { original: file };
  // Turned upright by its EXIF orientation, as the server would.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(
    () => null,
  );
  if (!bitmap) return { original: file };
  try {
    const copies = await copiesOf(bitmap, bitmap.width, bitmap.height);
    return copies ? { copies } : { original: file };
  } finally {
    bitmap.close();
  }
}

/**
 * What a drawn page's upload sends (a PDF's page, ./pdf-pages.ts): its
 * copies, or else a JPEG of it for the server to copy. Lets go of the
 * canvas.
 */
export async function canvasBody(canvas: HTMLCanvasElement): Promise<PageBody> {
  try {
    const copies = await copiesOf(canvas, canvas.width, canvas.height);
    if (copies) return { copies };
    const jpeg = await encoded(canvas, 'image/jpeg', 92);
    if (!jpeg) throw new Error('The page could not be drawn.');
    return { original: jpeg };
  } finally {
    release(canvas);
  }
}
