export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'underline'; value: string }
  | { type: 'strike'; value: string }
  | { type: 'sup'; value: string }
  | { type: 'sub'; value: string }
  | { type: 'highlight'; value: string; color?: string }
  | { type: 'color'; value: string; color: string };

const SAFE_HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;

/**
 * Tokenizes safe Google-Docs-style inline markers without any raw HTML injection.
 * Supported:
 * - **bold**
 * - *italic*
 * - __underline__
 * - ~~strikethrough~~
 * - ^^superscript^^
 * - ~subscript~
 * - ==highlight==
 * - {hl:#FEF08A|highlighted text}
 * - {color:#DC2626|colored text}
 */
export function tokenizeInlineFormatting(text: string): InlineToken[] {
  if (!text) return [];
  const regex =
    /(\{color:(#[0-9a-fA-F]{3,8})\|([^}]+)\}|\{hl:(#[0-9a-fA-F]{3,8})\|([^}]+)\}|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\^\^[^^\n]+\^\^|==[^=\n]+==|\*[^*\n]+\*|~[^~\n]+~)/g;

  const tokens: InlineToken[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    const raw = match[0];
    if (match[2] && match[3] !== undefined && SAFE_HEX_COLOR.test(match[2])) {
      tokens.push({ type: 'color', color: match[2], value: match[3] });
    } else if (match[4] && match[5] !== undefined && SAFE_HEX_COLOR.test(match[4])) {
      tokens.push({ type: 'highlight', color: match[4], value: match[5] });
    } else if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('__') && raw.endsWith('__') && raw.length > 4) {
      tokens.push({ type: 'underline', value: raw.slice(2, -2) });
    } else if (raw.startsWith('~~') && raw.endsWith('~~') && raw.length > 4) {
      tokens.push({ type: 'strike', value: raw.slice(2, -2) });
    } else if (raw.startsWith('^^') && raw.endsWith('^^') && raw.length > 4) {
      tokens.push({ type: 'sup', value: raw.slice(2, -2) });
    } else if (raw.startsWith('==') && raw.endsWith('==') && raw.length > 4) {
      tokens.push({ type: 'highlight', value: raw.slice(2, -2), color: '#FEF08A' });
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length > 2) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) });
    } else if (raw.startsWith('~') && raw.endsWith('~') && raw.length > 2) {
      tokens.push({ type: 'sub', value: raw.slice(1, -1) });
    } else {
      tokens.push({ type: 'text', value: raw });
    }

    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
}

/** Strips all supported inline formatting markers from a string */
export function stripInlineFormatting(text: string): string {
  return text
    .replace(/\{color:#[0-9a-fA-F]{3,8}\|([^}]+)\}/g, '$1')
    .replace(/\{hl:#[0-9a-fA-F]{3,8}\|([^}]+)\}/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/~~([^~\n]+)~~/g, '$1')
    .replace(/\^\^([^^\n]+)\^\^/g, '$1')
    .replace(/==([^=\n]+)==/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/~([^~\n]+)~/g, '$1');
}

/** Wraps (or toggles off) the selected text in a textarea/input with prefix/suffix */
export function wrapInputSelection(
  el: HTMLInputElement | HTMLTextAreaElement,
  prefix: string,
  suffix: string,
  placeholder = 'Text'
): { nextValue: string; selStart: number; selEnd: number } {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const value = el.value;
  const selected = value.slice(start, end);

  // If already wrapped inside or around selection, unwrap cleanly
  if (
    start >= prefix.length &&
    value.slice(start - prefix.length, start) === prefix &&
    value.slice(end, end + suffix.length) === suffix
  ) {
    const nextValue =
      value.slice(0, start - prefix.length) +
      selected +
      value.slice(end + suffix.length);
    return { nextValue, selStart: start - prefix.length, selEnd: end - prefix.length };
  }

  if (
    selected.length >= prefix.length + suffix.length &&
    selected.startsWith(prefix) &&
    selected.endsWith(suffix)
  ) {
    const inner = selected.slice(prefix.length, selected.length - suffix.length);
    const nextValue = value.slice(0, start) + inner + value.slice(end);
    return { nextValue, selStart: start, selEnd: start + inner.length };
  }

  const inner = selected || placeholder;
  const nextValue = value.slice(0, start) + prefix + inner + suffix + value.slice(end);
  return {
    nextValue,
    selStart: start + prefix.length,
    selEnd: start + prefix.length + inner.length,
  };
}

/** Toggles a list prefix ("- ", "1. ", "[ ] ") on all selected lines in a textarea */
export function toggleLineListPrefix(
  el: HTMLInputElement | HTMLTextAreaElement,
  kind: 'bullet' | 'numbered' | 'checklist'
): { nextValue: string; selStart: number; selEnd: number } {
  const value = el.value;
  const start = el.selectionStart ?? 0;
  const end = el.selectionEnd ?? value.length;

  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const nextNewline = value.indexOf('\n', end);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;

  const segment = value.slice(lineStart, lineEnd);
  const lines = segment.split('\n');

  const strippedLines = lines.map((line) =>
    line.replace(/^(\s*)(?:[-•*]\s+|\d+\.\s+|\[[ xX]\]\s+)/, '$1')
  );

  const alreadyMatches =
    kind === 'bullet'
      ? lines.every((l) => /^\s*[-•]\s+/.test(l))
      : kind === 'numbered'
      ? lines.every((l) => /^\s*\d+\.\s+/.test(l))
      : lines.every((l) => /^\s*\[[ xX]\]\s+/.test(l));

  const transformed = alreadyMatches
    ? strippedLines
    : strippedLines.map((line, i) => {
        if (!line.trim()) return line;
        if (kind === 'bullet') return `- ${line}`;
        if (kind === 'numbered') return `${i + 1}. ${line}`;
        return `[ ] ${line}`;
      });

  const replacement = transformed.join('\n');
  const nextValue = value.slice(0, lineStart) + replacement + value.slice(lineEnd);
  return {
    nextValue,
    selStart: lineStart,
    selEnd: lineStart + replacement.length,
  };
}

/** Inserts text at the current cursor position in an input/textarea */
export function insertAtCursor(
  el: HTMLInputElement | HTMLTextAreaElement,
  insertion: string
): { nextValue: string; selStart: number; selEnd: number } {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const nextValue = el.value.slice(0, start) + insertion + el.value.slice(end);
  const pos = start + insertion.length;
  return { nextValue, selStart: pos, selEnd: pos };
}
