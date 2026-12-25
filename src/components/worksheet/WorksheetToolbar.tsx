import React, { useRef, useState } from 'react';
import {
  Download,
  FileDown,
  FileUp,
  Printer,
  X,
  ZoomIn,
  ZoomOut,
  SquareDashedBottom,
  Loader2,
} from 'lucide-react';
import type { WorksheetDocument, WorksheetFont, WorksheetViewMode } from '../../types/worksheet';

interface WorksheetToolbarProps {
  worksheet: WorksheetDocument;
  viewMode: WorksheetViewMode;
  onChangeViewMode: (mode: WorksheetViewMode) => void;
  onUpdateWorksheet: (updater: (ws: WorksheetDocument) => WorksheetDocument) => void;
  zoom: number;
  onChangeZoom: (zoom: number) => void;
  showMargins: boolean;
  onToggleMargins: () => void;
  onExportPdf: () => void;
  onExportDocx: () => Promise<void>;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onCloseStudio: () => void;
}

export const WorksheetToolbar: React.FC<WorksheetToolbarProps> = ({
  worksheet,
  viewMode,
  onChangeViewMode,
  onUpdateWorksheet,
  zoom,
  onChangeZoom,
  showMargins,
  onToggleMargins,
  onExportPdf,
  onExportDocx,
  onExportJson,
  onImportJson,
  onCloseStudio,
}) => {
  const [exportingDocx, setExportingDocx] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const handleDocx = async () => {
    setExportingDocx(true);
    try {
      await onExportDocx();
    } finally {
      setExportingDocx(false);
    }
  };

  return (
    <div className="no-print flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E2E6EC] bg-white px-3 py-2">
      {/* Left: Student / Solution toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => onChangeViewMode('student')}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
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
            className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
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
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:border-[#1D4E89] focus:outline-none"
        >
          <option value="sans">Sans-Serif</option>
          <option value="serif">Serif (Buchschrift)</option>
          <option value="primary">Grundschule (klar)</option>
        </select>

        {/* Font size */}
        <select
          aria-label="Schriftgröße"
          value={worksheet.fontSize ?? 11}
          onChange={(e) =>
            onUpdateWorksheet((ws) => ({ ...ws, fontSize: Number(e.target.value) }))
          }
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums text-slate-700 focus:border-[#1D4E89] focus:outline-none"
        >
          {[9.5, 10, 10.5, 11, 12, 13, 14].map((sz) => (
            <option key={sz} value={sz}>
              {sz} pt
            </option>
          ))}
        </select>

        {/* Zoom */}
        <div className="hidden items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1 py-0.5 sm:flex">
          <button
            type="button"
            onClick={() => onChangeZoom(Math.max(75, zoom - 10))}
            title="Verkleinern"
            className="rounded p-1 text-slate-600 hover:bg-white hover:text-[#18202C]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[38px] text-center text-[11px] font-medium tabular-nums text-slate-700">
            {zoom}%
          </span>
          <button
            type="button"
            onClick={() => onChangeZoom(Math.min(125, zoom + 10))}
            title="Vergrößern"
            className="rounded p-1 text-slate-600 hover:bg-white hover:text-[#18202C]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleMargins}
          title="Seitenrand-Hilfslinien ein-/ausblenden"
          className={`rounded-md border p-1.5 transition-colors ${
            showMargins
              ? 'border-[#1D4E89]/40 bg-[#1D4E89]/10 text-[#1D4E89]'
              : 'border-slate-200 bg-white text-slate-500 hover:text-[#18202C]'
          }`}
        >
          <SquareDashedBottom className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Right: JSON & Exports */}
      <div className="flex flex-wrap items-center gap-1.5">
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
          title="Entwurf als JSON importieren"
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FileUp className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Import</span>
        </button>
        <button
          type="button"
          onClick={onExportJson}
          title="Entwurf als JSON speichern"
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <FileDown className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">JSON</span>
        </button>

        <button
          type="button"
          onClick={onExportPdf}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#18202C] whitespace-nowrap transition-colors hover:border-[#1D4E89] hover:text-[#1D4E89]"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>PDF</span>
        </button>

        <button
          type="button"
          onClick={handleDocx}
          disabled={exportingDocx}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4E89] px-2.5 py-1 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#163D6B] disabled:opacity-60"
        >
          {exportingDocx ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          <span>Word (.docx)</span>
        </button>

        <button
          type="button"
          onClick={onCloseStudio}
          title="Arbeitsblatt-Studio schließen"
          className="ml-0.5 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#18202C]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
