import { get, set } from 'idb-keyval';
import type { AppSettings, ChatSession, FolderItem } from '../types/chat';
import type { WorksheetDocument } from '../types/worksheet';

const KEYS = {
  CHATS: 'lernstudio_chats_v1',
  WORKSHEETS: 'lernstudio_worksheets_v1',
  FOLDERS: 'lernstudio_folders_v1',
  SETTINGS: 'lernstudio_settings_v1',
  ACTIVE_CHAT_ID: 'lernstudio_active_chat_id_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  ollamaBaseUrl: 'http://127.0.0.1:11434',
  useProxy: import.meta.env.DEV,
  defaultModel: '',
  temperature: 0.4,
  customSystemPrompt: '',
  worksheetZoom: 100,
  showMargins: true,
  promptCloudSyncOnStartup: true,
};

export async function loadChats(): Promise<ChatSession[]> {
  try {
    const data = await get<ChatSession[]>(KEYS.CHATS);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Fehler beim Laden der Chats aus IndexedDB:', err);
    return [];
  }
}

export async function saveChats(chats: ChatSession[]): Promise<void> {
  try {
    await set(KEYS.CHATS, chats);
  } catch (err) {
    console.error('Fehler beim Speichern der Chats in IndexedDB:', err);
  }
}

export async function loadWorksheets(): Promise<WorksheetDocument[]> {
  try {
    const data = await get<WorksheetDocument[]>(KEYS.WORKSHEETS);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Fehler beim Laden der Arbeitsblätter aus IndexedDB:', err);
    return [];
  }
}

export async function saveWorksheets(worksheets: WorksheetDocument[]): Promise<void> {
  try {
    await set(KEYS.WORKSHEETS, worksheets);
  } catch (err) {
    console.error('Fehler beim Speichern der Arbeitsblätter in IndexedDB:', err);
  }
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const data = await get<Partial<AppSettings>>(KEYS.SETTINGS);
    return { ...DEFAULT_SETTINGS, ...(data ?? {}) };
  } catch (err) {
    console.error('Fehler beim Laden der Einstellungen aus IndexedDB:', err);
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    await set(KEYS.SETTINGS, settings);
  } catch (err) {
    console.error('Fehler beim Speichern der Einstellungen in IndexedDB:', err);
  }
}

export async function loadActiveChatId(): Promise<string | null> {
  try {
    const id = await get<string>(KEYS.ACTIVE_CHAT_ID);
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

export async function saveActiveChatId(id: string | null): Promise<void> {
  try {
    await set(KEYS.ACTIVE_CHAT_ID, id);
  } catch {
    // ignore storage errors
  }
}

export async function loadFolders(): Promise<FolderItem[]> {
  try {
    const data = await get<FolderItem[]>(KEYS.FOLDERS);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('Fehler beim Laden der Ordner aus IndexedDB:', err);
    return [];
  }
}

export async function saveFolders(folders: FolderItem[]): Promise<void> {
  try {
    await set(KEYS.FOLDERS, folders);
  } catch (err) {
    console.error('Fehler beim Speichern der Ordner in IndexedDB:', err);
  }
}

export async function getEstimatedStorageUsage(): Promise<{ usedMB: string; countChats: number; countWorksheets: number }> {
  const [chats, worksheets, folders] = await Promise.all([
    loadChats(),
    loadWorksheets(),
    loadFolders(),
  ]);
  const jsonBytes = new Blob([
    JSON.stringify(chats),
    JSON.stringify(worksheets),
    JSON.stringify(folders),
  ]).size;
  return {
    usedMB: (jsonBytes / (1024 * 1024)).toFixed(2),
    countChats: chats.length,
    countWorksheets: worksheets.length,
  };
}
