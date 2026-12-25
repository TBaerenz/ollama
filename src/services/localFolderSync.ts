import { del, get, set } from 'idb-keyval';
import type { AppSettings, ChatSession, FolderItem } from '../types/chat';
import type { WorksheetDocument } from '../types/worksheet';

const HANDLE_KEY = 'lernstudio_disk_folder_handle_v1';
export const BACKUP_FILENAME = 'lernstudio-backup.json';

export interface LocalBackupPayload {
  version: 1;
  exportedAt: string;
  chats: ChatSession[];
  worksheets: WorksheetDocument[];
  folders: FolderItem[];
  settings?: AppSettings;
}

export interface FolderPermissionResult {
  state: 'granted' | 'prompt' | 'denied';
}

interface WritableLike {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface FileHandleLike {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<WritableLike>;
}

export interface DirectoryHandleLike {
  kind: 'directory';
  name: string;
  queryPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'prompt' | 'denied'>;
  requestPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<'granted' | 'prompt' | 'denied'>;
  getDirectoryHandle: (name: string, opts?: { create?: boolean }) => Promise<DirectoryHandleLike>;
  getFileHandle: (name: string, opts?: { create?: boolean }) => Promise<FileHandleLike>;
  removeEntry: (name: string) => Promise<void>;
  values?: () => AsyncIterable<FileHandleLike | DirectoryHandleLike>;
}

type WindowWithFSA = Window & {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<DirectoryHandleLike>;
};

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as WindowWithFSA).showDirectoryPicker === 'function'
  );
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already = await navigator.storage.persisted?.();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // ignore unsupported browsers
  }
  return false;
}

export async function getPersistentStorageStatus(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persisted === 'function') {
      return await navigator.storage.persisted();
    }
  } catch {
    // ignore
  }
  return false;
}

export async function saveDirectoryHandle(handle: DirectoryHandleLike): Promise<void> {
  await set(HANDLE_KEY, handle);
}

export async function loadDirectoryHandle(): Promise<DirectoryHandleLike | null> {
  try {
    const handle = await get<DirectoryHandleLike>(HANDLE_KEY);
    return handle && handle.kind === 'directory' ? handle : null;
  } catch {
    return null;
  }
}

export async function clearDirectoryHandle(): Promise<void> {
  try {
    await del(HANDLE_KEY);
  } catch {
    // ignore
  }
}

export async function verifyFolderPermission(
  handle: DirectoryHandleLike,
  askIfNeeded: boolean
): Promise<'granted' | 'prompt' | 'denied'> {
  try {
    if (typeof handle.queryPermission === 'function') {
      const current = await handle.queryPermission({ mode: 'readwrite' });
      if (current === 'granted') return 'granted';
      if (current === 'prompt' && askIfNeeded && typeof handle.requestPermission === 'function') {
        return await handle.requestPermission({ mode: 'readwrite' });
      }
      return current;
    }
    return 'granted';
  } catch {
    return 'denied';
  }
}

export async function pickLocalFolder(): Promise<DirectoryHandleLike | null> {
  const win = window as WindowWithFSA;
  if (typeof win.showDirectoryPicker !== 'function') {
    throw new Error(
      'Dieser Browser unterstützt keinen direkten Ordnerzugriff (File System Access API). Bitte nutze Chrome, Edge, Brave oder Opera.'
    );
  }
  try {
    const handle = await win.showDirectoryPicker({
      mode: 'readwrite',
      id: 'lernstudio-lokal-speicher',
    });
    await saveDirectoryHandle(handle);
    return handle;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

function safeFileSegment(title: string, fallback: string): string {
  const cleaned = (title || fallback)
    .replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

async function writeTextFile(dir: DirectoryHandleLike, filename: string, content: string): Promise<void> {
  const fileHandle = await dir.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

async function removeStaleJsonFiles(
  dir: DirectoryHandleLike,
  keepNames: Set<string>,
  prefixMarker: string
): Promise<void> {
  if (typeof dir.values !== 'function') return;
  const toRemove: string[] = [];
  for await (const entry of dir.values()) {
    if (
      entry.kind === 'file' &&
      entry.name.endsWith('.json') &&
      entry.name.includes(prefixMarker) &&
      !keepNames.has(entry.name)
    ) {
      toRemove.push(entry.name);
    }
  }
  for (const name of toRemove) {
    try {
      await dir.removeEntry(name);
    } catch {
      // ignore if locked
    }
  }
}

export async function checkFolderHasBackup(handle: DirectoryHandleLike): Promise<boolean> {
  try {
    await handle.getFileHandle(BACKUP_FILENAME, { create: false });
    return true;
  } catch {
    return false;
  }
}

export async function syncAllToLocalFolder(
  handle: DirectoryHandleLike,
  payload: LocalBackupPayload
): Promise<{ savedAt: string }> {
  const savedAt = new Date().toISOString();
  const fullPayload: LocalBackupPayload = { ...payload, exportedAt: savedAt };

  // 1. Write master backup file for instant full restore
  await writeTextFile(handle, BACKUP_FILENAME, JSON.stringify(fullPayload, null, 2));

  // 2. Write individual readable JSON files per worksheet
  const wsDir = await handle.getDirectoryHandle('arbeitsblaetter', { create: true });
  const wsKeep = new Set<string>();
  for (const ws of payload.worksheets) {
    const filename = `${safeFileSegment(ws.title, 'Arbeitsblatt')}__${ws.id}.json`;
    wsKeep.add(filename);
    await writeTextFile(wsDir, filename, JSON.stringify(ws, null, 2));
  }
  await removeStaleJsonFiles(wsDir, wsKeep, '__ws_');

  // 3. Write individual readable JSON files per chat
  const chatDir = await handle.getDirectoryHandle('chats', { create: true });
  const chatKeep = new Set<string>();
  for (const chat of payload.chats) {
    const filename = `${safeFileSegment(chat.title, 'Chat')}__${chat.id}.json`;
    chatKeep.add(filename);
    await writeTextFile(chatDir, filename, JSON.stringify(chat, null, 2));
  }
  await removeStaleJsonFiles(chatDir, chatKeep, '__chat_');

  return { savedAt };
}

export async function loadFromLocalFolder(
  handle: DirectoryHandleLike
): Promise<LocalBackupPayload | null> {
  try {
    const fileHandle = await handle.getFileHandle(BACKUP_FILENAME, { create: false });
    const file = await fileHandle.getFile();
    const raw = await file.text();
    const parsed = JSON.parse(raw) as Partial<LocalBackupPayload>;
    if (!parsed || typeof parsed !== 'object') return null;

    return {
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      chats: Array.isArray(parsed.chats) ? parsed.chats : [],
      worksheets: Array.isArray(parsed.worksheets) ? parsed.worksheets : [],
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      settings: parsed.settings,
    };
  } catch {
    return null;
  }
}
