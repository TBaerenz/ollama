import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  HelpCircle,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { ChatSession, FolderItem, OllamaModel } from '../../types/chat';
import type { WorksheetDocument } from '../../types/worksheet';
import type { DiskSyncUiState } from '../settings/SettingsModal';
import { formatDateDe } from '../../utils/id';

interface SidebarProps {
  chats: ChatSession[];
  activeChatId: string | null;
  worksheets: WorksheetDocument[];
  activeWorksheetId: string | null;
  folders: FolderItem[];
  models: OllamaModel[];
  selectedModel: string;
  modelsLoading: boolean;
  modelsError: string | null;
  isOpen: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onMoveChatToFolder: (chatId: string, folderId: string | null) => void;
  onNewWorksheet: () => void;
  onSelectWorksheet: (id: string) => void;
  onDeleteWorksheet: (id: string) => void;
  onMoveWorksheetToFolder: (worksheetId: string, folderId: string | null) => void;
  onCreateFolder: (name: string, scope: 'chats' | 'worksheets') => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onSelectModel: (model: string) => void;
  onRefreshModels: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onOpenCloud?: () => void;
  cloudLabel?: string;
  cloudConnected?: boolean;
  diskSync: DiskSyncUiState;
  onReconnectDiskFolder: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  chats,
  activeChatId,
  worksheets,
  activeWorksheetId,
  folders,
  models,
  selectedModel,
  modelsLoading,
  modelsError,
  isOpen,
  onClose,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  onMoveChatToFolder,
  onNewWorksheet,
  onSelectWorksheet,
  onDeleteWorksheet,
  onMoveWorksheetToFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onSelectModel,
  onRefreshModels,
  onOpenSettings,
  onOpenHelp,
  onOpenCloud,
  cloudLabel,
  cloudConnected,
  diskSync,
  onReconnectDiskFolder,
}) => {
  const [tab, setTab] = useState<'chats' | 'worksheets'>('chats');
  const [search, setSearch] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [moveMenuItemId, setMoveMenuItemId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  const scopeFolders = useMemo(
    () => folders.filter((f) => f.scope === tab),
    [folders, tab]
  );

  const normalizedSearch = search.trim().toLowerCase();

  const filteredChats = useMemo(
    () =>
      normalizedSearch
        ? chats.filter((c) => (c.title || '').toLowerCase().includes(normalizedSearch))
        : chats,
    [chats, normalizedSearch]
  );

  const filteredWorksheets = useMemo(
    () =>
      normalizedSearch
        ? worksheets.filter(
            (w) =>
              (w.title || '').toLowerCase().includes(normalizedSearch) ||
              (w.subject || '').toLowerCase().includes(normalizedSearch) ||
              (w.gradeLevel || '').toLowerCase().includes(normalizedSearch)
          )
        : worksheets,
    [worksheets, normalizedSearch]
  );

  if (!isOpen) return null;

  const toggleFolder = (id: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleConfirmCreateFolder = () => {
    const name = newFolderName.trim();
    if (name) {
      onCreateFolder(name, tab);
    }
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleConfirmRename = (id: string) => {
    const name = renameDraft.trim();
    if (name) {
      onRenameFolder(id, name);
    }
    setRenamingFolderId(null);
    setRenameDraft('');
  };

  const handleDropOnFolder = (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    setDragOverFolderId(null);
    const payload = e.dataTransfer.getData('application/x-lernstudio-item');
    if (!payload) return;
    try {
      const parsed = JSON.parse(payload) as { scope: 'chats' | 'worksheets'; id: string };
      if (parsed.scope === 'chats' && tab === 'chats') {
        onMoveChatToFolder(parsed.id, targetFolderId);
      } else if (parsed.scope === 'worksheets' && tab === 'worksheets') {
        onMoveWorksheetToFolder(parsed.id, targetFolderId);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  const renderChatRow = (chat: ChatSession) => {
    const active = chat.id === activeChatId;
    const isMenuOpen = moveMenuItemId === `chat_${chat.id}`;
    return (
      <li
        key={chat.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(
            'application/x-lernstudio-item',
            JSON.stringify({ scope: 'chats', id: chat.id })
          );
          e.dataTransfer.effectAllowed = 'move';
        }}
        className="group relative flex items-center"
      >
        <button
          type="button"
          onClick={() => onSelectChat(chat.id)}
          className={`flex w-full flex-col items-start rounded-lg px-2.5 py-2 pr-14 text-left transition-colors ${
            active
              ? 'bg-white text-[#18202C] shadow-xs'
              : 'text-slate-700 hover:bg-slate-200/60'
          }`}
        >
          <span className="w-full truncate text-xs font-medium">
            {chat.title || 'Neuer Chat'}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
            <span>{formatDateDe(chat.updatedAt)}</span>
            {chat.needsWorksheetGeneration ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#0F766E] font-medium">Blatt beim Öffnen</span>
              </>
            ) : chat.activeWorksheetId ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#1D4E89]">Arbeitsblatt</span>
              </>
            ) : null}
          </span>
        </button>

        <div className="absolute right-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {scopeFolders.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMoveMenuItemId(isMenuOpen ? null : `chat_${chat.id}`);
              }}
              title="In Ordner verschieben"
              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-[#1D4E89]"
            >
              <FolderInput className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteChat(chat.id);
            }}
            title="Chat löschen"
            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {isMenuOpen && (
          <div className="absolute right-1 top-full z-30 mt-0.5 min-w-[160px] rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
            <button
              type="button"
              onClick={() => {
                onMoveChatToFolder(chat.id, null);
                setMoveMenuItemId(null);
              }}
              className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 ${
                !chat.folderId ? 'font-semibold text-[#1D4E89]' : 'text-slate-700'
              }`}
            >
              <span>Ohne Ordner</span>
            </button>
            {scopeFolders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onMoveChatToFolder(chat.id, f.id);
                  setMoveMenuItemId(null);
                }}
                className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 ${
                  chat.folderId === f.id ? 'font-semibold text-[#1D4E89]' : 'text-slate-700'
                }`}
              >
                <Folder className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{f.name}</span>
              </button>
            ))}
          </div>
        )}
      </li>
    );
  };

  const renderWorksheetRow = (ws: WorksheetDocument) => {
    const active = ws.id === activeWorksheetId;
    const isMenuOpen = moveMenuItemId === `ws_${ws.id}`;
    return (
      <li
        key={ws.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(
            'application/x-lernstudio-item',
            JSON.stringify({ scope: 'worksheets', id: ws.id })
          );
          e.dataTransfer.effectAllowed = 'move';
        }}
        className="group relative flex items-center"
      >
        <button
          type="button"
          onClick={() => onSelectWorksheet(ws.id)}
          className={`flex w-full flex-col items-start rounded-lg px-2.5 py-2 pr-14 text-left transition-colors ${
            active
              ? 'bg-white text-[#18202C] shadow-xs'
              : 'text-slate-700 hover:bg-slate-200/60'
          }`}
        >
          <span className="w-full truncate text-xs font-medium">
            {ws.title || 'Unbenanntes Arbeitsblatt'}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
            {ws.subject && <span>{ws.subject}</span>}
            {ws.subject && ws.gradeLevel && <span aria-hidden="true">·</span>}
            {ws.gradeLevel && <span>{ws.gradeLevel}</span>}
            {(ws.subject || ws.gradeLevel) && <span aria-hidden="true">·</span>}
            <span>{ws.blocks.length} Bl.</span>
          </span>
        </button>

        <div className="absolute right-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {scopeFolders.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMoveMenuItemId(isMenuOpen ? null : `ws_${ws.id}`);
              }}
              title="In Ordner verschieben"
              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-[#1D4E89]"
            >
              <FolderInput className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteWorksheet(ws.id);
            }}
            title="Arbeitsblatt löschen"
            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {isMenuOpen && (
          <div className="absolute right-1 top-full z-30 mt-0.5 min-w-[160px] rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
            <button
              type="button"
              onClick={() => {
                onMoveWorksheetToFolder(ws.id, null);
                setMoveMenuItemId(null);
              }}
              className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 ${
                !ws.folderId ? 'font-semibold text-[#1D4E89]' : 'text-slate-700'
              }`}
            >
              <span>Ohne Ordner</span>
            </button>
            {scopeFolders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onMoveWorksheetToFolder(ws.id, f.id);
                  setMoveMenuItemId(null);
                }}
                className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 ${
                  ws.folderId === f.id ? 'font-semibold text-[#1D4E89]' : 'text-slate-700'
                }`}
              >
                <Folder className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{f.name}</span>
              </button>
            ))}
          </div>
        )}
      </li>
    );
  };

  const renderFolderSection = (
    folder: FolderItem,
    itemCount: number,
    children: React.ReactNode
  ) => {
    const collapsed = Boolean(collapsedFolders[folder.id]) && !normalizedSearch;
    const isDropTarget = dragOverFolderId === folder.id;
    const isRenaming = renamingFolderId === folder.id;

    return (
      <div
        key={folder.id}
        onDragOver={(e) => {
          e.preventDefault();
          if (dragOverFolderId !== folder.id) setDragOverFolderId(folder.id);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDragOverFolderId(null);
          }
        }}
        onDrop={(e) => handleDropOnFolder(e, folder.id)}
        className={`rounded-lg transition-colors ${
          isDropTarget ? 'bg-[#1D4E89]/12 ring-1 ring-[#1D4E89]' : ''
        }`}
      >
        <div className="group/f flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-slate-200/70">
          {isRenaming ? (
            <input
              type="text"
              autoFocus
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => handleConfirmRename(folder.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirmRename(folder.id);
                if (e.key === 'Escape') setRenamingFolderId(null);
              }}
              className="w-full rounded border border-[#1D4E89] bg-white px-2 py-0.5 text-xs focus:outline-none"
            />
          ) : (
            <>
              <button
                type="button"
                onClick={() => toggleFolder(folder.id)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-semibold text-slate-700"
              >
                {collapsed ? (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
                {collapsed ? (
                  <Folder className="h-3.5 w-3.5 shrink-0 text-[#1D4E89]" />
                ) : (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#1D4E89]" />
                )}
                <span className="truncate">{folder.name}</span>
                <span className="ml-auto text-[11px] font-normal text-slate-400 tabular-nums">
                  {itemCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRenamingFolderId(folder.id);
                  setRenameDraft(folder.name);
                }}
                title="Ordner umbenennen"
                className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:text-slate-800 group-hover/f:opacity-100"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteFolder(folder.id)}
                title="Ordner löschen (Inhalte bleiben erhalten)"
                className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:text-red-600 group-hover/f:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
        {!collapsed && (
          <div className="ml-3 border-l border-slate-300/70 pl-1.5 pb-1">
            {itemCount === 0 ? (
              <div className="px-2 py-1.5 text-[11px] text-slate-400">
                Einträge hierher ziehen
              </div>
            ) : (
              <ul className="space-y-0.5">{children}</ul>
            )}
          </div>
        )}
      </div>
    );
  };

  const validFolderIds = new Set(scopeFolders.map((f) => f.id));
  const unfiledChats = filteredChats.filter((c) => !c.folderId || !validFolderIds.has(c.folderId));
  const unfiledWorksheets = filteredWorksheets.filter(
    (w) => !w.folderId || !validFolderIds.has(w.folderId)
  );

  return (
    <aside className="no-print flex h-full w-72 shrink-0 flex-col border-r border-[#E2E6EC] bg-[#EEF1F5] text-[#18202C]">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-[#E2E6EC] px-4 py-3.5">
        <span className="flex items-center gap-2 whitespace-nowrap text-base font-bold tracking-tight text-[#18202C]">
          <img src="./favicon.svg" alt="" className="h-6 w-6 rounded-md" />
          <span>OllamaLokal</span>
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
            onClick={() => {
              setTab('chats');
              setMoveMenuItemId(null);
            }}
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
            onClick={() => {
              setTab('worksheets');
              setMoveMenuItemId(null);
            }}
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

        {/* Search + New Folder row */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtern..."
              className="w-full rounded-md border border-slate-300/80 bg-white/80 py-1 pl-7 pr-2 text-xs text-[#18202C] placeholder:text-slate-400 focus:border-[#1D4E89] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setCreatingFolder((prev) => !prev)}
            title="Neuen Ordner anlegen"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300/80 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-[#1D4E89] hover:text-[#1D4E89]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        {creatingFolder && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirmCreateFolder();
                if (e.key === 'Escape') {
                  setCreatingFolder(false);
                  setNewFolderName('');
                }
              }}
              placeholder="Ordnername (z. B. Klasse 7 Bio)"
              className="flex-1 rounded-md border border-[#1D4E89] bg-white px-2 py-1 text-xs focus:outline-none"
            />
            <button
              type="button"
              onClick={handleConfirmCreateFolder}
              className="rounded-md bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#163D6B]"
            >
              OK
            </button>
          </div>
        )}
      </div>

      {/* Scrollable list with folders */}
      <div
        className="mt-2 flex-1 space-y-2 overflow-y-auto px-2 pb-3"
        onClick={() => {
          if (moveMenuItemId) setMoveMenuItemId(null);
        }}
      >
        {tab === 'worksheets' && (
          <button
            type="button"
            onClick={onNewWorksheet}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white/60 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-[#1D4E89] hover:bg-white hover:text-[#1D4E89]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Leeres Arbeitsblatt anlegen</span>
          </button>
        )}

        {/* Folders */}
        {scopeFolders.length > 0 && (
          <div className="space-y-1">
            {scopeFolders.map((folder) => {
              if (tab === 'chats') {
                const items = filteredChats.filter((c) => c.folderId === folder.id);
                return renderFolderSection(folder, items.length, items.map(renderChatRow));
              }
              const items = filteredWorksheets.filter((w) => w.folderId === folder.id);
              return renderFolderSection(folder, items.length, items.map(renderWorksheetRow));
            })}
          </div>
        )}

        {/* Unfiled drop zone */}
        <div
          onDragOver={(e) => {
            if (scopeFolders.length > 0) {
              e.preventDefault();
              setDragOverFolderId('__root__');
            }
          }}
          onDragLeave={() => setDragOverFolderId(null)}
          onDrop={(e) => handleDropOnFolder(e, null)}
          className={`rounded-lg transition-colors ${
            dragOverFolderId === '__root__' ? 'bg-[#1D4E89]/10 ring-1 ring-[#1D4E89]/50' : ''
          }`}
        >
          {scopeFolders.length > 0 && (
            <div className="px-2 pb-1 text-[11px] font-medium text-slate-500">
              Ohne Ordner
            </div>
          )}

          {tab === 'chats' ? (
            unfiledChats.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                {scopeFolders.length > 0
                  ? 'Keine losen Chats.'
                  : normalizedSearch
                  ? 'Keine Treffer.'
                  : 'Noch keine Chats vorhanden.'}
              </div>
            ) : (
              <ul className="space-y-0.5">{unfiledChats.map(renderChatRow)}</ul>
            )
          ) : unfiledWorksheets.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-500">
              {scopeFolders.length > 0
                ? 'Keine losen Arbeitsblätter.'
                : normalizedSearch
                ? 'Keine Treffer.'
                : 'Gespeicherte Arbeitsblätter erscheinen hier.'}
            </div>
          ) : (
            <ul className="space-y-0.5">{unfiledWorksheets.map(renderWorksheetRow)}</ul>
          )}
        </div>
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

        {diskSync.folderName && (
          <button
            type="button"
            onClick={() =>
              diskSync.permission === 'granted' ? onOpenSettings() : onReconnectDiskFolder()
            }
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              diskSync.permission === 'granted'
                ? 'bg-[#ECFDF5] text-[#0F766E] hover:bg-[#D1FAE5]'
                : 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {diskSync.permission === 'granted'
                  ? diskSync.isSaving
                    ? `Speichere in ${diskSync.folderName}...`
                    : `Auto-Save: ${diskSync.folderName}`
                  : `Sync fortsetzen: ${diskSync.folderName}`}
              </span>
            </span>
          </button>
        )}

        {onOpenCloud && (
          <button
            type="button"
            onClick={onOpenCloud}
            className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              cloudConnected
                ? 'border-[#0F766E]/35 bg-[#ECFDF5] text-[#064E3B] hover:bg-[#D1FAE5]'
                : 'border-slate-200 bg-white text-slate-700 hover:border-[#1D4E89]/50 hover:text-[#1D4E89]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2 whitespace-nowrap">
              <Cloud
                className={`h-3.5 w-3.5 shrink-0 ${
                  cloudConnected ? 'text-[#0F766E]' : 'text-[#1D4E89]'
                }`}
              />
              <span className="truncate">{cloudLabel ?? 'Cloud-Sync (Supabase)'}</span>
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenHelp}
          className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-[#1D4E89]/50 hover:text-[#1D4E89]"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <HelpCircle className="h-3.5 w-3.5 text-[#1D4E89]" />
            PowerShell-Anleitung & Hilfe
          </span>
        </button>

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
