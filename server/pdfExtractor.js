import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export const MAX_PDF_BYTES = 2 * 1024 * 1024; // 2 MB
const MIN_READABLE_TEXT_CHARS = 60;

/**
 * Extracts plain text from an in-memory PDF Buffer without writing anything to disk.
 * Rejects invalid/oversized files and flags scanned/image-only PDFs.
 */
export async function extractTextFromPdfBuffer(buffer, mimeType = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { ok: false, status: 400, error: 'Uploaded file is empty.' };
  }

  if (buffer.length > MAX_PDF_BYTES) {
    return { ok: false, status: 413, error: 'PDF file must be 2 MB or smaller.' };
  }

  if (mimeType && !mimeType.toLowerCase().includes('pdf')) {
    return { ok: false, status: 400, error: 'Only PDF files are supported.' };
  }

  // Verify %PDF- magic bytes
  const header = buffer.subarray(0, 8).toString('latin1');
  if (!header.includes('%PDF-')) {
    return { ok: false, status: 400, error: 'Invalid PDF file. Please upload a real PDF.' };
  }

  let loadingTask;
  try {
    const data = new Uint8Array(buffer);
    loadingTask = pdfjsLib.getDocument({
      data,
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });

    const pdf = await loadingTask.promise;
    const totalPages = pdf.numPages || 0;
    const maxPages = Math.min(totalPages, 5);
    const pageTexts = [];

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const strings = (content.items || [])
        .map((item) => (typeof item.str === 'string' ? item.str : ''))
        .filter(Boolean);
      pageTexts.push(strings.join(' '));
      page.cleanup?.();
    }

    const extracted = pageTexts
      .join('\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (extracted.length < MIN_READABLE_TEXT_CHARS) {
      return {
        ok: false,
        status: 422,
        error: "We couldn't read this PDF. Please fill the form manually.",
      };
    }

    return { ok: true, text: extracted, pages: totalPages };
  } catch {
    return {
      ok: false,
      status: 422,
      error: "We couldn't read this PDF. Please fill the form manually.",
    };
  } finally {
    if (loadingTask) {
      loadingTask.destroy().catch(() => {});
    }
  }
}
