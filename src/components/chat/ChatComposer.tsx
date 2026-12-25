import React, { useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Paperclip,
  Send,
  Square,
  X,
  AlertCircle,
  ClipboardList,
} from 'lucide-react';
import type { ImageAttachment, SourceAttachment } from '../../types/chat';
import {
  isSupportedImageFile,
  isSupportedSourceFile,
  parseSourceFile,
  readImageAsAttachment,
} from '../../services/fileParser';

interface ChatComposerProps {
  onSend: (payload: {
    text: string;
    sources: SourceAttachment[];
    images: ImageAttachment[];
  }) => void;
  onStop: () => void;
  isStreaming: boolean;
  worksheetMode: boolean;
  onToggleWorksheetMode: () => void;
  modelSupportsVision: boolean;
  hasActiveWorksheet: boolean;
  onInsertImageToWorksheet?: (image: ImageAttachment) => void;
  placeholder?: string;
}

export const ChatComposer: React.FC<ChatComposerProps> = ({
  onSend,
  onStop,
  isStreaming,
  worksheetMode,
  onToggleWorksheetMode,
  modelSupportsVision,
  hasActiveWorksheet,
  onInsertImageToWorksheet,
  placeholder,
}) => {
  const [text, setText] = useState('');
  const [sources, setSources] = useState<SourceAttachment[]>([]);
  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [parsingCount, setParsingCount] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);

  const sourceInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleFiles = async (fileList: FileList | File[]) => {
    setFileError(null);
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setParsingCount((c) => c + files.length);
    for (const file of files) {
      try {
        if (isSupportedImageFile(file)) {
          const img = await readImageAsAttachment(file);
          setImages((prev) => [...prev, img]);
        } else if (isSupportedSourceFile(file)) {
          const src = await parseSourceFile(file);
          if (!src.extractedText) {
            setFileError(`Aus „${file.name}“ konnte kein Text extrahiert werden (evtl. gescanntes PDF?).`);
          }
          setSources((prev) => [...prev, src]);
        } else {
          setFileError(
            `Dateityp „${file.name}“ wird nicht unterstützt. Erlaubt: PDF, DOCX, TXT, MD, CSV sowie PNG, JPG, WEBP, SVG.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unbekannter Fehler';
        setFileError(`Fehler beim lokalen Einlesen von „${file.name}“: ${msg}`);
      } finally {
        setParsingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const handleSubmit = () => {
    const trimmed = text.trim();
    if ((!trimmed && sources.length === 0 && images.length === 0) || isStreaming || parsingCount > 0) {
      return;
    }
    onSend({
      text: trimmed || (worksheetMode ? 'Erstelle ein passendes Arbeitsblatt aus dem angehängten Material.' : 'Bitte analysiere die angehängten Dateien.'),
      sources,
      images,
    });
    setText('');
    setSources([]);
    setImages([]);
    setFileError(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(200, el.scrollHeight)}px`;
  };

  return (
    <div
      className="no-print border-t border-[#E2E6EC] bg-white px-4 py-3"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          void handleFiles(e.dataTransfer.files);
        }
      }}
    >
      <div className="mx-auto max-w-3xl">
        {/* Drop hint */}
        {isDragging && (
          <div className="mb-2 flex items-center justify-center rounded-xl border-2 border-dashed border-[#1D4E89] bg-[#1D4E89]/5 py-4 text-sm font-medium text-[#1D4E89]">
            Dateien hier ablegen (PDF, DOCX, TXT, MD oder Bilder — 100 % lokale Verarbeitung)
          </div>
        )}

        {/* File errors */}
        {fileError && (
          <div className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <span className="flex items-start gap-1.5">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>{fileError}</span>
            </span>
            <button
              type="button"
              onClick={() => setFileError(null)}
              className="rounded p-0.5 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Attachment chips */}
        {(sources.length > 0 || images.length > 0 || parsingCount > 0) && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {parsingCount > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Lese Datei lokal aus...</span>
              </div>
            )}

            {sources.map((src) => (
              <div
                key={src.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#1D4E89]" />
                <span className="max-w-[180px] truncate font-medium">{src.name}</span>
                <span className="text-slate-500 tabular-nums">
                  {src.pageCount ? `${src.pageCount} S. · ` : ''}
                  {(src.charCount / 1000).toFixed(1)}k Zeichen
                </span>
                <button
                  type="button"
                  onClick={() => setSources((prev) => prev.filter((item) => item.id !== src.id))}
                  title="Quelle entfernen"
                  className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}

            {images.map((img) => (
              <div
                key={img.id}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-1 pr-2 text-xs text-slate-800"
              >
                <img
                  src={img.dataUrl}
                  alt={img.name}
                  className="h-8 w-8 rounded object-cover"
                />
                <div className="flex flex-col">
                  <span className="max-w-[140px] truncate font-medium">{img.name}</span>
                  {onInsertImageToWorksheet && (
                    <button
                      type="button"
                      onClick={() => onInsertImageToWorksheet(img)}
                      className="inline-flex items-center gap-1 text-left text-[11px] font-medium text-[#1D4E89] hover:underline"
                    >
                      <ImagePlus className="h-3 w-3" />
                      <span>{hasActiveWorksheet ? 'Ins Arbeitsblatt' : 'Als Arbeitsblatt-Bild'}</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((item) => item.id !== img.id))}
                  title="Bild entfernen"
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Vision warning if images attached with text-only model */}
        {images.length > 0 && !modelSupportsVision && (
          <div className="mb-2 flex items-center gap-1.5 text-xs text-amber-800">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            <span>
              Das gewählte Modell unterstützt vermutlich kein Vision. Du kannst das Bild aber direkt ins Arbeitsblatt einfügen.
            </span>
          </div>
        )}

        {/* Main input frame */}
        <div
          className={`rounded-2xl border bg-[#F8FAFC] p-2 transition-colors focus-within:bg-white ${
            worksheetMode
              ? 'border-[#1D4E89] ring-2 ring-[#1D4E89]/10'
              : 'border-slate-300 focus-within:border-[#1D4E89] focus-within:ring-2 focus-within:ring-[#1D4E89]/10'
          }`}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={handleTextareaChange}
            onKeyDown={handleKeyDown}
            placeholder={
              placeholder ??
              (worksheetMode
                ? 'Beschreibe das gewünschte Arbeitsblatt (Thema, Klasse, Aufgabentypen)...'
                : 'Stelle eine Frage oder bitte z. B. um ein Arbeitsblatt zu einem Thema...')
            }
            className="max-h-48 min-h-[44px] w-full resize-none bg-transparent px-2.5 py-2 text-sm text-[#18202C] placeholder:text-slate-400 focus:outline-none"
          />

          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Hidden file inputs */}
              <input
                ref={sourceInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md,.csv,text/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={imageInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => sourceInputRef.current?.click()}
                title="Quellmaterial anhängen (PDF, DOCX, TXT, MD)"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-[#18202C]"
              >
                <Paperclip className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">Quelle</span>
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                title="Bild anhängen (PNG, JPG, WEBP, SVG)"
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-[#18202C]"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">Bild</span>
              </button>

              {/* Prominent worksheet tool toggle pill */}
              <button
                type="button"
                onClick={onToggleWorksheetMode}
                aria-pressed={worksheetMode}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  worksheetMode
                    ? 'bg-[#1D4E89] text-white shadow-xs'
                    : 'border border-slate-300 bg-white text-slate-700 hover:border-[#1D4E89] hover:text-[#1D4E89]'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                <span>Arbeitsblatt erzeugen</span>
              </button>
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-900"
              >
                <Square className="h-3 w-3 fill-current" />
                <span className="whitespace-nowrap">Stoppen</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={(!text.trim() && sources.length === 0 && images.length === 0) || parsingCount > 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#163D6B] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Send className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">Senden</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
