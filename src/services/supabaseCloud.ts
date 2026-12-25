import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import { del, get, set } from 'idb-keyval';
import type { ChatMessage, ChatSession, FolderItem } from '../types/chat';
import type { WorksheetDocument } from '../types/worksheet';
import { parseWorksheetJson, splitWorksheetPayload } from '../utils/worksheetParser';

const SUPABASE_CONFIG_KEY = 'lernstudio_supabase_config_v1';

// Isolated Supabase identifiers so existing projects on the same server are untouched
const TABLES = {
  ALLOWED_EMAILS: 'ollama_allowed_emails',
  CHATS: 'ollama_chats',
  WORKSHEETS: 'ollama_worksheets',
  FOLDERS: 'ollama_folders',
} as const;

const IMAGE_BUCKET = 'ollama_images';

const SAFE_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
};

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'local';
}

export interface AllowedEmailEntry {
  email: string;
  note: string;
  added_by: string;
  created_at: string;
}

export interface CloudSummary {
  chatCount: number;
  worksheetCount: number;
  folderCount: number;
  totalBytes: number;
  latestUpdatedAt: string | null;
}

export const INITIAL_ALLOWED_EMAILS = [
  'torgeerik@gmail.com',
  'torgeerik@googlemail.com',
] as const;

export const SUPABASE_SETUP_SQL = `-- LernStudio Lokal — Supabase Cloud-Schema (isoliert mit Präfix "ollama_")
-- Bestehende Tabellen deines anderen Projekts (z. B. allowed_users, attachments, events, todos usw.)
-- bleiben zu 100 % unberührt!
-- Einmalig im Supabase SQL Editor ausführen.

CREATE TABLE IF NOT EXISTS public.ollama_allowed_emails (
  email TEXT PRIMARY KEY CHECK (position('@' IN email) > 1),
  note TEXT DEFAULT '',
  added_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.ollama_allowed_emails (email, note, added_by)
VALUES
  ('torgeerik@gmail.com', 'Initialer Admin', 'setup'),
  ('torgeerik@googlemail.com', 'Initialer Admin (Alias)', 'setup')
ON CONFLICT (email) DO NOTHING;

CREATE OR REPLACE FUNCTION public.ollama_is_allowed()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.ollama_allowed_emails allowed
    WHERE lower(trim(allowed.email)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
  );
$$;

CREATE TABLE IF NOT EXISTS public.ollama_chats (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Neuer Chat',
  folder_id TEXT,
  active_worksheet_id TEXT,
  data JSONB NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.ollama_worksheets (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Arbeitsblatt',
  subject TEXT DEFAULT '',
  grade_level TEXT DEFAULT '',
  folder_id TEXT,
  data JSONB NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.ollama_folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('chats', 'worksheets')),
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT DEFAULT ''
);

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.ollama_allowed_emails,
  public.ollama_chats,
  public.ollama_worksheets,
  public.ollama_folders
TO authenticated;
GRANT EXECUTE ON FUNCTION public.ollama_is_allowed() TO authenticated;

ALTER TABLE public.ollama_allowed_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ollama_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ollama_worksheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ollama_folders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ollama_allowed_emails_all" ON public.ollama_allowed_emails;
DROP POLICY IF EXISTS "ollama_chats_all" ON public.ollama_chats;
DROP POLICY IF EXISTS "ollama_worksheets_all" ON public.ollama_worksheets;
DROP POLICY IF EXISTS "ollama_folders_all" ON public.ollama_folders;

CREATE POLICY "ollama_allowed_emails_all"
  ON public.ollama_allowed_emails
  FOR ALL
  TO authenticated
  USING (public.ollama_is_allowed())
  WITH CHECK (public.ollama_is_allowed());

CREATE POLICY "ollama_chats_all"
  ON public.ollama_chats
  FOR ALL
  TO authenticated
  USING (public.ollama_is_allowed())
  WITH CHECK (public.ollama_is_allowed());

CREATE POLICY "ollama_worksheets_all"
  ON public.ollama_worksheets
  FOR ALL
  TO authenticated
  USING (public.ollama_is_allowed())
  WITH CHECK (public.ollama_is_allowed());

CREATE POLICY "ollama_folders_all"
  ON public.ollama_folders
  FOR ALL
  TO authenticated
  USING (public.ollama_is_allowed())
  WITH CHECK (public.ollama_is_allowed());

INSERT INTO storage.buckets (id, name, public)
VALUES ('ollama_images', 'ollama_images', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "ollama_images_select" ON storage.objects;
DROP POLICY IF EXISTS "ollama_images_insert" ON storage.objects;
DROP POLICY IF EXISTS "ollama_images_update" ON storage.objects;
DROP POLICY IF EXISTS "ollama_images_delete" ON storage.objects;

CREATE POLICY "ollama_images_select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'ollama_images' AND public.ollama_is_allowed());

CREATE POLICY "ollama_images_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'ollama_images' AND public.ollama_is_allowed());

CREATE POLICY "ollama_images_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'ollama_images' AND public.ollama_is_allowed())
  WITH CHECK (bucket_id = 'ollama_images' AND public.ollama_is_allowed());

CREATE POLICY "ollama_images_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'ollama_images' AND public.ollama_is_allowed());

CREATE INDEX IF NOT EXISTS idx_ollama_chats_updated_at ON public.ollama_chats (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ollama_worksheets_updated_at ON public.ollama_worksheets (updated_at DESC);
NOTIFY pgrst, 'reload schema';`;

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

function sanitizePathSegment(value: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  return cleaned || 'item';
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string; ext: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const ext = SAFE_IMAGE_MIME_TO_EXT[rawMime];
  if (!ext) return null; // skip unsafe/unsupported MIME types (e.g. svg+xml)
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  try {
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: mimeType }), mimeType, ext };
  } catch {
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
    reader.readAsDataURL(blob);
  });
}

function isServiceRoleKey(key: string): boolean {
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) return true;
  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { role?: string };
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

export function validateSupabaseConfig(url: string, anonKey: string): string | null {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();

  if (!cleanUrl || !cleanKey) {
    return 'Bitte gib sowohl die Supabase Projekt-URL als auch den öffentlichen Anon-/Publishable-Key an.';
  }

  let parsed: URL;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    return 'Die Supabase Projekt-URL ist ungültig (erwartet z. B. https://dein-projekt.supabase.co).';
  }

  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !isLocal) {
    return 'Die Supabase Projekt-URL muss mit https:// beginnen.';
  }

  if (isServiceRoleKey(cleanKey)) {
    return 'Sicherheitsstopp: Ein service_role- oder Secret-Key darf niemals im Browser verwendet werden. Bitte nutze ausschließlich den öffentlichen anon/publishable Key.';
  }

  return null;
}

export async function loadSupabaseConfig(): Promise<SupabasePublicConfig | null> {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (envUrl && envKey && !validateSupabaseConfig(envUrl, envKey)) {
    return { url: envUrl.replace(/\/+$/, ''), anonKey: envKey, source: 'env' };
  }

  try {
    const saved = await get<{ url?: string; anonKey?: string }>(SUPABASE_CONFIG_KEY);
    if (saved?.url && saved?.anonKey && !validateSupabaseConfig(saved.url, saved.anonKey)) {
      return { url: saved.url.replace(/\/+$/, ''), anonKey: saved.anonKey, source: 'local' };
    }
  } catch {
    // IndexedDB unavailable
  }
  return null;
}

export async function saveSupabaseConfig(url: string, anonKey: string): Promise<SupabasePublicConfig> {
  const err = validateSupabaseConfig(url, anonKey);
  if (err) throw new Error(err);

  const cleanUrl = url.trim().replace(/\/+$/, '');
  const cleanKey = anonKey.trim();
  await set(SUPABASE_CONFIG_KEY, { url: cleanUrl, anonKey: cleanKey });
  cachedClient = null;
  cachedConfigKey = '';
  return { url: cleanUrl, anonKey: cleanKey, source: 'local' };
}

export async function clearSupabaseConfig(): Promise<void> {
  if (cachedClient) {
    try {
      await cachedClient.auth.signOut();
    } catch {
      // ignore sign out failure during disconnect
    }
  }
  cachedClient = null;
  cachedConfigKey = '';
  await del(SUPABASE_CONFIG_KEY);
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  const cfg = await loadSupabaseConfig();
  if (!cfg) return null;

  const key = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedConfigKey === key) return cachedClient;

  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  });
  cachedConfigKey = key;
  return cachedClient;
}

export function getOAuthRedirectUrl(): string {
  if (typeof window === 'undefined') return 'https://tbaerenz.github.io/ollama/';
  return `${window.location.origin}${window.location.pathname}`;
}

export async function signInWithGoogle(): Promise<void> {
  const client = await getSupabaseClient();
  if (!client) throw new Error('Supabase ist noch nicht eingerichtet.');

  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getOAuthRedirectUrl(),
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) throw new Error(error.message);
}

export async function signOutCloud(): Promise<void> {
  const client = await getSupabaseClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function getCloudSession(): Promise<Session | null> {
  const client = await getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error) return null;
  return data.session;
}

export async function onCloudAuthChange(
  callback: (event: string, session: Session | null, user: User | null) => void
): Promise<() => void> {
  const client = await getSupabaseClient();
  if (!client) return () => undefined;
  const { data } = client.auth.onAuthStateChange((event, session) => {
    callback(event, session, session?.user ?? null);
  });
  return () => data.subscription.unsubscribe();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim().toLowerCase());
}

/**
 * Checks access against Supabase RLS on `public.ollama_allowed_emails`.
 * Server-side Row Level Security is the real enforcement boundary.
 */
export async function checkCurrentUserAllowed(email?: string | null): Promise<{
  allowed: boolean;
  entries: AllowedEmailEntry[];
  error?: string;
}> {
  const client = await getSupabaseClient();
  if (!client || !email) return { allowed: false, entries: [] };

  const { data, error } = await client
    .from(TABLES.ALLOWED_EMAILS)
    .select('email, note, added_by, created_at')
    .order('created_at', { ascending: true });

  if (error) {
    const code = error.code ? ` [${error.code}]` : '';
    return {
      allowed: false,
      entries: [],
      error: `Supabase-Abfrage fehlgeschlagen${code}: ${error.message}`,
    };
  }

  if (!Array.isArray(data) || data.length === 0) {
    return { allowed: false, entries: [] };
  }

  const normalized = email.trim().toLowerCase();
  const aliasEmail = normalized.endsWith('@googlemail.com')
    ? normalized.replace(/@googlemail\.com$/, '@gmail.com')
    : normalized.endsWith('@gmail.com')
    ? normalized.replace(/@gmail\.com$/, '@googlemail.com')
    : normalized;
  const allowed = data.some((entry) => {
    const e = entry.email.trim().toLowerCase();
    return e === normalized || e === aliasEmail;
  });
  return { allowed, entries: data as AllowedEmailEntry[] };
}

export async function addAllowedEmail(
  email: string,
  note: string,
  addedBy: string
): Promise<AllowedEmailEntry[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Bitte gib eine gültige E-Mail-Adresse ein.');
  }
  const client = await getSupabaseClient();
  if (!client) throw new Error('Supabase ist nicht verbunden.');

  const { error } = await client.from(TABLES.ALLOWED_EMAILS).upsert(
    {
      email: cleanEmail,
      note: note.trim().slice(0, 120),
      added_by: addedBy.trim().toLowerCase(),
    },
    { onConflict: 'email' }
  );
  if (error) throw new Error(error.message);

  const check = await checkCurrentUserAllowed(addedBy);
  return check.entries;
}

export async function removeAllowedEmail(
  email: string,
  currentUserEmail: string
): Promise<AllowedEmailEntry[]> {
  const cleanEmail = email.trim().toLowerCase();
  const client = await getSupabaseClient();
  if (!client) throw new Error('Supabase ist nicht verbunden.');

  const existing = await checkCurrentUserAllowed(currentUserEmail);
  if (existing.entries.length <= 1) {
    throw new Error('Mindestens eine E-Mail-Adresse muss freigegeben bleiben.');
  }

  const { error } = await client
    .from(TABLES.ALLOWED_EMAILS)
    .delete()
    .eq('email', cleanEmail);
  if (error) throw new Error(error.message);

  const updated = await checkCurrentUserAllowed(currentUserEmail);
  return updated.entries;
}

/**
 * Strips heavy chat-upload images, extracted PDF/DOCX source texts, and redundant
 * full worksheet snapshots before storing chat JSON in `public.ollama_chats`.
 */
export function stripChatForCloud(chat: ChatSession): { data: ChatSession; sizeBytes: number } {
  const slimMessages: ChatMessage[] = chat.messages.map((msg) => {
    const slim: ChatMessage = {
      id: msg.id,
      role: msg.role,
      content: msg.content,
      timestamp: msg.timestamp,
      ...(msg.worksheetId ? { worksheetId: msg.worksheetId } : {}),
      ...(msg.worksheetError ? { worksheetError: msg.worksheetError } : {}),
      ...(msg.rawWorksheetJson ? { rawWorksheetJson: msg.rawWorksheetJson } : {}),
      ...(msg.isError ? { isError: true } : {}),
      ...(msg.revisedBlockId ? { revisedBlockId: msg.revisedBlockId } : {}),
      ...(msg.aiReverted ? { aiReverted: true } : {}),
    };

    if (msg.images && msg.images.length > 0) {
      slim.imagesStrippedInCloud = true;
    }

    if (msg.sources && msg.sources.length > 0) {
      slim.sources = msg.sources.map((s) => ({
        id: s.id,
        name: s.name,
        mimeType: s.mimeType,
        size: s.size,
        charCount: s.charCount,
        pageCount: s.pageCount,
        extractedText: '',
      }));
      slim.sourcesStrippedInCloud = true;
    }

    return slim;
  });

  const data: ChatSession = {
    id: chat.id,
    title: chat.title,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
    messages: slimMessages,
    ...(chat.activeWorksheetId ? { activeWorksheetId: chat.activeWorksheetId } : {}),
    ...(chat.model ? { model: chat.model } : {}),
    ...(chat.folderId !== undefined ? { folderId: chat.folderId } : {}),
  };

  const sizeBytes = new Blob([JSON.stringify(data)]).size;
  return { data, sizeBytes };
}

/**
 * Uploads worksheet image blocks to the private `ollama_images` Storage bucket
 * and replaces inline base64 strings with a lightweight `cloudImagePath` reference
 * so the `ollama_worksheets` JSON stays fast and compact while keeping every image!
 */
async function uploadWorksheetImagesAndStrip(
  client: SupabaseClient,
  ws: WorksheetDocument
): Promise<{
  data: WorksheetDocument;
  sizeBytes: number;
  uploadedImages: number;
  imageBytes: number;
}> {
  let uploadedImages = 0;
  let imageBytes = 0;
  const safeWsId = sanitizePathSegment(ws.id);

  const nextBlocks = await Promise.all(
    ws.blocks.map(async (block) => {
      if (block.type !== 'image' || !block.src.startsWith('data:')) {
        return block;
      }

      const decoded = dataUrlToBlob(block.src);
      if (!decoded) {
        return { ...block, src: '' };
      }

      const safeBlockId = sanitizePathSegment(block.id);
      const path = `${safeWsId}/${safeBlockId}.${decoded.ext}`;

      const { error } = await client.storage.from(IMAGE_BUCKET).upload(path, decoded.blob, {
        contentType: decoded.mimeType,
        cacheControl: '3600',
        upsert: true,
      });

      if (error) {
        throw new Error(`Bild-Upload fehlgeschlagen (${block.alt || block.id}): ${error.message}`);
      }

      uploadedImages++;
      imageBytes += decoded.blob.size;
      return {
        ...block,
        src: '',
        cloudImagePath: path,
      };
    })
  );

  const data: WorksheetDocument = { ...ws, blocks: nextBlocks };
  const sizeBytes = new Blob([JSON.stringify(data)]).size;
  return { data, sizeBytes, uploadedImages, imageBytes };
}

/**
 * Restores local image data URLs when present, otherwise downloads missing
 * worksheet images from the private `ollama_images` bucket so they work 100% offline.
 */
async function hydrateWorksheetImagesFromCloud(
  client: SupabaseClient,
  cloudWs: WorksheetDocument,
  localWs?: WorksheetDocument
): Promise<{ worksheet: WorksheetDocument; downloadedImages: number }> {
  const localImages = new Map<string, string>();
  if (localWs) {
    for (const b of localWs.blocks) {
      if (b.type === 'image' && b.src.startsWith('data:')) {
        localImages.set(b.id, b.src);
      }
    }
  }

  let downloadedImages = 0;
  const nextBlocks = await Promise.all(
    cloudWs.blocks.map(async (block) => {
      if (block.type !== 'image') return block;
      if (block.src && block.src.startsWith('data:')) return block;

      // Prefer already-cached local image if block ID matches
      if (localImages.has(block.id)) {
        return { ...block, src: localImages.get(block.id)! };
      }

      // Download binary image from private Supabase Storage bucket
      if (block.cloudImagePath) {
        const { data, error } = await client.storage
          .from(IMAGE_BUCKET)
          .download(block.cloudImagePath);
        if (!error && data) {
          try {
            const dataUrl = await blobToDataUrl(data);
            if (dataUrl) {
              downloadedImages++;
              return { ...block, src: dataUrl };
            }
          } catch {
            // keep block without src if FileReader failed
          }
        }
      }

      return block;
    })
  );

  return { worksheet: { ...cloudWs, blocks: nextBlocks }, downloadedImages };
}

export function restoreLocalBlobsToChat(
  cloudChat: ChatSession,
  localChat?: ChatSession
): ChatSession {
  if (!localChat) return cloudChat;
  const localMsgMap = new Map(localChat.messages.map((m) => [m.id, m]));
  return {
    ...cloudChat,
    messages: cloudChat.messages.map((msg) => {
      const local = localMsgMap.get(msg.id);
      if (!local) return msg;
      return {
        ...msg,
        images: msg.images ?? local.images,
        sources:
          msg.sourcesStrippedInCloud && local.sources && local.sources.some((s) => s.extractedText)
            ? local.sources
            : msg.sources,
        previousWorksheet: msg.previousWorksheet ?? local.previousWorksheet,
        updatedWorksheetSnapshot: msg.updatedWorksheetSnapshot ?? local.updatedWorksheetSnapshot,
      };
    }),
  };
}

export function chatHasPendingWorksheet(
  chat: ChatSession,
  localWorksheets: WorksheetDocument[]
): boolean {
  const wsIds = new Set(localWorksheets.map((w) => w.id));
  if (chat.activeWorksheetId && !wsIds.has(chat.activeWorksheetId)) {
    return true;
  }
  return chat.messages.some((m) => {
    if (m.role !== 'assistant') return false;
    if (m.worksheetId && !wsIds.has(m.worksheetId)) return true;
    const hasJsonPayload =
      Boolean(m.rawWorksheetJson) ||
      (splitWorksheetPayload(m.content).hasOpenTag && splitWorksheetPayload(m.content).isComplete);
    return hasJsonPayload && (!m.worksheetId || !wsIds.has(m.worksheetId));
  });
}

/**
 * Generates (materializes) a WorksheetDocument lazily from a synced chat's JSON payload.
 */
export function materializeWorksheetFromChat(
  chat: ChatSession,
  existingWorksheets: WorksheetDocument[]
): WorksheetDocument | null {
  for (let i = chat.messages.length - 1; i >= 0; i--) {
    const msg = chat.messages[i];
    if (msg.role !== 'assistant') continue;
    const raw =
      msg.rawWorksheetJson ??
      (() => {
        const split = splitWorksheetPayload(msg.content);
        return split.isComplete ? split.rawJson : null;
      })();
    if (!raw) continue;

    const existing =
      (msg.worksheetId
        ? existingWorksheets.find((w) => w.id === msg.worksheetId)
        : undefined) ??
      (chat.activeWorksheetId
        ? existingWorksheets.find((w) => w.id === chat.activeWorksheetId)
        : undefined) ??
      null;

    const parsed = parseWorksheetJson(raw, existing);
    if (parsed.document) {
      const targetId = msg.worksheetId ?? chat.activeWorksheetId ?? parsed.document.id;
      return {
        ...parsed.document,
        id: targetId,
        dateUpdated: chat.updatedAt || parsed.document.dateUpdated,
      };
    }
  }
  return null;
}

export async function fetchCloudSummary(): Promise<CloudSummary> {
  const client = await getSupabaseClient();
  if (!client) throw new Error('Supabase ist nicht verbunden.');

  const [chatsRes, wsRes, foldersRes] = await Promise.all([
    client.from(TABLES.CHATS).select('id, updated_at, size_bytes'),
    client.from(TABLES.WORKSHEETS).select('id, updated_at, size_bytes'),
    client.from(TABLES.FOLDERS).select('id, updated_at'),
  ]);

  if (chatsRes.error) throw new Error(chatsRes.error.message);
  if (wsRes.error) throw new Error(wsRes.error.message);
  if (foldersRes.error) throw new Error(foldersRes.error.message);

  const chatRows = chatsRes.data ?? [];
  const wsRows = wsRes.data ?? [];
  const folderRows = foldersRes.data ?? [];

  let totalBytes = 0;
  let latest: string | null = null;
  for (const r of [...chatRows, ...wsRows]) {
    totalBytes += typeof r.size_bytes === 'number' ? r.size_bytes : 0;
    if (r.updated_at && (!latest || r.updated_at > latest)) {
      latest = r.updated_at;
    }
  }
  for (const r of folderRows) {
    if (r.updated_at && (!latest || r.updated_at > latest)) {
      latest = r.updated_at;
    }
  }

  return {
    chatCount: chatRows.length,
    worksheetCount: wsRows.length,
    folderCount: folderRows.length,
    totalBytes,
    latestUpdatedAt: latest,
  };
}

export async function pushAllToCloud(params: {
  chats: ChatSession[];
  worksheets: WorksheetDocument[];
  folders: FolderItem[];
  userEmail: string;
}): Promise<{
  chatsUploaded: number;
  worksheetsUploaded: number;
  imagesUploaded: number;
  totalBytes: number;
  imageBytes: number;
}> {
  const client = await getSupabaseClient();
  if (!client) throw new Error('Supabase ist nicht verbunden.');

  let totalBytes = 0;
  let imagesUploaded = 0;
  let imageBytes = 0;

  if (params.folders.length > 0) {
    const folderRows = params.folders.map((f) => ({
      id: f.id,
      name: f.name,
      scope: f.scope,
      data: f,
      updated_at: new Date().toISOString(),
      updated_by: params.userEmail,
    }));
    const { error } = await client.from(TABLES.FOLDERS).upsert(folderRows, { onConflict: 'id' });
    if (error) throw new Error(error.message);
  }

  if (params.chats.length > 0) {
    const chatRows = params.chats.map((chat) => {
      const { data, sizeBytes } = stripChatForCloud(chat);
      totalBytes += sizeBytes;
      return {
        id: chat.id,
        title: chat.title || 'Neuer Chat',
        folder_id: chat.folderId ?? null,
        active_worksheet_id: chat.activeWorksheetId ?? null,
        data,
        size_bytes: sizeBytes,
        updated_at: chat.updatedAt || new Date().toISOString(),
        updated_by: params.userEmail,
      };
    });
    const { error } = await client.from(TABLES.CHATS).upsert(chatRows, { onConflict: 'id' });
    if (error) throw new Error(error.message);
  }

  if (params.worksheets.length > 0) {
    const wsRows = [];
    for (const ws of params.worksheets) {
      const prepared = await uploadWorksheetImagesAndStrip(client, ws);
      totalBytes += prepared.sizeBytes;
      imagesUploaded += prepared.uploadedImages;
      imageBytes += prepared.imageBytes;
      wsRows.push({
        id: ws.id,
        title: ws.title || 'Arbeitsblatt',
        subject: ws.subject || '',
        grade_level: ws.gradeLevel || '',
        folder_id: ws.folderId ?? null,
        data: prepared.data,
        size_bytes: prepared.sizeBytes,
        updated_at: ws.dateUpdated || new Date().toISOString(),
        updated_by: params.userEmail,
      });
    }
    const { error } = await client.from(TABLES.WORKSHEETS).upsert(wsRows, { onConflict: 'id' });
    if (error) throw new Error(error.message);
  }

  return {
    chatsUploaded: params.chats.length,
    worksheetsUploaded: params.worksheets.length,
    imagesUploaded,
    totalBytes,
    imageBytes,
  };
}

/**
 * Pulls ONLY chats and folders from `ollama_chats` / `ollama_folders`.
 * Worksheets (and their images) are NOT downloaded eagerly — they load lazily
 * when the user opens a synced chat!
 */
export async function pullChatsOnlyFromCloud(
  localChats: ChatSession[],
  localWorksheets: WorksheetDocument[],
  localFolders: FolderItem[]
): Promise<{
  mergedChats: ChatSession[];
  mergedFolders: FolderItem[];
  newOrUpdatedCount: number;
}> {
  const client = await getSupabaseClient();
  if (!client) throw new Error('Supabase ist nicht verbunden.');

  const [chatsRes, foldersRes] = await Promise.all([
    client.from(TABLES.CHATS).select('id, data, updated_at'),
    client.from(TABLES.FOLDERS).select('id, data, updated_at'),
  ]);

  if (chatsRes.error) throw new Error(chatsRes.error.message);
  if (foldersRes.error) throw new Error(foldersRes.error.message);

  const localChatMap = new Map(localChats.map((c) => [c.id, c]));
  const mergedChatMap = new Map(localChats.map((c) => [c.id, c]));
  let newOrUpdatedCount = 0;

  for (const row of chatsRes.data ?? []) {
    const cloudChat = row.data as ChatSession;
    if (!cloudChat?.id) continue;
    const localChat = localChatMap.get(cloudChat.id);
    const cloudTime = Date.parse(cloudChat.updatedAt || row.updated_at || '') || 0;
    const localTime = localChat ? Date.parse(localChat.updatedAt || '') || 0 : -1;

    if (!localChat || cloudTime > localTime) {
      const restored = restoreLocalBlobsToChat(cloudChat, localChat);
      const pending = chatHasPendingWorksheet(restored, localWorksheets);
      mergedChatMap.set(cloudChat.id, {
        ...restored,
        needsWorksheetGeneration: pending || undefined,
      });
      newOrUpdatedCount++;
    }
  }

  const mergedFolderMap = new Map(localFolders.map((f) => [f.id, f]));
  for (const row of foldersRes.data ?? []) {
    const folder = row.data as FolderItem;
    if (folder?.id && !mergedFolderMap.has(folder.id)) {
      mergedFolderMap.set(folder.id, folder);
    }
  }

  const mergedChats = Array.from(mergedChatMap.values()).sort(
    (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)
  );

  return {
    mergedChats,
    mergedFolders: Array.from(mergedFolderMap.values()),
    newOrUpdatedCount,
  };
}

export async function fetchSingleWorksheetFromCloud(
  worksheetId: string,
  localWorksheets: WorksheetDocument[]
): Promise<WorksheetDocument | null> {
  const client = await getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from(TABLES.WORKSHEETS)
    .select('data')
    .eq('id', worksheetId)
    .maybeSingle();

  if (error || !data?.data) return null;
  const cloudWs = data.data as WorksheetDocument;
  const localWs = localWorksheets.find((w) => w.id === worksheetId);
  const hydrated = await hydrateWorksheetImagesFromCloud(client, cloudWs, localWs);
  return hydrated.worksheet;
}

/**
 * Full bidirectional merge: keeps newest timestamp of each chat/worksheet,
 * syncs worksheet images via private `ollama_images` Storage bucket.
 */
export async function syncBothWaysWithCloud(params: {
  localChats: ChatSession[];
  localWorksheets: WorksheetDocument[];
  localFolders: FolderItem[];
  userEmail: string;
}): Promise<{
  mergedChats: ChatSession[];
  mergedWorksheets: WorksheetDocument[];
  mergedFolders: FolderItem[];
  pulledChats: number;
  pulledWorksheets: number;
  imagesUploaded: number;
  imagesDownloaded: number;
  pushedBytes: number;
}> {
  const client = await getSupabaseClient();
  if (!client) throw new Error('Supabase ist nicht verbunden.');

  const [chatsRes, wsRes, foldersRes] = await Promise.all([
    client.from(TABLES.CHATS).select('id, data, updated_at'),
    client.from(TABLES.WORKSHEETS).select('id, data, updated_at'),
    client.from(TABLES.FOLDERS).select('id, data, updated_at'),
  ]);

  if (chatsRes.error) throw new Error(chatsRes.error.message);
  if (wsRes.error) throw new Error(wsRes.error.message);
  if (foldersRes.error) throw new Error(foldersRes.error.message);

  // Folders merge
  const mergedFolderMap = new Map(params.localFolders.map((f) => [f.id, f]));
  for (const row of foldersRes.data ?? []) {
    const f = row.data as FolderItem;
    if (f?.id && !mergedFolderMap.has(f.id)) mergedFolderMap.set(f.id, f);
  }
  const mergedFolders = Array.from(mergedFolderMap.values());

  // Worksheets merge (newest wins, hydrating images from private `ollama_images` bucket)
  const localWsMap = new Map(params.localWorksheets.map((w) => [w.id, w]));
  const mergedWsMap = new Map(params.localWorksheets.map((w) => [w.id, w]));
  let pulledWorksheets = 0;
  let imagesDownloaded = 0;

  for (const row of wsRes.data ?? []) {
    const cloudWs = row.data as WorksheetDocument;
    if (!cloudWs?.id) continue;
    const localWs = localWsMap.get(cloudWs.id);
    const cloudTime = Date.parse(cloudWs.dateUpdated || row.updated_at || '') || 0;
    const localTime = localWs ? Date.parse(localWs.dateUpdated || '') || 0 : -1;
    if (!localWs || cloudTime > localTime) {
      const hydrated = await hydrateWorksheetImagesFromCloud(client, cloudWs, localWs);
      mergedWsMap.set(cloudWs.id, hydrated.worksheet);
      imagesDownloaded += hydrated.downloadedImages;
      pulledWorksheets++;
    }
  }
  const mergedWorksheets = Array.from(mergedWsMap.values()).sort(
    (a, b) => (Date.parse(b.dateUpdated) || 0) - (Date.parse(a.dateUpdated) || 0)
  );

  // Chats merge (newest wins)
  const localChatMap = new Map(params.localChats.map((c) => [c.id, c]));
  const mergedChatMap = new Map(params.localChats.map((c) => [c.id, c]));
  let pulledChats = 0;

  for (const row of chatsRes.data ?? []) {
    const cloudChat = row.data as ChatSession;
    if (!cloudChat?.id) continue;
    const localChat = localChatMap.get(cloudChat.id);
    const cloudTime = Date.parse(cloudChat.updatedAt || row.updated_at || '') || 0;
    const localTime = localChat ? Date.parse(localChat.updatedAt || '') || 0 : -1;
    if (!localChat || cloudTime > localTime) {
      const restored = restoreLocalBlobsToChat(cloudChat, localChat);
      const pending = chatHasPendingWorksheet(restored, mergedWorksheets);
      mergedChatMap.set(cloudChat.id, {
        ...restored,
        needsWorksheetGeneration: pending || undefined,
      });
      pulledChats++;
    }
  }
  const mergedChats = Array.from(mergedChatMap.values()).sort(
    (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0)
  );

  // Push compact JSON + upload worksheet images back to private Storage bucket
  const pushResult = await pushAllToCloud({
    chats: mergedChats,
    worksheets: mergedWorksheets,
    folders: mergedFolders,
    userEmail: params.userEmail,
  });

  return {
    mergedChats,
    mergedWorksheets,
    mergedFolders,
    pulledChats,
    pulledWorksheets,
    imagesUploaded: pushResult.imagesUploaded,
    imagesDownloaded,
    pushedBytes: pushResult.totalBytes,
  };
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
