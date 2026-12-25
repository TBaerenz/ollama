import React, { useEffect, useRef } from 'react';
import {
  FileText,
  PanelLeftOpen,
  PanelRightOpen,
  ShieldCheck,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import type { ChatMessage, ImageAttachment, SourceAttachment } from '../../types/chat';
import { MessageBubble } from './MessageBubble';
import { ChatComposer } from './ChatComposer';

interface ChatViewProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  worksheetMode: boolean;
  onToggleWorksheetMode: () => void;
  onSend: (payload: {
    text: string;
    sources: SourceAttachment[];
    images: ImageAttachment[];
  }) => void;
  onStop: () => void;
  onOpenWorksheet: (worksheetId: string) => void;
  onRetryWorksheet: (message: ChatMessage) => void;
  onInsertImageToWorksheet: (image: ImageAttachment) => void;
  onOpenDiff?: (message: ChatMessage) => void;
  onUndoAiChange?: (message: ChatMessage) => void;
  modelSupportsVision: boolean;
  selectedModel: string;
  modelsError: string | null;
  hasActiveWorksheet: boolean;
  isSidebarOpen: boolean;
  onOpenSidebar: () => void;
  isStudioOpen: boolean;
  onToggleStudio: () => void;
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
  localWorksheetIds?: string[];
  reviseBlockLabel?: string | null;
  onClearReviseBlock?: () => void;
}

const STARTER_PROMPTS = [
  {
    title: 'Arbeitsblatt Fotosynthese',
    prompt:
      'Erstelle mir ein strukturiertes Arbeitsblatt zum Thema Fotosynthese für Klasse 7 mit Infokasten, Lückentext inkl. Wortspeicher, Multiple-Choice und einer kurzen Transferfrage.',
    worksheet: true,
  },
  {
    title: 'Mathe-Übungsblatt Bruchrechnen',
    prompt:
      'Erstelle ein Übungsblatt zum Addieren und Kürzen von Brüchen für Klasse 6 mit Karo-Feld für Rechenwege, Zuordnungsaufgabe und Tabelle.',
    worksheet: true,
  },
  {
    title: 'Unterrichtsidee brainstromen',
    prompt:
      'Nenne mir drei aktivierende Einstiegsideen (jeweils ca. 5 Minuten) für eine Doppelstunde zum Thema Demokratie im Fach Politik.',
    worksheet: false,
  },
];

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  isStreaming,
  worksheetMode,
  onToggleWorksheetMode,
  onSend,
  onStop,
  onOpenWorksheet,
  onRetryWorksheet,
  onInsertImageToWorksheet,
  onOpenDiff,
  onUndoAiChange,
  modelSupportsVision,
  selectedModel,
  modelsError,
  hasActiveWorksheet,
  isSidebarOpen,
  onOpenSidebar,
  isStudioOpen,
  onToggleStudio,
  onOpenSettings,
  onOpenHelp,
  localWorksheetIds,
  reviseBlockLabel,
  onClearReviseBlock,
}) => {
  const wsIdSet = React.useMemo(() => new Set(localWorksheetIds ?? []), [localWorksheetIds]);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  return (
    <section className="no-print flex h-full min-w-0 flex-1 flex-col bg-white">
      {/* Clean top bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[#E2E6EC] px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {!isSidebarOpen && (
            <button
              type="button"
              onClick={onOpenSidebar}
              title="Seitenleiste öffnen"
              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#18202C]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          <span className="truncate whitespace-nowrap text-sm font-semibold text-[#18202C]">
            {isStudioOpen ? 'Assistent' : 'Lokaler KI-Chat'}
          </span>
          {selectedModel && (
            <span className="hidden truncate text-xs text-slate-500 sm:inline">
              · {selectedModel}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!isStudioOpen && (
            <button
              type="button"
              onClick={onToggleStudio}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:border-[#1D4E89] hover:text-[#1D4E89]"
            >
              <PanelRightOpen className="h-3.5 w-3.5" />
              <span>Arbeitsblatt-Studio</span>
            </button>
          )}
        </div>
      </header>

      {/* Ollama offline notice banner */}
      {modelsError && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>{modelsError}</span>
          </div>
          <div className="flex items-center gap-3">
            {onOpenHelp && (
              <button
                type="button"
                onClick={onOpenHelp}
                className="font-semibold underline underline-offset-2 hover:text-amber-950 whitespace-nowrap"
              >
                PowerShell-Hilfe
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              className="font-semibold underline underline-offset-2 hover:text-amber-950 whitespace-nowrap"
            >
              Einstellungen öffnen
            </button>
          </div>
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-8 text-center">
            <h1 className="text-balance text-2xl font-semibold tracking-tight text-[#18202C] sm:text-3xl">
              Lokaler Unterrichtsassistent & Arbeitsblatt-Studio
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">
              Stelle allgemeine Fragen, lade lokale PDF-, DOCX- oder Textquellen hoch oder bitte direkt um ein Arbeitsblatt. Alle Daten bleiben ausschließlich auf deinem Gerät.
            </p>

            <div className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
              <span>100 % lokal über Ollama</span>
              <span aria-hidden="true">·</span>
              <span>Speicherung in IndexedDB</span>
              <span aria-hidden="true">·</span>
              <span>Zero External Requests</span>
            </div>

            <div className="mt-8 grid w-full gap-3 sm:grid-cols-3 text-left">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => {
                    if (item.worksheet && !worksheetMode) {
                      onToggleWorksheetMode();
                    }
                    onSend({ text: item.prompt, sources: [], images: [] });
                  }}
                  className="flex flex-col justify-between rounded-xl border border-[#E2E6EC] bg-[#F8FAFC] p-3.5 text-left transition-colors hover:border-[#1D4E89]/50 hover:bg-white"
                >
                  <div>
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#1D4E89]">
                      {item.worksheet ? (
                        <FileText className="h-3.5 w-3.5" />
                      ) : (
                        <MessageSquare className="h-3.5 w-3.5" />
                      )}
                      <span>{item.worksheet ? 'Arbeitsblatt' : 'Chat'}</span>
                    </div>
                    <div className="text-sm font-medium text-[#18202C]">{item.title}</div>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {item.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                onOpenWorksheet={onOpenWorksheet}
                onRetryWorksheet={onRetryWorksheet}
                onInsertImageToWorksheet={onInsertImageToWorksheet}
                onOpenDiff={onOpenDiff}
                onUndoAiChange={onUndoAiChange}
                isWorksheetMissingLocally={Boolean(
                  msg.worksheetId && localWorksheetIds && !wsIdSet.has(msg.worksheetId)
                )}
              />
            ))}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Block revision indicator */}
      {reviseBlockLabel && (
        <div className="flex items-center justify-between border-t border-[#1D4E89]/20 bg-[#1D4E89]/5 px-4 py-1.5 text-xs text-[#1D4E89]">
          <span className="truncate font-medium">
            Nur dieses Element wird geändert (Rest bleibt unverändert): {reviseBlockLabel}
          </span>
          {onClearReviseBlock && (
            <button
              type="button"
              onClick={onClearReviseBlock}
              className="ml-3 whitespace-nowrap font-semibold hover:underline"
            >
              Aufheben
            </button>
          )}
        </div>
      )}

      {/* Composer */}
      <ChatComposer
        onSend={onSend}
        onStop={onStop}
        isStreaming={isStreaming}
        worksheetMode={worksheetMode}
        onToggleWorksheetMode={onToggleWorksheetMode}
        modelSupportsVision={modelSupportsVision}
        hasActiveWorksheet={hasActiveWorksheet}
        onInsertImageToWorksheet={onInsertImageToWorksheet}
      />
    </section>
  );
};
