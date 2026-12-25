import type {
  BlockWidth,
  HeaderStyle,
  ImageAlignment,
  ImageSize,
  InfoBoxVariant,
  LineSpacing,
  TextAlign,
  VerticalAlign,
  WorksheetBlock,
  WorksheetDocument,
  WritingStyle,
} from '../types/worksheet';
import { generateId } from './id';

export const WORKSHEET_OPEN_TAG = '<WORKSHEET_JSON>';
export const WORKSHEET_CLOSE_TAG = '</WORKSHEET_JSON>';

export interface SplitStreamResult {
  visibleText: string;
  hasOpenTag: boolean;
  isComplete: boolean;
  rawJson: string | null;
}

/**
 * Extracts user-visible assistant text and any <WORKSHEET_JSON>...</WORKSHEET_JSON> payload
 * robustly during streaming and after completion.
 */
export function splitWorksheetPayload(fullText: string): SplitStreamResult {
  const openIdx = fullText.indexOf(WORKSHEET_OPEN_TAG);
  if (openIdx === -1) {
    // Also detect partial trailing opening tag so we don't flash "<WORKSHEET_" to the user
    const partialMatch = fullText.match(/<WORKSHEET(?:_J(?:S(?:O(?:N)?)?)?)?$/);
    if (partialMatch && partialMatch.index !== undefined) {
      return {
        visibleText: fullText.slice(0, partialMatch.index).trimEnd(),
        hasOpenTag: false,
        isComplete: false,
        rawJson: null,
      };
    }
    return {
      visibleText: fullText,
      hasOpenTag: false,
      isComplete: false,
      rawJson: null,
    };
  }

  const before = fullText.slice(0, openIdx).trimEnd();
  const afterOpen = fullText.slice(openIdx + WORKSHEET_OPEN_TAG.length);
  const closeIdx = afterOpen.indexOf(WORKSHEET_CLOSE_TAG);

  if (closeIdx === -1) {
    return {
      visibleText: before,
      hasOpenTag: true,
      isComplete: false,
      rawJson: afterOpen,
    };
  }

  const rawJson = afterOpen.slice(0, closeIdx).trim();
  const after = afterOpen.slice(closeIdx + WORKSHEET_CLOSE_TAG.length).trim();
  const visibleText = [before, after].filter(Boolean).join('\n\n').trim();

  return {
    visibleText,
    hasOpenTag: true,
    isComplete: true,
    rawJson,
  };
}

/** Cleans common formatting quirks produced by smaller local Ollama models */
function cleanJsonString(raw: string): string {
  let cleaned = raw.trim();

  // Strip surrounding ```json ... ``` fences
  cleaned = cleaned.replace(/^```(?:json|JSON)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // Extract outermost JSON object if stray text slipped inside tags
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  // Remove single-line // comments outside strings carefully
  cleaned = cleaned.replace(/^\s*\/\/.*$/gm, '');

  // Remove trailing commas before } or ]
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');

  return cleaned;
}

function normalizeWidth(w: unknown): BlockWidth {
  return w === 'half' ? 'half' : 'full';
}

function extractBaseStyles(obj: Record<string, unknown>, prev?: WorksheetBlock) {
  const ta = obj.textAlign ?? prev?.textAlign;
  const textAlign: TextAlign | undefined =
    ta === 'left' || ta === 'center' || ta === 'right' || ta === 'justify' ? ta : undefined;
  const va = obj.verticalAlign ?? prev?.verticalAlign;
  const verticalAlign: VerticalAlign | undefined =
    va === 'top' || va === 'middle' || va === 'bottom' ? va : undefined;
  const ls = Number(obj.lineSpacing ?? prev?.lineSpacing);
  const lineSpacing: LineSpacing | undefined =
    ls === 1 || ls === 1.25 || ls === 1.5 || ls === 2 ? ls : undefined;
  const minHeightPx =
    typeof obj.minHeightPx === 'number' && obj.minHeightPx > 0
      ? obj.minHeightPx
      : prev?.minHeightPx;
  const fontSizePx =
    typeof obj.fontSizePx === 'number' && obj.fontSizePx >= 8 && obj.fontSizePx <= 48
      ? obj.fontSizePx
      : prev?.fontSizePx;
  const textColor =
    typeof obj.textColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.textColor)
      ? obj.textColor
      : prev?.textColor;
  const bgColor =
    typeof obj.bgColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.bgColor)
      ? obj.bgColor
      : prev?.bgColor;

  return {
    ...(minHeightPx ? { minHeightPx } : {}),
    ...(textAlign ? { textAlign } : {}),
    ...(verticalAlign ? { verticalAlign } : {}),
    ...(lineSpacing ? { lineSpacing } : {}),
    ...(fontSizePx ? { fontSizePx } : {}),
    ...(textColor ? { textColor } : {}),
    ...(bgColor ? { bgColor } : {}),
  };
}

function normalizeBlock(
  raw: unknown,
  existingImages: Map<string, string>,
  existingBlocksById: Map<string, WorksheetBlock>
): WorksheetBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : generateId('blk');
  const prevBlock = existingBlocksById.get(id);
  const width = obj.width ? normalizeWidth(obj.width) : (prevBlock?.width ?? 'full');
  const baseStyles = extractBaseStyles(obj, prevBlock);
  const type = typeof obj.type === 'string' ? obj.type.trim().toLowerCase() : '';

  switch (type) {
    case 'heading': {
      const levelRaw = Number(obj.level);
      const level: 1 | 2 | 3 = levelRaw === 1 ? 1 : levelRaw === 3 ? 3 : 2;
      return {
        id,
        width,
        ...baseStyles,
        type: 'heading',
        level,
        text: String(obj.text ?? obj.title ?? 'Überschrift'),
        badge:
          obj.badge !== undefined && obj.badge !== null && String(obj.badge).trim() !== ''
            ? String(obj.badge).trim()
            : undefined,
      };
    }

    case 'info_box': {
      const v = String(obj.variant ?? 'hinweis').toLowerCase();
      const variant: InfoBoxVariant =
        v === 'regel' || v === 'wortschatz' || v === 'warnung' ? v : 'hinweis';
      return {
        id,
        width,
        ...baseStyles,
        type: 'info_box',
        variant,
        title: String(obj.title ?? (variant === 'regel' ? 'Merksatz' : 'Hinweis')),
        content: String(obj.content ?? obj.text ?? ''),
      };
    }

    case 'text': {
      return {
        id,
        width,
        ...baseStyles,
        type: 'text',
        content: String(obj.content ?? obj.text ?? ''),
      };
    }

    case 'fill_in_the_blank': {
      return {
        id,
        width,
        ...baseStyles,
        type: 'fill_in_the_blank',
        instruction: obj.instruction ? String(obj.instruction) : undefined,
        text: String(obj.text ?? obj.content ?? ''),
        showWordBank: obj.showWordBank !== false,
      };
    }

    case 'multiple_choice': {
      const rawOptions = Array.isArray(obj.options) ? obj.options : [];
      const options = rawOptions.map((opt, idx) => {
        if (typeof opt === 'string') {
          return { id: generateId('opt'), text: opt, isCorrect: idx === 0 };
        }
        const o = opt as Record<string, unknown>;
        return {
          id: typeof o.id === 'string' && o.id ? o.id : generateId('opt'),
          text: String(o.text ?? o.label ?? `Option ${idx + 1}`),
          isCorrect: Boolean(o.isCorrect ?? o.correct),
        };
      });
      return {
        id,
        width,
        ...baseStyles,
        type: 'multiple_choice',
        question: String(obj.question ?? obj.text ?? 'Frage'),
        multiSelect: Boolean(obj.multiSelect),
        options,
      };
    }

    case 'matching': {
      const rawPairs = Array.isArray(obj.pairs) ? obj.pairs : [];
      const pairs = rawPairs.map((pair) => {
        const p = pair as Record<string, unknown>;
        return {
          id: typeof p.id === 'string' && p.id ? p.id : generateId('pair'),
          left: String(p.left ?? p.term ?? ''),
          right: String(p.right ?? p.match ?? p.definition ?? ''),
        };
      });
      return {
        id,
        width,
        ...baseStyles,
        type: 'matching',
        instruction: obj.instruction ? String(obj.instruction) : undefined,
        pairs,
      };
    }

    case 'writing_lines': {
      const s = String(obj.style ?? 'lines').toLowerCase();
      const style: WritingStyle = s === 'grid' || s === 'blank' ? s : 'lines';
      const lineCount = Math.max(1, Math.min(28, Number(obj.lineCount) || 4));
      return {
        id,
        width,
        ...baseStyles,
        type: 'writing_lines',
        instruction: String(obj.instruction ?? obj.prompt ?? 'Bearbeite die Aufgabe:'),
        style,
        lineCount,
        sampleSolution: obj.sampleSolution ? String(obj.sampleSolution) : undefined,
      };
    }

    case 'table': {
      const rawRows = Array.isArray(obj.rows) ? obj.rows : [['Spalte A', 'Spalte B'], ['', '']];
      const rows = rawRows.map((row) =>
        Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : [String(row ?? '')]
      );
      const prevTable = prevBlock?.type === 'table' ? prevBlock : undefined;
      const cellPaddingY =
        typeof obj.cellPaddingY === 'number'
          ? Math.max(2, Math.min(48, obj.cellPaddingY))
          : prevTable?.cellPaddingY;
      const cellStyles =
        obj.cellStyles && typeof obj.cellStyles === 'object'
          ? (obj.cellStyles as Record<string, never>)
          : prevTable?.cellStyles;
      return {
        id,
        width,
        ...baseStyles,
        type: 'table',
        hasHeaderRow: obj.hasHeaderRow !== false,
        rows: rows.length > 0 ? rows : [['', '']],
        ...(cellPaddingY !== undefined ? { cellPaddingY } : {}),
        ...(cellStyles ? { cellStyles } : {}),
      };
    }

    case 'image': {
      let src = String(obj.src ?? '');
      if (src === '[BILD_LOKAL_GESPEICHERT]' && existingImages.has(id)) {
        src = existingImages.get(id) ?? '';
      }
      if (!src || src === '[BILD_LOKAL_GESPEICHERT]') {
        return null;
      }
      // Security: only allow local data/blob/relative URLs, block external image hosts
      if (!src.startsWith('data:image/') && !src.startsWith('blob:') && !src.startsWith('/')) {
        return null;
      }
      const prevImg = prevBlock?.type === 'image' ? prevBlock : undefined;
      const sizeRaw = Number(obj.size);
      const size: ImageSize =
        Number.isFinite(sizeRaw) && sizeRaw >= 15 && sizeRaw <= 100
          ? Math.round(sizeRaw)
          : prevImg?.size ?? 75;
      const alignRaw = String(obj.alignment ?? prevImg?.alignment ?? 'center');
      const alignment: ImageAlignment =
        alignRaw === 'left' || alignRaw === 'right' ? alignRaw : 'center';
      const wrapRaw = String(obj.wrapMode ?? prevImg?.wrapMode ?? 'block');
      const wrapMode =
        wrapRaw === 'float-left' || wrapRaw === 'float-right' ? wrapRaw : 'block';
      return {
        id,
        width,
        ...baseStyles,
        type: 'image',
        src,
        alt: String(obj.alt ?? 'Abbildung'),
        caption: obj.caption ? String(obj.caption) : undefined,
        size,
        alignment,
        wrapMode,
        border: obj.border !== undefined ? Boolean(obj.border) : (prevImg?.border ?? true),
      };
    }

    case 'divider': {
      return {
        id,
        width: 'full',
        type: 'divider',
        pageBreak: Boolean(obj.pageBreak),
        label: obj.label ? String(obj.label) : undefined,
      };
    }

    default: {
      // Fallback: if the model sent a generic block with text/content, keep it as text block
      if (typeof obj.content === 'string' || typeof obj.text === 'string') {
        return {
          id,
          width,
          ...baseStyles,
          type: 'text',
          content: String(obj.content ?? obj.text ?? ''),
        };
      }
      return null;
    }
  }
}

export interface ParseWorksheetResult {
  document?: WorksheetDocument;
  error?: string;
}

export function parseWorksheetJson(
  raw: string,
  previousWorksheet?: WorksheetDocument | null
): ParseWorksheetResult {
  const cleaned = cleanJsonString(raw);
  if (!cleaned) {
    return { error: 'Das Modell hat einen leeren <WORKSHEET_JSON>-Block zurückgegeben.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unbekannter JSON-Syntaxfehler';
    return {
      error: `Das generierte Arbeitsblatt-JSON konnte nicht gelesen werden (${message}). Tipp: Größere Modelle wie Qwen 2.5 (14B+), Gemma 3 oder Llama 3.1 liefern zuverlässigeres JSON.`,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { error: 'Das Arbeitsblatt-JSON hat kein gültiges Objektformat.' };
  }

  const obj = parsed as Record<string, unknown>;
  const existingImages = new Map<string, string>();
  const existingBlocksById = new Map<string, WorksheetBlock>();
  if (previousWorksheet) {
    for (const blk of previousWorksheet.blocks) {
      existingBlocksById.set(blk.id, blk);
      if (blk.type === 'image') {
        existingImages.set(blk.id, blk.src);
      }
    }
  }

  const rawHeader = (obj.headerStyle && typeof obj.headerStyle === 'object'
    ? obj.headerStyle
    : {}) as Record<string, unknown>;

  const headerStyle: HeaderStyle = {
    showName:
      rawHeader.showName !== undefined
        ? rawHeader.showName !== false
        : (previousWorksheet?.headerStyle.showName ?? true),
    showDate:
      rawHeader.showDate !== undefined
        ? rawHeader.showDate !== false
        : (previousWorksheet?.headerStyle.showDate ?? true),
    showClass:
      rawHeader.showClass !== undefined
        ? rawHeader.showClass !== false
        : (previousWorksheet?.headerStyle.showClass ?? true),
    showScore:
      rawHeader.showScore !== undefined
        ? Boolean(rawHeader.showScore)
        : (previousWorksheet?.headerStyle.showScore ?? false),
    maxScore: rawHeader.maxScore
      ? Number(rawHeader.maxScore)
      : previousWorksheet?.headerStyle.maxScore,
  };

  const rawBlocks = Array.isArray(obj.blocks) ? obj.blocks : [];
  const blocks: WorksheetBlock[] = [];
  for (const b of rawBlocks) {
    const normalized = normalizeBlock(b, existingImages, existingBlocksById);
    if (normalized) blocks.push(normalized);
  }

  if (blocks.length === 0) {
    return { error: 'Das generierte Arbeitsblatt enthält keine gültigen Bausteine ("blocks").' };
  }

  const doc: WorksheetDocument = {
    id: previousWorksheet?.id ?? (typeof obj.id === 'string' && obj.id ? obj.id : generateId('ws')),
    title: String(obj.title ?? previousWorksheet?.title ?? 'Arbeitsblatt').trim() || 'Arbeitsblatt',
    subject: String(obj.subject ?? previousWorksheet?.subject ?? '').trim(),
    gradeLevel: String(obj.gradeLevel ?? previousWorksheet?.gradeLevel ?? '').trim(),
    dateUpdated: new Date().toISOString(),
    headerStyle,
    font: previousWorksheet?.font ?? 'sans',
    fontSize: previousWorksheet?.fontSize ?? 11,
    pageMargins: previousWorksheet?.pageMargins,
    folderId: previousWorksheet?.folderId,
    blocks,
  };

  return { document: doc };
}

export function extractBlanks(text: string): string[] {
  const regex = /\[\[([^\]]+)\]\]/g;
  const blanks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const word = match[1].trim();
    if (word) blanks.push(word);
  }
  return blanks;
}
