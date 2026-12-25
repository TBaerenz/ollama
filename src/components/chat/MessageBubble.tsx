import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  FileText,
  GitCompare,
  ImagePlus,
  Loader2,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import type { ChatMessage, ImageAttachment } from '../../types/chat';
import { formatTimeDe } from '../../utils/id';
import { splitWorksheetPayload } from '../../utils/worksheetParser';

interface MessageBubbleProps {
  message: ChatMessage;
  onOpenWorksheet: (worksheetId: string) => void;
  onRetryWorksheet?: (message: ChatMessage) => void;
  onInsertImageToWorksheet?: (image: ImageAttachment) => void;
  onOpenDiff?: (message: ChatMessage) => void;
  onUndoAiChange?: (message: ChatMessage) => void;
  isWorksheetMissingLocally?: boolean;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  onOpenWorksheet,
  onRetryWorksheet,
  onInsertImageToWorksheet,
  onOpenDiff,
  onUndoAiChange,
  isWorksheetMissingLocally,
}) => {
  const [copied, setCopied] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);

  const isUser = message.role === 'user';
  const split = isUser
    ? { visibleText: message.content, hasOpenTag: false, isComplete: false, rawJson: null }
    : splitWorksheetPayload(message.content);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(split.visibleText || message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[82%] space-y-2 rounded-2xl rounded-br-md bg-[#1D4E89] px-4 py-3 text-sm leading-relaxed text-white shadow-xs">
          {/* Source attachments */}
          {message.sources && message.sources.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-1">
              {message.sources.map((src) => (
                <div
                  key={src.id}
                  className="inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2 py-1 text-xs text-white"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[200px] truncate">{src.name}</span>
                  <span className="opacity-75 tabular-nums">
                    ({Math.round(src.charCount / 100) / 10}k Z.)
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Image attachments */}
          {message.images && message.images.length > 0 && (
            <div className="flex flex-wrap gap-2 pb-1">
              {message.images.map((img) => (
                <div key={img.id} className="group relative overflow-hidden rounded-lg border border-white/25 bg-white">
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    className="h-28 w-auto max-w-[200px] object-cover"
                  />
                  {onInsertImageToWorksheet && (
                    <button
                      type="button"
                      onClick={() => onInsertImageToWorksheet(img)}
                      title="In Arbeitsblatt einfügen"
                      className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded bg-[#18202C]/85 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100"
                    >
                      <ImagePlus className="h-3 w-3" />
                      <span>Ins Blatt</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {(message.imagesStrippedInCloud || message.sourcesStrippedInCloud) && (
            <div className="rounded-md bg-white/15 px-2.5 py-1 text-[11px] text-white/90">
              Platzsparender Cloud-Sync: Bild-/Rohtext-Anhänge bleiben nur auf dem ursprünglichen Gerät gespeichert.
            </div>
          )}

          <p className="whitespace-pre-wrap break-words">{message.content}</p>
          <div className="text-right text-[11px] text-white/65 tabular-nums">
            {formatTimeDe(message.timestamp)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex justify-start">
      <div className="w-full max-w-[92%] space-y-2.5">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold text-[#18202C]">Lokales Modell</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatTimeDe(message.timestamp)}</span>
          {!message.isStreaming && split.visibleText && (
            <button
              type="button"
              onClick={handleCopy}
              className="ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-500 opacity-0 transition-opacity hover:bg-slate-200/70 hover:text-slate-900 group-hover:opacity-100 focus-visible:opacity-100"
            >
              {copied ? <Check className="h-3 w-3 text-[#0F766E]" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? 'Kopiert' : 'Kopieren'}</span>
            </button>
          )}
        </div>

        {/* Assistant visible text */}
        {message.isError ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div className="whitespace-pre-wrap">{message.content}</div>
          </div>
        ) : (
          <div className="text-sm leading-relaxed text-[#18202C]">
            {split.visibleText ? (
              <div className="chat-markdown">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                  {split.visibleText}
                </ReactMarkdown>
              </div>
            ) : message.isStreaming && !split.hasOpenTag ? (
              <div className="inline-flex items-center gap-2 text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Antwort wird lokal generiert...</span>
              </div>
            ) : null}
          </div>
        )}

        {/* Worksheet generating card */}
        {(message.isWorksheetGenerating || (message.isStreaming && split.hasOpenTag && !split.isComplete)) && (
          <div className="flex items-center gap-3 rounded-xl border border-[#1D4E89]/25 bg-[#1D4E89]/5 px-4 py-3">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#1D4E89]" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-[#18202C]">Arbeitsblatt wird erstellt...</div>
              <div className="text-xs text-slate-600">
                Strukturierte Aufgabenbausteine werden lokal aufgebaut und gleich im Studio geöffnet.
              </div>
            </div>
          </div>
        )}

        {/* Completed worksheet card with optional Diff / Undo controls */}
        {!message.isWorksheetGenerating && message.worksheetId && (
          <div className="flex flex-col gap-2.5 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/5 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileText className="h-5 w-5 shrink-0 text-[#0F766E]" />
                <div>
                  <div className="text-sm font-semibold text-[#18202C]">
                    {isWorksheetMissingLocally
                      ? 'Arbeitsblatt bereit zur Erzeugung'
                      : message.aiReverted
                      ? 'KI-Änderung rückgängig gemacht'
                      : message.revisedBlockId
                      ? 'Einzelnes Element überarbeitet'
                      : message.previousWorksheet
                      ? 'Arbeitsblatt aktualisiert'
                      : 'Arbeitsblatt bereit'}
                  </div>
                  <div className="text-xs text-slate-600">
                    {isWorksheetMissingLocally
                      ? 'Wurde platzsparend aus der Cloud geladen — klicke rechts, um es jetzt lokal zu erzeugen.'
                      : message.aiReverted
                      ? 'Die vorherige Version des Arbeitsblatts wurde wiederhergestellt.'
                      : message.revisedBlockId
                      ? 'Nur das ausgewählte Element wurde ersetzt; alle anderen blieben unverändert.'
                      : 'Du kannst es rechts direkt bearbeiten, umsortieren oder als PDF/Word exportieren.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenWorksheet(message.worksheetId!)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-[#0D625B]"
              >
                <span>{isWorksheetMissingLocally ? 'Jetzt erzeugen & öffnen' : 'Im Studio öffnen'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {message.previousWorksheet && message.updatedWorksheetSnapshot && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[#0F766E]/15 pt-2">
                {onOpenDiff && (
                  <button
                    type="button"
                    onClick={() => onOpenDiff(message)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D4E89]/35 bg-white px-2.5 py-1 text-xs font-semibold text-[#1D4E89] transition-colors hover:bg-[#1D4E89]/5"
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    <span>Änderungen vergleichen (Diff)</span>
                  </button>
                )}
                {onUndoAiChange && !message.aiReverted && (
                  <button
                    type="button"
                    onClick={() => onUndoAiChange(message)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-red-400 hover:text-red-700"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Rückgängig</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Worksheet JSON parse error card with retry & raw inspection */}
        {message.worksheetError && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="flex-1 space-y-2">
                <div className="font-semibold">Arbeitsblatt konnte nicht vollständig gelesen werden</div>
                <p className="text-xs leading-relaxed text-amber-900">{message.worksheetError}</p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {onRetryWorksheet && (
                    <button
                      type="button"
                      onClick={() => onRetryWorksheet(message)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-900"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Erneut versuchen</span>
                    </button>
                  )}
                  {message.rawWorksheetJson && (
                    <button
                      type="button"
                      onClick={() => setShowRawJson((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/70 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/60"
                    >
                      {showRawJson ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      <span>Rohdaten {showRawJson ? 'ausblenden' : 'anzeigen'}</span>
                    </button>
                  )}
                </div>
                {showRawJson && message.rawWorksheetJson && (
                  <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-amber-200 bg-white p-2.5 font-mono text-[11px] text-slate-800">
                    {message.rawWorksheetJson}
                  </pre>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
