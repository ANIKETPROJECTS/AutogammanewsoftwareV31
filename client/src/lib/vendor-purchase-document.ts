import { createWorker } from "tesseract.js";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PurchaseDocumentDraft } from "@shared/vendor-purchase-document";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 8;
const MAX_PAGE_EDGE = 2000;

function canvasForImage(image: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(1, MAX_PAGE_EDGE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare this image for reading.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function rotateCanvas(source: HTMLCanvasElement, degrees: 90 | -90): HTMLCanvasElement {
  const rotated = document.createElement("canvas");
  rotated.width = source.height;
  rotated.height = source.width;
  const context = rotated.getContext("2d");
  if (!context) return source;
  context.translate(rotated.width / 2, rotated.height / 2);
  context.rotate((degrees * Math.PI) / 180);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return rotated;
}

async function filePages(file: File): Promise<HTMLCanvasElement[]> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`${file.name} is larger than 20 MB. Please choose a smaller file.`);
  }

  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    const pdf = await getDocument({ data: await file.arrayBuffer() }).promise;
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(`${file.name} has ${pdf.numPages} pages. Upload up to ${MAX_PDF_PAGES} pages at a time.`);
    }
    const pages: HTMLCanvasElement[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2, MAX_PAGE_EDGE / Math.max(baseViewport.width, baseViewport.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not read a PDF page.");
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      pages.push(canvas);
    }
    return pages;
  }

  const bitmap = await createImageBitmap(file);
  try {
    return [canvasForImage(bitmap, bitmap.width, bitmap.height)];
  } finally {
    bitmap.close();
  }
}

export async function readPurchaseDocuments(
  files: File[],
  onProgress?: (progress: number, label: string) => void,
): Promise<{ text: string; pagesProcessed: number }> {
  if (!files.length) throw new Error("Choose at least one PDF or image.");
  if (files.length > 5) throw new Error("Choose no more than five documents at a time.");

  const worker = await createWorker("eng", 1, {
    logger: (message) => {
      if (message.status === "recognizing text") {
        onProgress?.(Math.round(message.progress * 100), "Reading document text…");
      }
    },
  });

  const extracted: string[] = [];
  let pageCount = 0;
  try {
    for (const file of files) {
      if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type) &&
        !/\.(pdf|jpe?g|png)$/i.test(file.name)) {
        throw new Error(`${file.name} is not a supported file. Use PDF, JPG, JPEG, or PNG.`);
      }
      const pages = await filePages(file);
      for (let index = 0; index < pages.length; index += 1) {
        const page = pages[index];
        pageCount += 1;
        onProgress?.(0, `Reading ${file.name}, page ${index + 1} of ${pages.length}…`);
        let best = await worker.recognize(page, { rotateAuto: true });

        // Phone photos of landscape invoices are often saved sideways. Retry
        // both orientations only when the first pass found very little text.
        if (best.data.confidence < 42) {
          for (const degrees of [90, -90] as const) {
            const candidate = await worker.recognize(rotateCanvas(page, degrees), { rotateAuto: true });
            if (candidate.data.confidence > best.data.confidence) best = candidate;
          }
        }
        extracted.push(`--- ${file.name} · page ${index + 1} ---\n${best.data.text}`);
      }
    }
  } finally {
    await worker.terminate();
  }

  return { text: extracted.join("\n\n"), pagesProcessed: pageCount };
}
