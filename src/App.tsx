import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveAs } from 'file-saver';
import type {
  AppSettings,
  ChatMessage,
  ChatSession,
  FolderItem,
  ImageAttachment,
  OllamaModel,
  SourceAttachment,
} from './types/chat';
import type { WorksheetBlock, WorksheetDocument, WorksheetViewMode } from './types/worksheet';
import {
  DEFAULT_SETTINGS,
  loadActiveChatId,
  loadChats,
  loadFolders,
  loadSettings,
  loadWorksheets,
  saveActiveChatId,
  saveChats,
  saveFolders,
  saveSettings,
  saveWorksheets,
} from './services/storage';
import {
  fetchOllamaModels,
  streamOllamaChat,
  supportsVision,
  type OllamaApiMessage,
} from './services/ollamaClient';
import { buildSystemPrompt } from './utils/prompts';
import { parseWorksheetJson, splitWorksheetPayload } from './utils/worksheetParser';
import { exportWorksheetToDocx } from './utils/exportDocx';
import { generateId } from './utils/id';
import { Sidebar } from './components/chat/Sidebar';
import { ChatView } from './components/chat/ChatView';
import { WorksheetStudio } from './components/worksheet/WorksheetStudio';
import { createEmptyWorksheet, getBlockTypeLabel } from './components/worksheet/defaultBlocks';
import {
  checkFolderHasBackup,
  clearDirectoryHandle,
  loadDirectoryHandle,
  loadFromLocalFolder,
  pickLocalFolder,
  requestPersistentStorage,
  syncAllToLocalFolder,
  verifyFolderPermission,
  type DirectoryHandleLike,
} from './services/localFolderSync';
import { SettingsModal, type DiskSyncUiState } from './components/settings/SettingsModal';

function createNewChatSession(model?: string): ChatSession {
  const now = new Date().toISOString();
  return {
    id: generateId('chat'),
    title: 'Neuer Chat',
    createdAt: now,
    updatedAt: now,
    messages: [],
    model,
  };
}

export const App: React.FC = () => {
  const [hydrated, setHydrated] = useState(false);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [worksheets, setWorksheets] = useState<WorksheetDocument[]>([]);
  const [activeWorksheetId, setActiveWorksheetId] = useState<string | null>(null);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [models, setModels] = useState<OllamaModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState('');

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [worksheetMode, setWorksheetMode] = useState(false);
  const [viewMode, setViewMode] = useState<WorksheetViewMode>('student');
  const [isStreaming, setIsStreaming] = useState(false);
  const [reviseBlock, setReviseBlock] = useState<WorksheetBlock | null>(null);
  const [diskSync, setDiskSync] = useState<DiskSyncUiState>({
    folderName: null,
    permission: 'none',
    lastSavedAt: null,
    isSaving: false,
    error: null,
    isPersistentStorage: false,
  });

  const abortControllerRef = useRef<AbortController | null>(null);
  const folderHandleRef = useRef<DirectoryHandleLike | null>(null);
  const syncInFlightRef = useRef(false);
  const syncQueuedRef = useRef(false);
  const latestPayloadRef = useRef({ chats, worksheets, folders, settings });
  latestPayloadRef.current = { chats, worksheets, folders, settings };

  // Hydrate all state from IndexedDB on startup
  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedChats, loadedWorksheets, loadedFolders, loadedSettings, loadedActiveChatId] =
        await Promise.all([
          loadChats(),
          loadWorksheets(),
          loadFolders(),
          loadSettings(),
          loadActiveChatId(),
        ]);
      if (!active) return;

      setSettings(loadedSettings);
      setWorksheets(loadedWorksheets);
      setFolders(loadedFolders);

      if (loadedChats.length > 0) {
        setChats(loadedChats);
        const matching = loadedChats.find((c) => c.id === loadedActiveChatId) ?? loadedChats[0];
        setActiveChatId(matching.id);
        if (matching.model) setSelectedModel(matching.model);
        else if (loadedSettings.defaultModel) setSelectedModel(loadedSettings.defaultModel);
        if (matching.activeWorksheetId && loadedWorksheets.some((w) => w.id === matching.activeWorksheetId)) {
          setActiveWorksheetId(matching.activeWorksheetId);
        }
      } else {
        const fresh = createNewChatSession(loadedSettings.defaultModel);
        setChats([fresh]);
        setActiveChatId(fresh.id);
        setSelectedModel(loadedSettings.defaultModel);
      }
      setHydrated(true);

      // Request persistent browser storage & restore previously chosen disk folder handle
      const [isPersisted, savedHandle] = await Promise.all([
        requestPersistentStorage(),
        loadDirectoryHandle(),
      ]);
      if (!active) return;

      if (savedHandle) {
        folderHandleRef.current = savedHandle;
        const perm = await verifyFolderPermission(savedHandle, false);
        if (!active) return;
        setDiskSync((prev) => ({
          ...prev,
          isPersistentStorage: isPersisted,
          folderName: savedHandle.name,
          permission: perm,
          error: null,
        }));
      } else {
        setDiskSync((prev) => ({
          ...prev,
          isPersistentStorage: isPersisted,
        }));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist changes to IndexedDB
  useEffect(() => {
    if (!hydrated) return;
    void saveChats(chats);
  }, [chats, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void saveWorksheets(worksheets);
  }, [worksheets, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void saveFolders(folders);
  }, [folders, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void saveSettings(settings);
  }, [settings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    void saveActiveChatId(activeChatId);
  }, [activeChatId, hydrated]);

  // Synchronize all data to the user-selected local disk folder
  const runDiskSync = useCallback(async (handleOverride?: DirectoryHandleLike | null) => {
    const handle = handleOverride ?? folderHandleRef.current;
    if (!handle) return;

    if (syncInFlightRef.current) {
      syncQueuedRef.current = true;
      return;
    }

    syncInFlightRef.current = true;
    setDiskSync((prev) => ({ ...prev, isSaving: true, error: null }));

    try {
      const { chats: c, worksheets: w, folders: f, settings: s } = latestPayloadRef.current;
      const result = await syncAllToLocalFolder(handle, {
        version: 1,
        exportedAt: new Date().toISOString(),
        chats: c,
        worksheets: w,
        folders: f,
        settings: s,
      });
      setDiskSync((prev) => ({
        ...prev,
        folderName: handle.name,
        permission: 'granted',
        lastSavedAt: result.savedAt,
        isSaving: false,
        error: null,
      }));
    } catch (err) {
      setDiskSync((prev) => ({
        ...prev,
        isSaving: false,
        error:
          err instanceof Error
            ? `Speichern fehlgeschlagen: ${err.message}`
            : 'Speichern im lokalen Ordner fehlgeschlagen.',
      }));
    } finally {
      syncInFlightRef.current = false;
      if (syncQueuedRef.current && folderHandleRef.current) {
        syncQueuedRef.current = false;
        void runDiskSync(folderHandleRef.current);
      }
    }
  }, []);

  // Debounced automatic disk backup on every data change
  useEffect(() => {
    if (!hydrated || !folderHandleRef.current || diskSync.permission !== 'granted') return;
    const timer = window.setTimeout(() => {
      void runDiskSync();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [hydrated, chats, worksheets, folders, settings, diskSync.permission, runDiskSync]);

  const applyRestoredPayload = useCallback(
    (payload: NonNullable<Awaited<ReturnType<typeof loadFromLocalFolder>>>) => {
      const nextChats =
        payload.chats.length > 0 ? payload.chats : [createNewChatSession(selectedModel)];
      setChats(nextChats);
      setActiveChatId(nextChats[0].id);
      setWorksheets(payload.worksheets);
      setFolders(payload.folders);
      if (payload.settings) {
        setSettings((prev) => ({ ...prev, ...payload.settings }));
      }
      setActiveWorksheetId(null);
      setIsStudioOpen(false);
      setReviseBlock(null);
    },
    [selectedModel]
  );

  const handlePickDiskFolder = useCallback(async () => {
    try {
      const handle = await pickLocalFolder();
      if (!handle) return;

      folderHandleRef.current = handle;
      setDiskSync((prev) => ({
        ...prev,
        folderName: handle.name,
        permission: 'granted',
        error: null,
      }));

      const hasBackup = await checkFolderHasBackup(handle);
      const workspaceEmpty =
        worksheets.length === 0 && chats.length <= 1 && (chats[0]?.messages.length ?? 0) === 0;

      if (hasBackup && workspaceEmpty) {
        const restored = await loadFromLocalFolder(handle);
        if (restored) {
          applyRestoredPayload(restored);
          setDiskSync((prev) => ({
            ...prev,
            folderName: handle.name,
            permission: 'granted',
            lastSavedAt: restored.exportedAt,
            error: null,
          }));
          return;
        }
      }

      await runDiskSync(handle);
    } catch (err) {
      setDiskSync((prev) => ({
        ...prev,
        error:
          err instanceof Error
            ? err.message
            : 'Ordner konnte nicht ausgewählt werden.',
      }));
    }
  }, [applyRestoredPayload, chats, runDiskSync, worksheets.length]);

  const handleReconnectDiskFolder = useCallback(async () => {
    const handle = folderHandleRef.current;
    if (!handle) return;
    const perm = await verifyFolderPermission(handle, true);
    setDiskSync((prev) => ({
      ...prev,
      permission: perm,
      error:
        perm === 'granted'
          ? null
          : 'Ordnerzugriff wurde nicht erteilt. Bitte wähle den Ordner erneut aus.',
    }));
    if (perm === 'granted') {
      await runDiskSync(handle);
    }
  }, [runDiskSync]);

  const handleSyncNowToDisk = useCallback(async () => {
    const handle = folderHandleRef.current;
    if (!handle) return;
    const perm = await verifyFolderPermission(handle, true);
    if (perm !== 'granted') {
      setDiskSync((prev) => ({
        ...prev,
        permission: perm,
        error: 'Bitte erteile zuerst Schreibzugriff auf den ausgewählten Ordner.',
      }));
      return;
    }
    await runDiskSync(handle);
  }, [runDiskSync]);

  const handleRestoreFromDisk = useCallback(async () => {
    const handle = folderHandleRef.current;
    if (!handle) return;
    const perm = await verifyFolderPermission(handle, true);
    if (perm !== 'granted') {
      setDiskSync((prev) => ({
        ...prev,
        permission: perm,
        error: 'Kein Lesezugriff auf den Ordner. Bitte Zugriff reaktivieren.',
      }));
      return;
    }

    const restored = await loadFromLocalFolder(handle);
    if (!restored) {
      setDiskSync((prev) => ({
        ...prev,
        error: 'In diesem Ordner wurde keine „lernstudio-backup.json“ gefunden.',
      }));
      return;
    }

    applyRestoredPayload(restored);
    setDiskSync((prev) => ({
      ...prev,
      permission: 'granted',
      lastSavedAt: restored.exportedAt,
      error: null,
    }));
  }, [applyRestoredPayload]);

  const handleDisconnectDiskFolder = useCallback(async () => {
    await clearDirectoryHandle();
    folderHandleRef.current = null;
    syncQueuedRef.current = false;
    setDiskSync((prev) => ({
      ...prev,
      folderName: null,
      permission: 'none',
      lastSavedAt: null,
      isSaving: false,
      error: null,
    }));
  }, []);

  // Load Ollama models
  const refreshModels = useCallback(async (overrideSettings?: AppSettings) => {
    setModelsLoading(true);
    setModelsError(null);
    try {
      const list = await fetchOllamaModels(overrideSettings ?? settings);
      setModels(list);
      if (list.length > 0) {
        setSelectedModel((prev) => {
          if (prev && list.some((m) => m.name === prev)) return prev;
          if (settings.defaultModel && list.some((m) => m.name === settings.defaultModel)) {
            return settings.defaultModel;
          }
          return list[0].name;
        });
      }
    } catch (err) {
      setModels([]);
      setModelsError(err instanceof Error ? err.message : 'Ollama nicht erreichbar');
    } finally {
      setModelsLoading(false);
    }
  }, [settings]);

  useEffect(() => {
    if (!hydrated) return;
    void refreshModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, settings.useProxy, settings.ollamaBaseUrl]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId]
  );

  const activeWorksheet = useMemo(
    () => worksheets.find((w) => w.id === activeWorksheetId) ?? null,
    [worksheets, activeWorksheetId]
  );

  const currentModelObj = useMemo(
    () => models.find((m) => m.name === selectedModel) ?? null,
    [models, selectedModel]
  );

  const modelHasVision = useMemo(() => supportsVision(currentModelObj), [currentModelObj]);

  const updateActiveWorksheet = useCallback(
    (updater: (ws: WorksheetDocument) => WorksheetDocument) => {
      if (!activeWorksheetId) return;
      setWorksheets((prev) =>
        prev.map((ws) => (ws.id === activeWorksheetId ? updater(ws) : ws))
      );
    },
    [activeWorksheetId]
  );

  const handleNewChat = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    const fresh = createNewChatSession(selectedModel);
    setChats((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    setReviseBlock(null);
    setIsStudioOpen(false);
    setActiveWorksheetId(null);
  };

  const handleSelectChat = (id: string) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    setActiveChatId(id);
    setReviseBlock(null);
    const target = chats.find((c) => c.id === id);
    if (target?.model && models.some((m) => m.name === target.model)) {
      setSelectedModel(target.model);
    }
    if (target?.activeWorksheetId && worksheets.some((w) => w.id === target.activeWorksheetId)) {
      setActiveWorksheetId(target.activeWorksheetId);
      setIsStudioOpen(true);
    }
  };

  const handleDeleteChat = (id: string) => {
    setChats((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (id === activeChatId) {
        if (remaining.length > 0) {
          setActiveChatId(remaining[0].id);
        } else {
          const fresh = createNewChatSession(selectedModel);
          setActiveChatId(fresh.id);
          return [fresh];
        }
      }
      return remaining;
    });
  };

  const handleNewWorksheet = () => {
    const ws = createEmptyWorksheet();
    setWorksheets((prev) => [ws, ...prev]);
    setActiveWorksheetId(ws.id);
    setIsStudioOpen(true);
    if (activeChatId) {
      setChats((prev) =>
        prev.map((c) => (c.id === activeChatId ? { ...c, activeWorksheetId: ws.id } : c))
      );
    }
  };

  const handleSelectWorksheet = (id: string) => {
    setActiveWorksheetId(id);
    setIsStudioOpen(true);
  };

  const handleDeleteWorksheet = (id: string) => {
    setWorksheets((prev) => prev.filter((w) => w.id !== id));
    if (activeWorksheetId === id) {
      setActiveWorksheetId(null);
      setIsStudioOpen(false);
    }
  };

  const handleInsertImageToWorksheet = (image: ImageAttachment) => {
    const newBlock: WorksheetBlock = {
      id: generateId('blk'),
      type: 'image',
      src: image.dataUrl,
      alt: image.name.replace(/\.[^.]+$/, ''),
      caption: '',
      size: 75,
      alignment: 'center',
      border: true,
      width: 'full',
    };

    if (activeWorksheet) {
      setWorksheets((prev) =>
        prev.map((w) =>
          w.id === activeWorksheet.id
            ? { ...w, dateUpdated: new Date().toISOString(), blocks: [...w.blocks, newBlock] }
            : w
        )
      );
      setIsStudioOpen(true);
    } else {
      const ws = createEmptyWorksheet();
      ws.blocks = [...ws.blocks, newBlock];
      setWorksheets((prev) => [ws, ...prev]);
      setActiveWorksheetId(ws.id);
      setIsStudioOpen(true);
    }
  };

  const buildApiMessages = (
    chatMessages: ChatMessage[],
    useWorksheetMode: boolean,
    targetWorksheet: WorksheetDocument | null,
    targetReviseBlockId: string | null
  ): OllamaApiMessage[] => {
    const systemPrompt = buildSystemPrompt({
      worksheetModeEnabled: useWorksheetMode,
      customSystemPrompt: settings.customSystemPrompt,
      activeWorksheet: targetWorksheet,
      reviseBlockId: targetReviseBlockId,
    });

    const apiMessages: OllamaApiMessage[] = [{ role: 'system', content: systemPrompt }];

    for (const msg of chatMessages) {
      if (msg.role === 'system' || msg.isError) continue;
      let content = msg.content;

      if (msg.role === 'user' && msg.sources && msg.sources.length > 0) {
        const sourcesText = msg.sources
          .map(
            (s) =>
              `=== QUELLMATERIAL: ${s.name} ===\n${s.extractedText.slice(0, 24000)}\n=== ENDE QUELLE ===`
          )
          .join('\n\n');
        content = `${sourcesText}\n\n${content}`;
      }

      if (msg.role === 'assistant') {
        // Keep history concise by removing giant raw JSON tags (current worksheet is already in system prompt)
        const split = splitWorksheetPayload(content);
        content = split.hasOpenTag
          ? `${split.visibleText}\n[Hinweis: Strukturiertes Arbeitsblatt wurde im Studio aktualisiert.]`
          : content;
      }

      const apiMsg: OllamaApiMessage = { role: msg.role, content };
      if (msg.role === 'user' && msg.images && msg.images.length > 0 && modelHasVision) {
        apiMsg.images = msg.images.map((i) => i.base64);
      }
      apiMessages.push(apiMsg);
    }

    return apiMessages;
  };

  const sendMessage = async ({
    text,
    sources,
    images,
    forceWorksheetMode,
  }: {
    text: string;
    sources: SourceAttachment[];
    images: ImageAttachment[];
    forceWorksheetMode?: boolean;
  }) => {
    if (!activeChatId) return;

    const effectiveWorksheetMode = forceWorksheetMode ?? worksheetMode;
    const now = new Date().toISOString();

    const userMsg: ChatMessage = {
      id: generateId('msg'),
      role: 'user',
      content: text,
      timestamp: now,
      sources: sources.length > 0 ? sources : undefined,
      images: images.length > 0 ? images : undefined,
    };

    const assistantMsgId = generateId('msg');
    const placeholderAssistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: now,
      isStreaming: true,
    };

    const existingChat = chats.find((c) => c.id === activeChatId);
    const updatedHistory = [...(existingChat?.messages ?? []), userMsg];
    const shouldSetTitle = (existingChat?.messages.length ?? 0) === 0;
    const nextTitle = shouldSetTitle
      ? text.slice(0, 48).trim() + (text.length > 48 ? '...' : '')
      : existingChat?.title ?? 'Chat';

    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChatId
          ? {
              ...c,
              title: nextTitle,
              updatedAt: now,
              model: selectedModel,
              messages: [...c.messages, userMsg, placeholderAssistantMsg],
            }
          : c
      )
    );

    const targetWorksheet = isStudioOpen ? activeWorksheet : null;
    const targetReviseBlockId = reviseBlock?.id ?? null;
    const apiMessages = buildApiMessages(
      updatedHistory,
      effectiveWorksheetMode,
      targetWorksheet,
      targetReviseBlockId
    );

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);
    let openedSplitDuringStream = false;

    try {
      const fullText = await streamOllamaChat({
        settings,
        model: selectedModel,
        messages: apiMessages,
        temperature: settings.temperature,
        signal: controller.signal,
        onToken: (_token, accumulated) => {
          const split = splitWorksheetPayload(accumulated);

          if (split.hasOpenTag && !openedSplitDuringStream) {
            openedSplitDuringStream = true;
            setIsStudioOpen(true);
          }

          setChats((prev) =>
            prev.map((c) =>
              c.id === activeChatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            content: accumulated,
                            isWorksheetGenerating: split.hasOpenTag && !split.isComplete,
                          }
                        : m
                    ),
                  }
                : c
            )
          );
        },
      });

      const finalSplit = splitWorksheetPayload(fullText);
      let linkedWorksheetId: string | undefined;
      let worksheetError: string | undefined;
      let rawWorksheetJson: string | undefined;

      if (finalSplit.hasOpenTag && finalSplit.rawJson !== null) {
        rawWorksheetJson = finalSplit.rawJson;
        if (!finalSplit.isComplete) {
          worksheetError =
            'Die Antwort wurde beendet, bevor der </WORKSHEET_JSON>-Tag geschlossen wurde. Versuche es erneut oder wähle ein größeres Modell.';
        } else {
          const parsed = parseWorksheetJson(finalSplit.rawJson, targetWorksheet);
          if (parsed.document) {
            const doc = parsed.document;
            linkedWorksheetId = doc.id;
            setWorksheets((prev) => {
              const exists = prev.some((w) => w.id === doc.id);
              return exists ? prev.map((w) => (w.id === doc.id ? doc : w)) : [doc, ...prev];
            });
            setActiveWorksheetId(doc.id);
            setIsStudioOpen(true);
            setReviseBlock(null);
          } else {
            worksheetError = parsed.error ?? 'Arbeitsblatt-JSON konnte nicht verarbeitet werden.';
          }
        }
      }

      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChatId
            ? {
                ...c,
                updatedAt: new Date().toISOString(),
                activeWorksheetId: linkedWorksheetId ?? c.activeWorksheetId,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: fullText,
                        isStreaming: false,
                        isWorksheetGenerating: false,
                        worksheetId: linkedWorksheetId,
                        worksheetError,
                        rawWorksheetJson,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } catch (err) {
      const aborted = controller.signal.aborted;
      const errorText = aborted
        ? 'Generierung abgebrochen.'
        : err instanceof Error
        ? err.message
        : 'Fehler bei der Kommunikation mit lokalem Ollama.';

      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChatId
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: m.content ? `${m.content}\n\n*(${errorText})*` : errorText,
                        isStreaming: false,
                        isWorksheetGenerating: false,
                        isError: !aborted,
                      }
                    : m
                ),
              }
            : c
        )
      );
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleRetryWorksheet = (failedMessage: ChatMessage) => {
    if (!activeChat) return;
    const idx = activeChat.messages.findIndex((m) => m.id === failedMessage.id);
    const prevUser = idx > 0 ? activeChat.messages[idx - 1] : null;
    const prompt =
      prevUser?.role === 'user'
        ? `${prevUser.content}\n\nWICHTIG: Antworte mit einem strikt validen JSON-Objekt zwischen <WORKSHEET_JSON> und </WORKSHEET_JSON> ohne Kommentare oder Codefences.`
        : 'Bitte gib das Arbeitsblatt erneut als strikt valides JSON zwischen <WORKSHEET_JSON> und </WORKSHEET_JSON> aus.';
    void sendMessage({
      text: prompt,
      sources: prevUser?.sources ?? [],
      images: prevUser?.images ?? [],
      forceWorksheetMode: true,
    });
  };

  const handleExportJson = () => {
    if (!activeWorksheet) return;
    const blob = new Blob([JSON.stringify(activeWorksheet, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const safeName = (activeWorksheet.title || 'Arbeitsblatt')
      .replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g, '_')
      .slice(0, 60);
    saveAs(blob, `${safeName}.json`);
  };

  const handleImportJson = async (file: File) => {
    try {
      const content = await file.text();
      const parsed = parseWorksheetJson(content);
      if (parsed.document) {
        const imported: WorksheetDocument = {
          ...parsed.document,
          id: generateId('ws'),
          dateUpdated: new Date().toISOString(),
        };
        setWorksheets((prev) => [imported, ...prev]);
        setActiveWorksheetId(imported.id);
        setIsStudioOpen(true);
      }
    } catch {
      // invalid json ignored
    }
  };

  const handleExportPdf = () => {
    window.print();
  };

  const handleExportDocx = async () => {
    if (!activeWorksheet) return;
    await exportWorksheetToDocx(activeWorksheet, viewMode);
  };

  const handleClearAllData = () => {
    const fresh = createNewChatSession(selectedModel);
    setChats([fresh]);
    setActiveChatId(fresh.id);
    setWorksheets([]);
    setFolders([]);
    setActiveWorksheetId(null);
    setIsStudioOpen(false);
    setReviseBlock(null);
  };

  const handleCreateFolder = (name: string, scope: 'chats' | 'worksheets') => {
    const folder: FolderItem = {
      id: generateId('fld'),
      name,
      scope,
      createdAt: new Date().toISOString(),
    };
    setFolders((prev) => [...prev, folder]);
  };

  const handleRenameFolder = (id: string, name: string) => {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)));
  };

  const handleDeleteFolder = (id: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== id));
    setChats((prev) => prev.map((c) => (c.folderId === id ? { ...c, folderId: null } : c)));
    setWorksheets((prev) => prev.map((w) => (w.folderId === id ? { ...w, folderId: null } : w)));
  };

  const handleMoveChatToFolder = (chatId: string, folderId: string | null) => {
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, folderId } : c)));
  };

  const handleMoveWorksheetToFolder = (worksheetId: string, folderId: string | null) => {
    setWorksheets((prev) => prev.map((w) => (w.id === worksheetId ? { ...w, folderId } : w)));
  };

  const handleToggleStudio = () => {
    if (isStudioOpen) {
      setIsStudioOpen(false);
    } else {
      if (!activeWorksheet) {
        if (worksheets.length > 0) {
          setActiveWorksheetId(worksheets[0].id);
        } else {
          handleNewWorksheet();
          return;
        }
      }
      setIsStudioOpen(true);
    }
  };

  if (!hydrated) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F6F7F9] text-sm text-slate-500">
        Lade lokales Studio...
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#F6F7F9]">
      <Sidebar
        chats={chats}
        activeChatId={activeChatId}
        worksheets={worksheets}
        activeWorksheetId={activeWorksheetId}
        folders={folders}
        models={models}
        selectedModel={selectedModel}
        modelsLoading={modelsLoading}
        modelsError={modelsError}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        onMoveChatToFolder={handleMoveChatToFolder}
        onNewWorksheet={handleNewWorksheet}
        onSelectWorksheet={handleSelectWorksheet}
        onDeleteWorksheet={handleDeleteWorksheet}
        onMoveWorksheetToFolder={handleMoveWorksheetToFolder}
        onCreateFolder={handleCreateFolder}
        onRenameFolder={handleRenameFolder}
        onDeleteFolder={handleDeleteFolder}
        onSelectModel={(model) => {
          setSelectedModel(model);
          setSettings((prev) => ({ ...prev, defaultModel: model }));
          if (activeChatId) {
            setChats((prev) =>
              prev.map((c) => (c.id === activeChatId ? { ...c, model } : c))
            );
          }
        }}
        onRefreshModels={() => void refreshModels()}
        onOpenSettings={() => setIsSettingsOpen(true)}
        diskSync={diskSync}
        onReconnectDiskFolder={() => void handleReconnectDiskFolder()}
      />

      <main className="flex h-full min-w-0 flex-1 overflow-hidden">
        <div
          className={`no-print flex h-full min-w-0 flex-col transition-all ${
            isStudioOpen ? 'w-[40%] min-w-[340px] max-w-[540px] shrink-0' : 'flex-1'
          }`}
        >
          <ChatView
            messages={activeChat?.messages ?? []}
            isStreaming={isStreaming}
            worksheetMode={worksheetMode}
            onToggleWorksheetMode={() => setWorksheetMode((prev) => !prev)}
            onSend={(payload) => void sendMessage(payload)}
            onStop={() => abortControllerRef.current?.abort()}
            onOpenWorksheet={(id) => {
              setActiveWorksheetId(id);
              setIsStudioOpen(true);
            }}
            onRetryWorksheet={handleRetryWorksheet}
            onInsertImageToWorksheet={handleInsertImageToWorksheet}
            modelSupportsVision={modelHasVision}
            selectedModel={selectedModel}
            modelsError={modelsError}
            hasActiveWorksheet={Boolean(activeWorksheet)}
            isSidebarOpen={isSidebarOpen}
            onOpenSidebar={() => setIsSidebarOpen(true)}
            isStudioOpen={isStudioOpen}
            onToggleStudio={handleToggleStudio}
            onOpenSettings={() => setIsSettingsOpen(true)}
            reviseBlockLabel={
              reviseBlock ? `${getBlockTypeLabel(reviseBlock.type)} (${reviseBlock.id})` : null
            }
            onClearReviseBlock={() => setReviseBlock(null)}
          />
        </div>

        {isStudioOpen && activeWorksheet && (
          <WorksheetStudio
            worksheet={activeWorksheet}
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            onUpdateWorksheet={updateActiveWorksheet}
            zoom={settings.worksheetZoom}
            onChangeZoom={(z) => setSettings((prev) => ({ ...prev, worksheetZoom: z }))}
            showMargins={settings.showMargins}
            onToggleMargins={() =>
              setSettings((prev) => ({ ...prev, showMargins: !prev.showMargins }))
            }
            onExportPdf={handleExportPdf}
            onExportDocx={handleExportDocx}
            onExportJson={handleExportJson}
            onImportJson={(f) => void handleImportJson(f)}
            onCloseStudio={() => {
              setIsStudioOpen(false);
              setReviseBlock(null);
            }}
            onReviseBlockWithAI={(block) => {
              setReviseBlock(block);
              setWorksheetMode(true);
            }}
          />
        )}
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        diskSync={diskSync}
        onSave={(next) => {
          setSettings(next);
          void refreshModels(next);
        }}
        onClose={() => setIsSettingsOpen(false)}
        onClearAllData={handleClearAllData}
        onModelsUpdated={(list) => {
          setModels(list);
          setModelsError(null);
          if (list.length > 0 && !selectedModel) {
            setSelectedModel(list[0].name);
          }
        }}
        onPickDiskFolder={handlePickDiskFolder}
        onReconnectDiskFolder={handleReconnectDiskFolder}
        onSyncNowToDisk={handleSyncNowToDisk}
        onRestoreFromDisk={handleRestoreFromDisk}
        onDisconnectDiskFolder={handleDisconnectDiskFolder}
      />
    </div>
  );
};

export default App;
