import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import type { ImageAttachment, SourceAttachment } from '../types/chat';
import { generateId } from '../utils/id';

// Configure pdf.js worker 100% locally via Vite ?url asset bundling — NEVER a CDN!
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const TEXT_EXTENSIONS = ['.txt', '.md', '.csv', '.json', '.xml', '.html', '.log'];
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'];

export function isSupportedSourceFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf') || lower.endsWith('.docx')) return true;
  if (TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  if (file.type.startsWith('text/')) return true;
  return false;
}

export function isSupportedImageFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (file.type.startsWith('image/')) return true;
  return IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export async function parseSourceFile(file: File): Promise<SourceAttachment> {
  const lower = file.name.toLowerCase();
  let extractedText = '';
  let pageCount: number | undefined;

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdf = await loadingTask.promise;
    pageCount = pdf.numPages;
    const pages: string[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (pageText) {
        pages.push(`--- Seite ${i} ---\n${pageText}`);
      }
    }
    extractedText = pages.join('\n\n');
  } else if (
    lower.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    extractedText = result.value.trim();
  } else {
    extractedText = (await file.text()).trim();
  }

  return {
    id: generateId('src'),
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    extractedText,
    charCount: extractedText.length,
    pageCount,
  };
}

export function readImageAsAttachment(file: File): Promise<ImageAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      resolve({
        id: generateId('img'),
        name: file.name,
        mimeType: file.type || 'image/png',
        size: file.size,
        dataUrl,
        base64,
      });
    };
    reader.onerror = () => reject(new Error(`Bild „${file.name}“ konnte nicht gelesen werden.`));
    reader.readAsDataURL(file);
  });
}
