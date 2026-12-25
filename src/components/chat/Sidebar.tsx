import React, { useState } from 'react';
import {
  FileText,
  MessageSquare,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  PanelLeftClose,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import type { ChatSession, OllamaModel } from '../../types/chat';
import type { WorksheetDocument } from '../../types/worksheet';
import { formatDateDe } from '../../utils/id';

interface SidebarProps {
  chats: ChatSession[];
  activeChatId: string | null;
  worksheets: WorksheetDocument[];
  activeWorksheetId: string | null;
  models: OllamaModel[];
  selectedModel: string;
  modelsLoading: boolean;
  modelsError: string | null;
  isOpen: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onNewWorksheet: () => void;
  onSelectWorksheet: (id: string) => void;
  onDeleteWorksheet: (id: string) => void;
  onSelectModel: (model: string) => void;
  onRefreshModels: () => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  chats,
  activeChatId,
  worksheets,
  activeWorksheetId,
  models,
  selectedModel,
  modelsLoading,
  modelsError,
  isOpen,
  onClose,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  onNewWorksheet,
  onSelectWorksheet,
  onDeleteWorksheet,
  onSelectModel,
  onRefreshModels,
  onOpenSettings,
}) => {
  const [tab, setTab] = useState<'chats' | 'worksheets'>('chats');

  if (!isOpen) return null;

  return (
    <aside className="no-print flex h-full w-72 shrink-0 flex-col border-r border-[#E2E6EC] bg-[#EEF1F5] text-[#18202C]">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-[#E2E6EC] px-4 py-3.5">
        <span className="whitespace-nowrap text-base font-bold tracking-tight text-[#18202C]">
          LernStudio Lokal
        </span>
        <button
          type="button"
          onClick={onClose}
          title="Seitenleiste einklappen"
          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4E89]"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary actions */}
      <div className="flex flex-col gap-2 px-3 pt-3">
        <button
          type="button"
          onClick={onNewChat}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4E89] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#163D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4E89] focus-visible:ring-offset-1"
        >
          <Plus className="h-4 w-4" />
          <span className="whitespace-nowrap">Neuer Chat</span>
        </button>

        {/* Segmented tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('chats')}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              tab === 'chats'
                ? 'bg-white text-[#18202C] shadow-xs'
                : 'text-slate-600 hover:text-[#18202C]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chats ({chats.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('worksheets')}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              tab === 'worksheets'
                ? 'bg-white text-[#18202C] shadow-xs'
                : 'text-slate-600 hover:text-[#18202C]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Blätter ({worksheets.length})</span>
          </button>
        </div>
      </div>

      {/* Scrollable list */}
      <div className="mt-2 flex-1 overflow-y-auto px-2 pb-3">
        {tab === 'chats' ? (
          chats.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-slate-500">
              Noch keine Chats vorhanden. Starte eine neue Unterhaltung.
            </div>
          ) : (
            <ul className="space-y-0.5">
              {chats.map((chat) => {
                const active = chat.id === activeChatId;
                return (
                  <li key={chat.id} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => onSelectChat(chat.id)}
                      className={`flex w-full flex-col items-start rounded-lg px-3 py-2 pr-9 text-left transition-colors ${
                        active
                          ? 'bg-white text-[#18202C] shadow-xs'
                          : 'text-slate-700 hover:bg-slate-200/60'
                      }`}
                    >
                      <span className="w-full truncate text-sm font-medium">
                        {chat.title || 'Neuer Chat'}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                        <span>{formatDateDe(chat.updatedAt)}</span>
                        {chat.activeWorksheetId && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1D4E89]">Arbeitsblatt</span>
                          </>
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteChat(chat.id);
                      }}
                      title="Chat löschen"
                      className="absolute right-1.5 rounded p-1.5 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onNewWorksheet}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white/60 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-[#1D4E89] hover:bg-white hover:text-[#1D4E89]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Leeres Arbeitsblatt anlegen</span>
            </button>

            {worksheets.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-slate-500">
                Gespeicherte Arbeitsblätter erscheinen hier automatisch.
              </div>
            ) : (
              <ul className="space-y-0.5">
                {worksheets.map((ws) => {
                  const active = ws.id === activeWorksheetId;
                  return (
                    <li key={ws.id} className="group relative flex items-center">
                      <button
                        type="button"
                        onClick={() => onSelectWorksheet(ws.id)}
                        className={`flex w-full flex-col items-start rounded-lg px-3 py-2 pr-9 text-left transition-colors ${
                          active
                            ? 'bg-white text-[#18202C] shadow-xs'
                            : 'text-slate-700 hover:bg-slate-200/60'
                        }`}
                      >
                        <span className="w-full truncate text-sm font-medium">
                          {ws.title || 'Unbenanntes Arbeitsblatt'}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                          {ws.subject && <span>{ws.subject}</span>}
                          {ws.subject && ws.gradeLevel && <span aria-hidden="true">·</span>}
                          {ws.gradeLevel && <span>{ws.gradeLevel}</span>}
                          {(ws.subject || ws.gradeLevel) && <span aria-hidden="true">·</span>}
                          <span>{ws.blocks.length} Blöcke</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteWorksheet(ws.id);
                        }}
                        title="Arbeitsblatt löschen"
                        className="absolute right-1.5 rounded p-1.5 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Model selection & connection state */}
      <div className="border-t border-[#E2E6EC] bg-[#E8ECF2]/70 px-3 py-3 space-y-2.5">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="ollama-model-select" className="text-xs font-medium text-slate-700">
              Lokales Ollama-Modell
            </label>
            <button
              type="button"
              onClick={onRefreshModels}
              disabled={modelsLoading}
              title="Modelle neu laden"
              className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${modelsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <select
            id="ollama-model-select"
            value={selectedModel}
            onChange={(e) => onSelectModel(e.target.value)}
            disabled={models.length === 0}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#18202C] focus:border-[#1D4E89] focus:outline-none focus:ring-2 focus:ring-[#1D4E89]/20 disabled:bg-slate-100 disabled:text-slate-500"
          >
            {models.length === 0 ? (
              <option value="">
                {modelsLoading ? 'Suche Modelle...' : 'Kein Modell verfügbar'}
              </option>
            ) : (
              models.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name}
                  {m.details?.parameter_size ? ` (${m.details.parameter_size})` : ''}
                </option>
              ))
            )}
          </select>

          <div className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug">
            {modelsError ? (
              <>
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span className="text-amber-800">
                  Ollama nicht erreichbar. Prüfe Einstellungen.
                </span>
              </>
            ) : models.length > 0 ? (
              <>
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                <span className="text-slate-600 tabular-nums">
                  {models.length} {models.length === 1 ? 'Modell' : 'Modelle'} lokal bereit
                </span>
              </>
            ) : (
              <>
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span className="text-slate-500">Nur lokale Verbindungen erlaubt</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full items-center justify-between rounded-lg border border-slate-300/80 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-[#18202C]"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Settings className="h-3.5 w-3.5 text-slate-500" />
            Einstellungen & Datenschutz
          </span>
          <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
        </button>
      </div>
    </aside>
  );
};
