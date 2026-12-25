-- LernStudio Lokal — Supabase Cloud-Schema (isoliert mit Präfix "ollama_")
-- Bestehende Tabellen deines anderen Projekts (z. B. allowed_users, attachments, events, todos usw.)
-- bleiben zu 100 % unberührt!
-- Einmalig im Supabase SQL Editor ausführen.

-- 1. Erlaubte Google-E-Mail-Adressen (nur für dieses Ollama-Projekt)
CREATE TABLE IF NOT EXISTS public.ollama_allowed_emails (
  email TEXT PRIMARY KEY CHECK (position('@' IN email) > 1),
  note TEXT DEFAULT '',
  added_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Initiale Freigabe (kann später jederzeit in der App erweitert/bearbeitet werden)
INSERT INTO public.ollama_allowed_emails (email, note, added_by)
VALUES
  ('torgeerik@gmail.com', 'Initialer Admin', 'setup'),
  ('torgeerik@googlemail.com', 'Initialer Admin (Alias)', 'setup')
ON CONFLICT (email) DO NOTHING;

-- 2. Hilfsfunktion für Row Level Security (prüft den signierten Google-JWT)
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

-- 3. Chats (schlankes JSON ohne Chat-Upload-Bilder / Duplikat-Snapshots)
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

-- 4. Arbeitsblätter (JSON + Verweise auf Bilder im privaten Bucket "ollama_images")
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

-- 5. Ordner-Struktur
CREATE TABLE IF NOT EXISTS public.ollama_folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('chats', 'worksheets')),
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT DEFAULT ''
);

-- 6. Explizite Rechte für angemeldete Nutzer (nur auf ollama_*-Objekte!)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.ollama_allowed_emails,
  public.ollama_chats,
  public.ollama_worksheets,
  public.ollama_folders
TO authenticated;
GRANT EXECUTE ON FUNCTION public.ollama_is_allowed() TO authenticated;

-- 7. Row Level Security (RLS) ausschließlich für ollama_*-Tabellen aktivieren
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

-- 8. Privater Storage-Bucket für Arbeitsblatt-Bilder (isoliert von anderen Buckets!)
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

-- 9. Indizes & PostgREST Schema-Cache neu laden
CREATE INDEX IF NOT EXISTS idx_ollama_chats_updated_at ON public.ollama_chats (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ollama_worksheets_updated_at ON public.ollama_worksheets (updated_at DESC);
NOTIFY pgrst, 'reload schema';
