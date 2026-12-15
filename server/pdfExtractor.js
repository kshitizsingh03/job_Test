import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);

// Configure pdfjs worker and standard font directory explicitly for Node / Vite environments
try {
  const workerPath = require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
} catch {
  // Fallback if bundler resolves worker differently
}

let STANDARD_FONT_DATA_URL;
try {
  const pkgDir = path.dirname(require.resolve('pdfjs-dist/package.json'));
  STANDARD_FONT_DATA_URL = `${pathToFileURL(path.join(pkgDir, 'standard_fonts')).href}/`;
} catch {
  STANDARD_FONT_DATA_URL = undefined;
}

export const MAX_PDF_BYTES = 2 * 1024 * 1024; // 2 MB
export const MIN_EXTRACTED_TEXT_CHARS = 200;
export const MAX_FALLBACK_PAGES = 3;
const MAX_TEXT_EXTRACT_PAGES = 5;

/**
 * Reconstructs readable lines from pdfjs text items, separating 2-column layouts
 * when items cluster into two distinct horizontal columns below an optional header.
 */
function reconstructPageText(items = [], pageWidth = 612) {
  const positioned = [];
  for (const item of items) {
    const str = typeof item?.str === 'string' ? item.str : '';
    if (!str.trim()) continue;
    const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
    const x = Number(transform[4] || 0);
    const y = Number(transform[5] || 0);
    const width = Number(item.width || 0);
    positioned.push({ str, x, y, width });
  }

  if (positioned.length === 0) return '';

  const buildLines = (list) => {
    const sorted = [...list].sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const item of sorted) {
      const lastLine = lines[lines.length - 1];
      if (!lastLine || Math.abs(lastLine.y - item.y) > 3) {
        lines.push({ y: item.y, items: [item] });
      } else {
        lastLine.items.push(item);
      }
    }
    return lines
      .map((line) => {
        line.items.sort((a, b) => a.x - b.x);
        return line.items.map((it) => it.str.trim()).filter(Boolean).join(' ');
      })
      .filter(Boolean)
      .join('\n');
  };

  // Check for a clear 2-column gutter in the body (below top ~18% header area)
  const ys = positioned.map((i) => i.y);
  const maxY = Math.max(...ys);
  const minY = Math.min(...ys);
  const headerCutoffY = maxY - (maxY - minY) * 0.18;

  const headerItems = positioned.filter((i) => i.y > headerCutoffY);
  const bodyItems = positioned.filter((i) => i.y <= headerCutoffY);

  if (bodyItems.length >= 12) {
    const gutterStart = pageWidth * 0.32;
    const gutterEnd = pageWidth * 0.62;
    let bestSplitX = null;
    let minCrossings = Infinity;

    for (let x = gutterStart; x <= gutterEnd; x += 12) {
      const crossings = bodyItems.filter((it) => it.x < x && it.x + it.width > x).length;
      if (crossings < minCrossings) {
        minCrossings = crossings;
        bestSplitX = x;
      }
    }

    if (bestSplitX !== null && minCrossings <= 1) {
      const leftItems = bodyItems.filter((it) => it.x + it.width * 0.5 < bestSplitX);
      const rightItems = bodyItems.filter((it) => it.x + it.width * 0.5 >= bestSplitX);
      if (leftItems.length >= 4 && rightItems.length >= 4) {
        return [buildLines(headerItems), buildLines(leftItems), buildLines(rightItems)]
          .filter(Boolean)
          .join('\n\n');
      }
    }
  }

  return buildLines(positioned);
}

function isPasswordError(err) {
  if (!err) return false;
  if (err.name === 'PasswordException') return true;
  if (
    err.code === pdfjsLib.PasswordResponses?.NEED_PASSWORD ||
    err.code === pdfjsLib.PasswordResponses?.INCORRECT_PASSWORD
  ) {
    return true;
  }
  return /password/i.test(String(err.message || ''));
}

/**
 * Step 1 of PDF import: validates buffer and extracts text via pdfjs-dist without writing to disk.
 * Never logs file contents or personal data.
 */
export async function extractTextFromPdfBuffer(buffer, { mimeType = '', fileName = '' } = {}) {
  const fileSizeBytes = Buffer.isBuffer(buffer) ? buffer.length : 0;

  if (!Buffer.isBuffer(buffer) || fileSizeBytes === 0) {
    console.warn('[PDF Import] Validation failed:', {
      step: 'validation',
      reason: 'empty',
      fileSizeBytes,
      mimeType,
    });
    return { ok: false, status: 400, reason: 'empty', shouldFallback: false, error: 'Uploaded file is empty.' };
  }

  if (fileSizeBytes > MAX_PDF_BYTES) {
    console.warn('[PDF Import] Validation failed:', {
      step: 'validation',
      reason: 'too_large',
      fileSizeBytes,
      mimeType,
    });
    return {
      ok: false,
      status: 413,
      reason: 'too_large',
      shouldFallback: false,
      error: 'File too large. Maximum PDF size is 2 MB.',
    };
  }

  const lowerMime = String(mimeType || '').toLowerCase();
  const lowerName = String(fileName || '').toLowerCase();
  const mimeLooksValid =
    !lowerMime ||
    lowerMime.includes('pdf') ||
    (lowerMime === 'application/octet-stream' && lowerName.endsWith('.pdf'));

  if (!mimeLooksValid) {
    console.warn('[PDF Import] Validation failed:', {
      step: 'validation',
      reason: 'not_pdf_mime',
      fileSizeBytes,
      mimeType,
    });
    return {
      ok: false,
      status: 400,
      reason: 'not_pdf',
      shouldFallback: false,
      error: 'Not a PDF. Please upload a valid .pdf file.',
    };
  }

  // Verify %PDF- magic bytes within the first 1024 bytes
  const header = buffer.subarray(0, Math.min(1024, fileSizeBytes)).toString('latin1');
  if (!header.includes('%PDF-')) {
    console.warn('[PDF Import] Validation failed:', {
      step: 'validation',
      reason: 'missing_pdf_magic_bytes',
      fileSizeBytes,
      mimeType,
    });
    return {
      ok: false,
      status: 400,
      reason: 'not_pdf',
      shouldFallback: false,
      error: 'Not a PDF. Please upload a valid .pdf file.',
    };
  }

  let loadingTask;
  try {
    const data = new Uint8Array(buffer);
    loadingTask = pdfjsLib.getDocument({
      data,
      useSystemFonts: true,
      disableFontFace: true,
      standardFontDataUrl: STANDARD_FONT_DATA_URL,
      verbosity: 0,
    });

    const pdf = await loadingTask.promise;
    const totalPages = pdf.numPages || 0;
    const maxPages = Math.min(totalPages, MAX_TEXT_EXTRACT_PAGES);
    const pageTexts = [];
    const linkSet = new Set();

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const pageText = reconstructPageText(content.items || [], viewport?.width || 612);
      if (pageText) {
        pageTexts.push(pageText);
      }

      const annotations = await page.getAnnotations().catch(() => []);
      for (const annot of annotations) {
        const rawUrl = String(annot?.url || annot?.unsafeUrl || '').trim();
        if (/^(https?:\/\/|mailto:)/i.test(rawUrl)) {
          linkSet.add(rawUrl);
        }
      }

      page.cleanup?.();
    }

    const extractedLinks = Array.from(linkSet);
    let extracted = pageTexts
      .join('\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (extractedLinks.length > 0 && extracted.length > 0) {
      extracted = `${extracted}\n\nExtracted Hyperlinks:\n${extractedLinks.join('\n')}`;
    }

    console.info('[PDF Import] Step 1 text extraction:', {
      step: 'text_extraction',
      fileSizeBytes,
      mimeType: mimeType || 'unknown',
      pages: totalPages,
      extractedTextLength: extracted.length,
      extractedLinksCount: extractedLinks.length,
    });

    if (extracted.length < MIN_EXTRACTED_TEXT_CHARS) {
      return {
        ok: false,
        status: 422,
        reason: 'too_short',
        pages: totalPages,
        extractedLength: extracted.length,
        links: extractedLinks,
        shouldFallback: true,
        error: "Couldn't read text, try another file.",
      };
    }

    return {
      ok: true,
      text: extracted,
      pages: totalPages,
      extractedLength: extracted.length,
      links: extractedLinks,
      shouldFallback: false,
    };
  } catch (err) {
    if (isPasswordError(err)) {
      console.warn('[PDF Import] Password-protected PDF rejected:', {
        step: 'text_extraction',
        fileSizeBytes,
        mimeType: mimeType || 'unknown',
        errorName: err?.name,
        errorCode: err?.code,
      });
      return {
        ok: false,
        status: 422,
        reason: 'password_protected',
        shouldFallback: false,
        error: 'Password-protected PDF. Please remove the password and upload again.',
      };
    }

    console.error('[PDF Import] Step 1 pdfjs extraction error:', {
      step: 'text_extraction',
      fileSizeBytes,
      mimeType: mimeType || 'unknown',
      errorName: err?.name,
      errorCode: err?.code,
      errorMessage: err?.message || String(err),
    });

    return {
      ok: false,
      status: 422,
      reason: 'extraction_error',
      pages: null,
      extractedLength: 0,
      shouldFallback: true,
      error: "Couldn't read text, try another file.",
    };
  } finally {
    if (loadingTask) {
      loadingTask.destroy().catch(() => {});
    }
  }
}
