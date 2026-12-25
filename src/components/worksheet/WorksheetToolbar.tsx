import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Bold,
  BookOpen,
  CheckSquare,
  Download,
  FileDown,
  FileUp,
  Highlighter,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Palette,
  Printer,
  Redo2,
  RemoveFormatting,
  Replace,
  Search,
  SquareDashedBottom,
  Strikethrough,
  Subscript,
  Superscript,
  Underline,
  Undo2,
  WrapText,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DEFAULT_PAGE_MARGINS,
  type ImageAlignment,
  type ImageBlock,
  type ImageWrapMode,
  type LineSpacing,
  type PageMargins,
  type TextAlign,
  type VerticalAlign,
  type WorksheetBlock,
  type WorksheetDocument,
  type WorksheetFont,
  type WorksheetViewMode,
} from '../../types/worksheet';
import { isSupportedImageFile, readImageAsAttachment } from '../../services/fileParser';

export type FormatAction =
  | { type: 'inline'; format: 'bold' | 'italic' | 'underline' | 'strike' | 'sup' | 'sub' }
  | { type: 'color'; color: string }
  | { type: 'highlight'; color: string }
  | { type: 'clearFormat' }
  | { type: 'list'; kind: 'bullet' | 'numbered' | 'checklist' }
  | { type: 'symbol'; symbol: string }
  | { type: 'align'; align: TextAlign }
  | { type: 'valign'; valign: VerticalAlign }
  | { type: 'lineSpacing'; spacing: LineSpacing }
  | { type: 'blockStyle'; style: 'text' | 'h1' | 'h2' | 'h3' | 'info_box' };

interface WorksheetToolbarProps {
  worksheet: WorksheetDocument;
  viewMode: WorksheetViewMode;
  onChangeViewMode: (mode: WorksheetViewMode) => void;
  onUpdateWorksheet: (updater: (ws: WorksheetDocument) => WorksheetDocument) => void;
  selectedBlock: WorksheetBlock | null;
  onFormatAction: (action: FormatAction) => void;
  onUpdateSelectedBlock: (patch: Partial<WorksheetBlock>) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onChangeZoom: (zoom: number) => void;
  showMargins: boolean;
  onToggleMargins: () => void;
  pageCount: number;
  wordCount: number;
  findOpen: boolean;
  onToggleFind: () => void;
  onReplaceAll: (search: string, replace: string, caseSensitive: boolean) => number;
  onExportPdf: () => void;
  onExportDocx: () => Promise<void>;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onCloseStudio: () => void;
}

const TEXT_COLORS = [
  '#18202C',
  '#475569',
  '#1D4E89',
  '#0F766E',
  '#15803D',
  '#B45309',
  '#B91C1C',
  '#6D28D9',
];

const HIGHLIGHT_COLORS = [
  { label: 'Keiner', value: '' },
  { label: 'Gelb', value: '#FEF08A' },
  { label: 'Grün', value: '#BBF7D0' },
  { label: 'Blau', value: '#BFDBFE' },
  { label: 'Rosa', value: '#FBCFE8' },
  { label: 'Orange', value: '#FED7AA' },
  { label: 'Grau', value: '#E2E8F0' },
];

const SPECIAL_SYMBOLS = [
  '±', '×', '÷', '≤', '≥', '≠', '≈', '°', '→', '↔', '⇒',
  'α', 'β', 'γ', 'π', 'Δ', '²', '³', '½', '¼', '√', '∞',
  '€', '§', '•', '☐', '☑', '✓', '✗', '„', '“', '–',
];

export const WorksheetToolbar: React.FC<WorksheetToolbarProps> = ({
  worksheet,
  viewMode,
  onChangeViewMode,
  onUpdateWorksheet,
  selectedBlock,
  onFormatAction,
  onUpdateSelectedBlock,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onChangeZoom,
  showMargins,
  onToggleMargins,
  pageCount,
  wordCount,
  findOpen,
  onToggleFind,
  onReplaceAll,
  onExportPdf,
  onExportDocx,
  onExportJson,
  onImportJson,
  onCloseStudio,
}) => {
  const [exportingDocx, setExportingDocx] = useState(false);
  const [marginsOpen, setMarginsOpen] = useState(false);
  const [textColorOpen, setTextColorOpen] = useState(false);
  const [hlColorOpen, setHlColorOpen] = useState(false);
  const [symbolsOpen, setSymbolsOpen] = useState(false);

  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [replaceFeedback, setReplaceFeedback] = useState<string | null>(null);

  const importRef = useRef<HTMLInputElement>(null);
  const replaceImageRef = useRef<HTMLInputElement>(null);

  const margins: PageMargins = worksheet.pageMargins ?? DEFAULT_PAGE_MARGINS;
  const selectedImage = selectedBlock?.type === 'image' ? (selectedBlock as ImageBlock) : null;

  const updateMargins = (patch: Partial<PageMargins>) => {
    onUpdateWorksheet((ws) => ({
      ...ws,
      dateUpdated: new Date().toISOString(),
      pageMargins: {
        ...(ws.pageMargins ?? DEFAULT_PAGE_MARGINS),
        ...patch,
      },
    }));
  };

  const handleDocx = async () => {
    setExportingDocx(true);
    try {
      await onExportDocx();
    } finally {
      setExportingDocx(false);
    }
  };

  const handleReplaceImageFile = async (file: File) => {
    if (!selectedImage || !isSupportedImageFile(file)) return;
    try {
      const att = await readImageAsAttachment(file);
      onUpdateSelectedBlock({ src: att.dataUrl, alt: file.name.replace(/\.[^.]+$/, '') } as Partial<ImageBlock>);
    } catch {
      // ignore invalid file
    }
  };

  const keepFocus = (e: React.MouseEvent) => {
    // Prevent toolbar buttons from stealing selection/focus away from active input/textarea!
    e.preventDefault();
  };

  const closePopovers = () => {
    setTextColorOpen(false);
    setHlColorOpen(false);
    setSymbolsOpen(false);
    setMarginsOpen(false);
  };

  const currentBlockStyleValue = (): 'text' | 'h1' | 'h2' | 'h3' | 'info_box' => {
    if (!selectedBlock) return 'text';
    if (selectedBlock.type === 'heading') {
      return selectedBlock.level === 1 ? 'h1' : selectedBlock.level === 3 ? 'h3' : 'h2';
    }
    if (selectedBlock.type === 'info_box') return 'info_box';
    return 'text';
  };

  const handleReplaceSubmit = () => {
    if (!findText) return;
    const count = onReplaceAll(findText, replaceText, caseSensitive);
    setReplaceFeedback(
      count === 0
        ? 'Keine Treffer gefunden.'
        : `${count} ${count === 1 ? 'Stelle' : 'Stellen'} ersetzt.`
    );
    window.setTimeout(() => setReplaceFeedback(null), 2600);
  };

  const iconBtn = (active = false) =>
    `inline-flex h-7 w-7 items-center justify-center rounded text-slate-700 transition-colors ${
      active
        ? 'bg-[#1D4E89]/15 text-[#1D4E89]'
        : 'hover:bg-slate-100 hover:text-[#18202C]'
    }`;

  return (
    <div className="no-print relative flex shrink-0 flex-col border-b border-[#E2E6EC] bg-white">
      {/* Row 1: Document controls & Export */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-100 px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Undo / Redo */}
          <div className="flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={onUndo}
              disabled={!canUndo}
              title="Rückgängig (Strg+Z)"
              className="rounded p-1 text-slate-600 hover:bg-white hover:text-[#18202C] disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={onRedo}
              disabled={!canRedo}
              title="Wiederholen (Strg+Y)"
              className="rounded p-1 text-slate-600 hover:bg-white hover:text-[#18202C] disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onChangeViewMode('student')}
              className={`rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'student'
                  ? 'bg-white text-[#18202C] shadow-xs'
                  : 'text-slate-600 hover:text-[#18202C]'
              }`}
            >
              Schülerblatt
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('solution')}
              className={`rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'solution'
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#18202C]'
              }`}
            >
              Lösungsblatt
            </button>
          </div>

          {/* Font family */}
          <select
            aria-label="Schriftart"
            value={worksheet.font ?? 'sans'}
            onChange={(e) =>
              onUpdateWorksheet((ws) => ({ ...ws, font: e.target.value as WorksheetFont }))
            }
            className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-[#1D4E89] focus:outline-none"
          >
            <option value="sans">Sans</option>
            <option value="serif">Serif</option>
            <option value="primary">Grundschule</option>
          </select>

          {/* Font size */}
          <select
            aria-label="Schriftgröße"
            value={worksheet.fontSize ?? 11}
            onChange={(e) =>
              onUpdateWorksheet((ws) => ({ ...ws, fontSize: Number(e.target.value) }))
            }
            className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-xs tabular-nums text-slate-700 focus:border-[#1D4E89] focus:outline-none"
          >
            {[9, 9.5, 10, 10.5, 11, 12, 13, 14, 16].map((sz) => (
              <option key={sz} value={sz}>
                {sz} pt
              </option>
            ))}
          </select>

          {/* Mirror / Page margins popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                const next = !marginsOpen;
                closePopovers();
                setMarginsOpen(next);
              }}
              title="Seitenränder & wechselnden Bundsteg einstellen"
              className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                margins.mirrorMargins
                  ? 'border-[#1D4E89]/50 bg-[#1D4E89]/10 text-[#1D4E89]'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-[#1D4E89] hover:text-[#1D4E89]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Ränder</span>
            </button>

            {marginsOpen && (
              <div className="absolute left-0 top-full z-50 mt-1.5 w-72 space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-xl">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#18202C]">Seitenränder (A4)</span>
                  <button
                    type="button"
                    onClick={() => setMarginsOpen(false)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <input
                    type="checkbox"
                    checked={margins.mirrorMargins}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      updateMargins({
                        mirrorMargins: checked,
                        innerMm: checked && margins.innerMm <= margins.outerMm ? 24 : margins.innerMm,
                        outerMm: checked && margins.outerMm >= 20 ? 12 : margins.outerMm,
                      });
                    }}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-semibold text-[#18202C]">
                      Wechselnder Rand (Bundsteg)
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-600">
                      Seite 1 links groß, Seite 2 rechts groß (ideal zum Lochen).
                    </span>
                  </span>
                </label>

                <div className="flex items-center justify-center gap-2 rounded-lg bg-slate-100 py-2">
                  {[1, 2].map((pg) => {
                    const leftBig = pg === 1 || !margins.mirrorMargins;
                    const rightBig = pg === 2 && margins.mirrorMargins;
                    return (
                      <div
                        key={pg}
                        className="flex h-12 w-9 flex-col justify-between rounded-[2px] border border-slate-300 bg-white p-0.5 shadow-2xs"
                      >
                        <div
                          className="h-full rounded-[1px] border border-dashed border-sky-400/80 bg-sky-50/40"
                          style={{
                            marginLeft: leftBig ? '6px' : '2px',
                            marginRight: rightBig ? '6px' : '2px',
                          }}
                        />
                        <span className="text-center text-[8px] font-medium text-slate-500">
                          S. {pg}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-slate-600">
                      {margins.mirrorMargins ? 'Innen / Bundsteg (mm)' : 'Links (mm)'}
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={45}
                      value={margins.innerMm}
                      onChange={(e) =>
                        updateMargins({
                          innerMm: Math.max(5, Math.min(45, Number(e.target.value) || 16)),
                        })
                      }
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-slate-600">
                      {margins.mirrorMargins ? 'Außen (mm)' : 'Rechts (mm)'}
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={40}
                      value={margins.outerMm}
                      onChange={(e) =>
                        updateMargins({
                          outerMm: Math.max(5, Math.min(40, Number(e.target.value) || 16)),
                        })
                      }
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-slate-600">Oben (mm)</span>
                    <input
                      type="number"
                      min={5}
                      max={35}
                      value={margins.topMm}
                      onChange={(e) =>
                        updateMargins({
                          topMm: Math.max(5, Math.min(35, Number(e.target.value) || 14)),
                        })
                      }
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[11px] text-slate-600">Unten (mm)</span>
                    <input
                      type="number"
                      min={5}
                      max={35}
                      value={margins.bottomMm}
                      onChange={(e) =>
                        updateMargins({
                          bottomMm: Math.max(5, Math.min(35, Number(e.target.value) || 14)),
                        })
                      }
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Zoom */}
          <div className="hidden h-7 items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 px-0.5 sm:flex">
            <button
              type="button"
              onClick={() => onChangeZoom(Math.max(60, zoom - 10))}
              title="Verkleinern"
              className="rounded p-1 text-slate-600 hover:bg-white hover:text-[#18202C]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[34px] text-center text-[11px] font-medium tabular-nums text-slate-700">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => onChangeZoom(Math.min(130, zoom + 10))}
              title="Vergrößern"
              className="rounded p-1 text-slate-600 hover:bg-white hover:text-[#18202C]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleMargins}
            title="Seitenrand-Hilfslinien"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
              showMargins
                ? 'border-[#1D4E89]/40 bg-[#1D4E89]/10 text-[#1D4E89]'
                : 'border-slate-200 bg-white text-slate-500 hover:text-[#18202C]'
            }`}
          >
            <SquareDashedBottom className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleFind}
            title="Suchen & Ersetzen (Strg+F)"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
              findOpen
                ? 'border-[#1D4E89]/40 bg-[#1D4E89]/10 text-[#1D4E89]'
                : 'border-slate-200 bg-white text-slate-500 hover:text-[#18202C]'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Right: JSON & Exports */}
        <div className="flex flex-wrap items-center gap-1">
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportJson(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            title="JSON importieren"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onExportJson}
            title="JSON speichern"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileDown className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-[#18202C] whitespace-nowrap transition-colors hover:border-[#1D4E89] hover:text-[#1D4E89]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={handleDocx}
            disabled={exportingDocx}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-[#1D4E89] px-2.5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#163D6B] disabled:opacity-60"
          >
            {exportingDocx ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>DOCX</span>
          </button>

          <button
            type="button"
            onClick={onCloseStudio}
            title="Studio schließen"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[#18202C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Row 2: Contextual Word / Google Docs Formatting Ribbon */}
      {selectedImage ? (
        <div className="flex flex-wrap items-center gap-2 bg-[#F8FAFC] px-2.5 py-1.5 text-xs">
          <div className="inline-flex items-center gap-1 font-semibold text-[#1D4E89]">
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Bild</span>
          </div>

          <span className="h-4 w-px bg-slate-300" />

          {/* Width slider + presets */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500">Größe:</span>
            <input
              type="range"
              min={15}
              max={100}
              value={Math.round(selectedImage.size)}
              onChange={(e) =>
                onUpdateSelectedBlock({ size: Number(e.target.value) } as Partial<ImageBlock>)
              }
              className="h-1.5 w-20 accent-[#1D4E89]"
            />
            <span className="w-8 text-[11px] font-medium tabular-nums text-slate-700">
              {Math.round(selectedImage.size)}%
            </span>
            {([25, 50, 75, 100] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onUpdateSelectedBlock({ size: sz } as Partial<ImageBlock>)}
                className={`rounded px-1.5 py-0.5 text-[11px] tabular-nums ${
                  Math.round(selectedImage.size) === sz
                    ? 'bg-[#1D4E89] text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                }`}
              >
                {sz}%
              </button>
            ))}
          </div>

          <span className="h-4 w-px bg-slate-300" />

          {/* Wrap mode (Block / Float Left / Float Right) */}
          <div className="flex items-center gap-1">
            <WrapText className="h-3.5 w-3.5 text-slate-500" />
            {(
              [
                ['block', 'Eigene Zeile'],
                ['float-left', 'Links umfließen'],
                ['float-right', 'Rechts umfließen'],
              ] as [ImageWrapMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateSelectedBlock({ wrapMode: mode } as Partial<ImageBlock>)}
                className={`rounded px-2 py-0.5 text-[11px] whitespace-nowrap transition-colors ${
                  (selectedImage.wrapMode ?? 'block') === mode
                    ? 'bg-[#1D4E89] text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {(selectedImage.wrapMode ?? 'block') === 'block' && (
            <>
              <span className="h-4 w-px bg-slate-300" />
              <div className="flex items-center gap-0.5">
                {(
                  [
                    ['left', AlignLeft, 'Links'],
                    ['center', AlignCenter, 'Zentriert'],
                    ['right', AlignRight, 'Rechts'],
                  ] as [ImageAlignment, typeof AlignLeft, string][]
                ).map(([al, Icon, title]) => (
                  <button
                    key={al}
                    type="button"
                    title={title}
                    onClick={() => onUpdateSelectedBlock({ alignment: al } as Partial<ImageBlock>)}
                    className={iconBtn(selectedImage.alignment === al)}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </>
          )}

          <span className="h-4 w-px bg-slate-300" />

          <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-700">
            <input
              type="checkbox"
              checked={selectedImage.border}
              onChange={(e) =>
                onUpdateSelectedBlock({ border: e.target.checked } as Partial<ImageBlock>)
              }
            />
            <span>Rahmen</span>
          </label>

          <input
            ref={replaceImageRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleReplaceImageFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => replaceImageRef.current?.click()}
            className="ml-auto rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-[#1D4E89] hover:text-[#1D4E89]"
          >
            Bild ersetzen
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1 bg-[#F8FAFC] px-2.5 py-1 text-xs">
          {/* Block Style selector */}
          <select
            aria-label="Absatzformat"
            disabled={!selectedBlock || (selectedBlock.type !== 'text' && selectedBlock.type !== 'heading' && selectedBlock.type !== 'info_box')}
            value={currentBlockStyleValue()}
            onChange={(e) =>
              onFormatAction({
                type: 'blockStyle',
                style: e.target.value as 'text' | 'h1' | 'h2' | 'h3' | 'info_box',
              })
            }
            className="h-7 rounded border border-slate-300 bg-white px-1.5 text-[11px] font-medium text-slate-700 disabled:opacity-45"
          >
            <option value="text">Normaler Text</option>
            <option value="h1">Überschrift 1</option>
            <option value="h2">Überschrift 2</option>
            <option value="h3">Überschrift 3</option>
            <option value="info_box">Merkkasten</option>
          </select>

          <span className="mx-0.5 h-4 w-px bg-slate-300" />

          {/* Inline formatting buttons */}
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'inline', format: 'bold' })}
            title="Fett (**Text**)"
            className={iconBtn()}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'inline', format: 'italic' })}
            title="Kursiv (*Text*)"
            className={iconBtn()}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'inline', format: 'underline' })}
            title="Unterstrichen (__Text__)"
            className={iconBtn()}
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'inline', format: 'strike' })}
            title="Durchgestrichen (~~Text~~)"
            className={iconBtn()}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'inline', format: 'sup' })}
            title="Hochgestellt (^^Text^^)"
            className={iconBtn()}
          >
            <Superscript className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'inline', format: 'sub' })}
            title="Tiefgestellt (~Text~)"
            className={iconBtn()}
          >
            <Subscript className="h-3.5 w-3.5" />
          </button>

          {/* Text Color Picker */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={() => {
                const next = !textColorOpen;
                closePopovers();
                setTextColorOpen(next);
              }}
              title="Textfarbe"
              className={iconBtn(textColorOpen)}
            >
              <Palette className="h-3.5 w-3.5" />
            </button>
            {textColorOpen && (
              <div
                onMouseDown={keepFocus}
                className="absolute left-0 top-full z-50 mt-1 grid grid-cols-4 gap-1.5 rounded-lg border border-slate-200 bg-white p-2 shadow-xl"
              >
                {TEXT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    title={hex}
                    onClick={() => {
                      onFormatAction({ type: 'color', color: hex });
                      setTextColorOpen(false);
                    }}
                    className="h-5 w-5 rounded-full border border-slate-300 transition-transform hover:scale-110"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Highlight / Background Color Picker */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={() => {
                const next = !hlColorOpen;
                closePopovers();
                setHlColorOpen(next);
              }}
              title="Textmarker / Hintergrundfarbe"
              className={iconBtn(hlColorOpen)}
            >
              <Highlighter className="h-3.5 w-3.5" />
            </button>
            {hlColorOpen && (
              <div
                onMouseDown={keepFocus}
                className="absolute left-0 top-full z-50 mt-1 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-2 shadow-xl"
              >
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      onFormatAction({ type: 'highlight', color: c.value });
                      setHlColorOpen(false);
                    }}
                    className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 text-[10px] text-slate-500 transition-transform hover:scale-110"
                    style={{ backgroundColor: c.value || '#FFFFFF' }}
                  >
                    {!c.value ? '×' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'clearFormat' })}
            title="Formatierung entfernen"
            className={iconBtn()}
          >
            <RemoveFormatting className="h-3.5 w-3.5" />
          </button>

          <span className="mx-0.5 h-4 w-px bg-slate-300" />

          {/* Horizontal Alignment */}
          {(
            [
              ['left', AlignLeft, 'Linksbündig'],
              ['center', AlignCenter, 'Zentriert'],
              ['right', AlignRight, 'Rechtsbündig'],
              ['justify', AlignJustify, 'Blocksatz'],
            ] as [TextAlign, typeof AlignLeft, string][]
          ).map(([al, Icon, title]) => (
            <button
              key={al}
              type="button"
              onMouseDown={keepFocus}
              onClick={() => onFormatAction({ type: 'align', align: al })}
              title={title}
              className={iconBtn((selectedBlock?.textAlign ?? 'left') === al && Boolean(selectedBlock))}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}

          <span className="mx-0.5 h-4 w-px bg-slate-300" />

          {/* Vertical Alignment */}
          {(
            [
              ['top', AlignVerticalJustifyStart, 'Oben ausrichten'],
              ['middle', AlignVerticalJustifyCenter, 'Vertikal zentriert'],
              ['bottom', AlignVerticalJustifyEnd, 'Unten ausrichten'],
            ] as [VerticalAlign, typeof AlignVerticalJustifyStart, string][]
          ).map(([va, Icon, title]) => (
            <button
              key={va}
              type="button"
              onMouseDown={keepFocus}
              onClick={() => onFormatAction({ type: 'valign', valign: va })}
              title={title}
              className={iconBtn(selectedBlock?.verticalAlign === va)}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}

          <span className="mx-0.5 h-4 w-px bg-slate-300" />

          {/* Line spacing */}
          <select
            aria-label="Zeilenabstand"
            title="Zeilenabstand"
            value={selectedBlock?.lineSpacing ?? 1.5}
            onChange={(e) =>
              onFormatAction({
                type: 'lineSpacing',
                spacing: Number(e.target.value) as LineSpacing,
              })
            }
            className="h-7 rounded border border-slate-300 bg-white px-1 text-[11px] tabular-nums text-slate-700"
          >
            <option value={1}>1,0</option>
            <option value={1.25}>1,25</option>
            <option value={1.5}>1,5</option>
            <option value={2}>2,0</option>
          </select>

          <span className="mx-0.5 h-4 w-px bg-slate-300" />

          {/* Lists */}
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'list', kind: 'bullet' })}
            title="Aufzählungsliste"
            className={iconBtn()}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'list', kind: 'numbered' })}
            title="Nummerierte Liste"
            className={iconBtn()}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => onFormatAction({ type: 'list', kind: 'checklist' })}
            title="Checkliste"
            className={iconBtn()}
          >
            <CheckSquare className="h-3.5 w-3.5" />
          </button>

          {/* Special Symbols picker */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={keepFocus}
              onClick={() => {
                const next = !symbolsOpen;
                closePopovers();
                setSymbolsOpen(next);
              }}
              title="Sonderzeichen einfügen"
              className={`inline-flex h-7 items-center rounded px-1.5 text-xs font-semibold ${
                symbolsOpen
                  ? 'bg-[#1D4E89]/15 text-[#1D4E89]'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              Ω
            </button>
            {symbolsOpen && (
              <div
                onMouseDown={keepFocus}
                className="absolute right-0 top-full z-50 mt-1 grid w-60 grid-cols-8 gap-0.5 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl"
              >
                {SPECIAL_SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      onFormatAction({ type: 'symbol', symbol: sym });
                      setSymbolsOpen(false);
                    }}
                    className="flex h-6 w-6 items-center justify-center rounded text-xs text-slate-800 hover:bg-[#1D4E89]/10 hover:text-[#1D4E89]"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Subtle doc stats */}
          <span className="ml-auto hidden text-[10px] text-slate-400 tabular-nums 2xl:inline">
            {pageCount} {pageCount === 1 ? 'Seite' : 'Seiten'} · {wordCount} Wörter
          </span>
        </div>
      )}

      {/* Row 3: Collapsible Find & Replace Bar */}
      {findOpen && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-[#EFF6FF]/60 px-3 py-1.5 text-xs">
          <div className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={findText}
              onChange={(e) => setFindText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onToggleFind();
              }}
              placeholder="Suchen..."
              className="w-32 bg-transparent py-0.5 text-xs focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5">
            <Replace className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleReplaceSubmit();
                if (e.key === 'Escape') onToggleFind();
              }}
              placeholder="Ersetzen durch..."
              className="w-32 bg-transparent py-0.5 text-xs focus:outline-none"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-1 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(e) => setCaseSensitive(e.target.checked)}
            />
            <span>Aa</span>
          </label>
          <button
            type="button"
            onClick={handleReplaceSubmit}
            disabled={!findText}
            className="rounded bg-[#1D4E89] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#163D6B] disabled:opacity-40"
          >
            Alle ersetzen
          </button>
          {replaceFeedback && (
            <span className="text-[11px] font-medium text-[#0F766E]">{replaceFeedback}</span>
          )}
          <button
            type="button"
            onClick={onToggleFind}
            className="ml-auto rounded p-1 text-slate-500 hover:bg-white hover:text-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
