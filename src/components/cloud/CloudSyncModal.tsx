import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import {
  INITIAL_ALLOWED_EMAILS,
  SUPABASE_SETUP_SQL,
  formatBytesCompact,
  getOAuthRedirectUrl,
  type AllowedEmailEntry,
  type CloudSummary,
  type SupabasePublicConfig,
} from '../../services/supabaseCloud';
import { formatTimeDe } from '../../utils/id';

export interface CloudUiState {
  configured: boolean;
  config: SupabasePublicConfig | null;
  userEmail: string | null;
  isAuthorized: boolean | null;
  allowedEmails: AllowedEmailEntry[];
  summary: CloudSummary | null;
  isBusy: boolean;
  lastSyncedAt: string | null;
  lastMessage: string | null;
  error: string | null;
}

interface CloudSyncModalProps {
  isOpen: boolean;
  initialTab?: 'sync' | 'allowlist' | 'setup';
  cloud: CloudUiState;
  promptOnStartup: boolean;
  onTogglePromptOnStartup: (enabled: boolean) => void;
  onClose: () => void;
  onSaveConfig: (url: string, anonKey: string) => Promise<void>;
  onDisconnectConfig: () => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncPullChatsOnly: () => Promise<void>;
  onSyncBothWays: () => Promise<void>;
  onPushAll: () => Promise<void>;
  onRefreshSummary: () => Promise<void>;
  onAddAllowedEmail: (email: string, note: string) => Promise<void>;
  onRemoveAllowedEmail: (email: string) => Promise<void>;
}

type ModalTab = 'sync' | 'allowlist' | 'setup';

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  initialTab,
  cloud,
  promptOnStartup,
  onTogglePromptOnStartup,
  onClose,
  onSaveConfig,
  onDisconnectConfig,
  onSignInGoogle,
  onSignOut,
  onSyncPullChatsOnly,
  onSyncBothWays,
  onPushAll,
  onRefreshSummary,
  onAddAllowedEmail,
  onRemoveAllowedEmail,
}) => {
  const [tab, setTab] = useState<ModalTab>(initialTab ?? (cloud.configured ? 'sync' : 'setup'));
  const [urlDraft, setUrlDraft] = useState('');
  const [keyDraft, setKeyDraft] = useState('');
  const [configFeedback, setConfigFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newNote, setNewNote] = useState('');
  const [allowError, setAllowError] = useState<string | null>(null);
  const [sqlCopied, setSqlCopied] = useState(false);
  const [redirectCopied, setRedirectCopied] = useState(false);

  const redirectUrl = getOAuthRedirectUrl();

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab ?? (cloud.configured ? 'sync' : 'setup'));
      setUrlDraft(cloud.config?.url ?? '');
      setKeyDraft(cloud.config?.anonKey ?? '');
      setConfigFeedback(null);
      setAllowError(null);
    }
  }, [isOpen, initialTab, cloud.configured, cloud.config]);

  if (!isOpen) return null;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SETUP_SQL);
      setSqlCopied(true);
      window.setTimeout(() => setSqlCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleCopyRedirect = async () => {
    try {
      await navigator.clipboard.writeText(redirectUrl);
      setRedirectCopied(true);
      window.setTimeout(() => setRedirectCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleSaveConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigFeedback(null);
    try {
      await onSaveConfig(urlDraft, keyDraft);
      setConfigFeedback({
        type: 'ok',
        text: 'Supabase-Verbindung gespeichert. Melde dich jetzt im Tab „Sync & Login“ mit Google an.',
      });
    } catch (err) {
      setConfigFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Verbindung konnte nicht gespeichert werden.',
      });
    }
  };

  const handleAddEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAllowError(null);
    try {
      await onAddAllowedEmail(newEmail, newNote);
      setNewEmail('');
      setNewNote('');
    } catch (err) {
      setAllowError(err instanceof Error ? err.message : 'E-Mail konnte nicht hinzugefügt werden.');
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[105] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4E89]/10 text-[#1D4E89]">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#18202C]">
                Supabase Cloud-Sync (Google Login)
              </h2>
              <p className="text-xs text-slate-500">
                Isolierte <code className="font-mono">ollama_*</code> Tabellen · JSON + Arbeitsblatt-Bilder in privatem Bucket
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#18202C]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50 px-5 py-2">
          {(
            [
              ['sync', 'Sync & Login', Cloud],
              ['allowlist', 'Zugriffsliste', Users],
              ['setup', 'Einrichtung & SQL', KeyRound],
            ] as [ModalTab, string, typeof Cloud][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === id
                  ? 'bg-white text-[#1D4E89] shadow-xs'
                  : 'text-slate-600 hover:text-[#18202C]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm text-[#18202C]">
          {/* Tab 1: Sync & Login */}
          {tab === 'sync' && (
            <>
              {!cloud.configured ? (
                <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                    <span>Supabase ist noch nicht verbunden</span>
                  </div>
                  <p className="leading-relaxed">
                    Hinterlege zuerst deine Supabase Projekt-URL und den öffentlichen Anon-Key im
                    Tab <strong>„Einrichtung & SQL“</strong> (oder als GitHub Secret{' '}
                    <code className="font-mono">VITE_SUPABASE_URL</code> /{' '}
                    <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>).
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('setup')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Jetzt einrichten</span>
                  </button>
                </div>
              ) : !cloud.userEmail ? (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-5 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-xs">
                    <ShieldCheck className="h-6 w-6 text-[#1D4E89]" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#18202C]">Mit Google anmelden</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Nur freigegebene Google-Konten (Standard:{' '}
                      <span className="font-mono">{INITIAL_ALLOWED_EMAILS.join(', ')}</span>)
                      erhalten serverseitig Zugriff auf die Cloud-JSON-Datenbank.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onSignInGoogle()}
                    disabled={cloud.isBusy}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1D4E89] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163D6B] disabled:opacity-60"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Mit Google anmelden</span>
                  </button>
                </div>
              ) : cloud.isAuthorized === false ? (
                <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>Zugriff verweigert</span>
                  </div>
                  <p>
                    Du bist als <strong className="font-mono">{cloud.userEmail}</strong> angemeldet,
                    aber Supabase hat keine Freigabe zurückgegeben. Falls deine E-Mail bereits in{' '}
                    <code className="font-mono">public.ollama_allowed_emails</code> steht, führe
                    bitte das aktualisierte SQL-Script aus dem Tab <strong>„Einrichtung & SQL“</strong>{' '}
                    (inkl. GRANT-Rechten & Schema-Reload) einmalig erneut aus.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onRefreshSummary()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Erneut prüfen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onSignOut()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Abmelden & anderes Konto wählen</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Signed in bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0F766E]/30 bg-[#ECFDF5] px-4 py-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" />
                      <div>
                        <div className="font-bold text-[#064E3B]">{cloud.userEmail}</div>
                        <div className="text-[11px] text-[#065F46]">
                          Freigegeben ·{' '}
                          {cloud.lastSyncedAt
                            ? `Letzter Sync: ${formatTimeDe(cloud.lastSyncedAt)}`
                            : 'Bereit zur Synchronisation'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onSignOut()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#0F766E]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#064E3B] hover:bg-emerald-50"
                    >
                      <LogOut className="h-3 w-3" />
                      <span>Abmelden</span>
                    </button>
                  </div>

                  {/* Cloud stats */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Cloud-Chats</div>
                      <div className="mt-0.5 text-lg font-bold text-[#18202C] tabular-nums">
                        {cloud.summary?.chatCount ?? '–'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Arbeitsblätter</div>
                      <div className="mt-0.5 text-lg font-bold text-[#18202C] tabular-nums">
                        {cloud.summary?.worksheetCount ?? '–'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">Ordner</div>
                      <div className="mt-0.5 text-lg font-bold text-[#18202C] tabular-nums">
                        {cloud.summary?.folderCount ?? '–'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-[11px] text-slate-500">JSON-Speicher</div>
                      <div className="mt-0.5 text-lg font-bold text-[#0F766E] tabular-nums">
                        {cloud.summary ? formatBytesCompact(cloud.summary.totalBytes) : '–'}
                      </div>
                    </div>
                  </div>

                  {/* Space-saving info */}
                  <div className="rounded-xl border border-[#1D4E89]/20 bg-[#EFF6FF] p-3 text-xs leading-relaxed text-[#1E3A8A]">
                    <strong>Isoliert & vollständig:</strong> Alle Daten liegen ausschließlich in
                    eigenen <code className="font-mono">ollama_*</code>-Tabellen (dein bestehendes
                    Projekt bleibt unberührt). <strong>Arbeitsblatt-Bilder</strong> werden im
                    privaten Bucket <code className="font-mono">ollama_images</code> gespeichert und
                    offline-fähig geladen; Chat-Anhänge & PDF-Rohtexte bleiben platzsparend lokal.
                  </div>

                  {/* Sync Actions */}
                  <div className="grid gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      disabled={cloud.isBusy}
                      onClick={() => void onSyncPullChatsOnly()}
                      className="flex flex-col items-start gap-1 rounded-xl border border-[#1D4E89]/40 bg-white p-3 text-left transition-colors hover:bg-[#1D4E89]/5 disabled:opacity-60"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[#1D4E89]">
                        <CloudDownload className="h-4 w-4" />
                        <span>Chats laden (Lazy)</span>
                      </span>
                      <span className="text-[11px] leading-snug text-slate-600">
                        Lädt nur Chats; Blätter entstehen erst beim Öffnen.
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={cloud.isBusy}
                      onClick={() => void onSyncBothWays()}
                      className="flex flex-col items-start gap-1 rounded-xl bg-[#1D4E89] p-3 text-left text-white transition-colors hover:bg-[#163D6B] disabled:opacity-60"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <RefreshCw className={`h-4 w-4 ${cloud.isBusy ? 'animate-spin' : ''}`} />
                        <span>Voll-Sync</span>
                      </span>
                      <span className="text-[11px] leading-snug text-blue-100">
                        Neueste Stände in beide Richtungen abgleichen.
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={cloud.isBusy}
                      onClick={() => void onPushAll()}
                      className="flex flex-col items-start gap-1 rounded-xl border border-slate-300 bg-white p-3 text-left transition-colors hover:border-[#0F766E] hover:bg-emerald-50/40 disabled:opacity-60"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
                        <CloudUpload className="h-4 w-4" />
                        <span>Lokal → Cloud</span>
                      </span>
                      <span className="text-[11px] leading-snug text-slate-600">
                        Kompaktes JSON jetzt in Supabase sichern.
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={promptOnStartup}
                        onChange={(e) => onTogglePromptOnStartup(e.target.checked)}
                      />
                      <span>Beim Öffnen der Seite automatisch zum Sync auffordern</span>
                    </label>
                    <button
                      type="button"
                      disabled={cloud.isBusy}
                      onClick={() => void onRefreshSummary()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4E89] hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${cloud.isBusy ? 'animate-spin' : ''}`} />
                      <span>Übersicht aktualisieren</span>
                    </button>
                  </div>
                </div>
              )}

              {cloud.lastMessage && (
                <div className="flex items-center gap-2 rounded-lg border border-[#0F766E]/30 bg-[#ECFDF5] px-3 py-2 text-xs text-[#064E3B]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" />
                  <span>{cloud.lastMessage}</span>
                </div>
              )}
              {cloud.error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{cloud.error}</span>
                </div>
              )}
            </>
          )}

          {/* Tab 2: Email Allowlist */}
          {tab === 'allowlist' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-slate-600">
                Nur die hier gelisteten Google-E-Mail-Adressen dürfen per Supabase Row Level
                Security (RLS) auf deine Cloud-Daten zugreifen oder weitere E-Mails hinzufügen.
              </p>

              {!cloud.userEmail || cloud.isAuthorized !== true ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  Bitte melde dich zuerst im Tab <strong>„Sync & Login“</strong> mit einem
                  freigegebenen Google-Konto an, um die Liste zu verwalten.
                </div>
              ) : (
                <>
                  <form onSubmit={handleAddEmailSubmit} className="grid gap-2 sm:grid-cols-[1fr_160px_auto]">
                    <input
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#1D4E89] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      placeholder="Notiz (optional)"
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#1D4E89] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={cloud.isBusy}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B] disabled:opacity-60"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Freigeben</span>
                    </button>
                  </form>

                  {allowError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {allowError}
                    </div>
                  )}

                  <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
                    {cloud.allowedEmails.map((entry) => (
                      <li
                        key={entry.email}
                        className="flex items-center justify-between gap-3 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-mono font-semibold text-[#18202C]">
                            {entry.email}
                            {entry.email.toLowerCase() === cloud.userEmail?.toLowerCase() && (
                              <span className="ml-2 font-sans text-[11px] font-medium text-[#0F766E]">
                                (Du)
                              </span>
                            )}
                          </div>
                          {entry.note && (
                            <div className="text-[11px] text-slate-500">{entry.note}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={cloud.isBusy || cloud.allowedEmails.length <= 1}
                          onClick={async () => {
                            setAllowError(null);
                            try {
                              await onRemoveAllowedEmail(entry.email);
                            } catch (err) {
                              setAllowError(
                                err instanceof Error ? err.message : 'Löschen fehlgeschlagen.'
                              );
                            }
                          }}
                          title="Freigabe entfernen"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {/* Tab 3: Setup & SQL */}
          {tab === 'setup' && (
            <div className="space-y-4 text-xs leading-relaxed">
              {/* Step 1: SQL */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-[#18202C]">
                    1. Tabellen, RLS & initiale E-Mails in Supabase anlegen
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#18202C] hover:border-[#1D4E89] hover:text-[#1D4E89]"
                  >
                    {sqlCopied ? (
                      <>
                        <Check className="h-3 w-3 text-[#0F766E]" />
                        <span>SQL kopiert</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>SQL kopieren</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-slate-600">
                  Füge das SQL-Script in deinem Supabase-Projekt unter{' '}
                  <strong>SQL Editor → New Query</strong> ein und klicke auf <strong>Run</strong>.
                  Es legt ausschließlich neue Tabellen mit dem Präfix{' '}
                  <code className="font-mono">ollama_</code> (<code className="font-mono">ollama_allowed_emails</code>,{' '}
                  <code className="font-mono">ollama_chats</code>,{' '}
                  <code className="font-mono">ollama_worksheets</code>,{' '}
                  <code className="font-mono">ollama_folders</code>) sowie den privaten Bucket{' '}
                  <code className="font-mono">ollama_images</code> an. Bestehende Tabellen (z. B.{' '}
                  <code className="font-mono">allowed_users</code>,{' '}
                  <code className="font-mono">attachments</code>,{' '}
                  <code className="font-mono">events</code>, <code className="font-mono">todos</code>)
                  werden <strong>nicht</strong> verändert. Initial freigegeben:{' '}
                  <code className="font-mono">torgeerik@gmail.com</code> &{' '}
                  <code className="font-mono">torgeerik@googlemail.com</code>.
                </p>
              </div>

              {/* Step 2: Google OAuth */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <h3 className="font-bold text-[#18202C]">
                  2. Google Login & Redirect-URL aktivieren
                </h3>
                <ol className="list-decimal space-y-1 pl-5 text-slate-600">
                  <li>
                    Aktiviere in Supabase unter <strong>Authentication → Providers → Google</strong>{' '}
                    den Google-Login (Client-ID & Secret aus der Google Cloud Console).
                  </li>
                  <li>
                    Trage unter <strong>Authentication → URL Configuration → Redirect URLs</strong>{' '}
                    diese Adresse ein:
                  </li>
                </ol>
                <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5">
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-800">
                    {redirectUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyRedirect}
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#1D4E89] hover:underline"
                  >
                    {redirectCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{redirectCopied ? 'Kopiert' : 'Kopieren'}</span>
                  </button>
                </div>
              </div>

              {/* Step 3: Public connection */}
              <form
                onSubmit={handleSaveConfigSubmit}
                className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <h3 className="font-bold text-[#18202C]">
                  3. Öffentliche Supabase-Verbindung hinterlegen
                </h3>
                {cloud.config?.source === 'env' ? (
                  <div className="rounded-lg border border-[#0F766E]/30 bg-[#ECFDF5] px-3 py-2 text-[11px] text-[#064E3B]">
                    Verbindung wurde fest über Build-Umgebungsvariablen (
                    <code className="font-mono">VITE_SUPABASE_URL</code> /{' '}
                    <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>) konfiguriert.
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Supabase Project URL
                      </label>
                      <input
                        type="url"
                        value={urlDraft}
                        onChange={(e) => setUrlDraft(e.target.value)}
                        placeholder="https://dein-projekt.supabase.co"
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-[#1D4E89] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                        Öffentlicher Anon / Publishable Key (NIEMALS service_role!)
                      </label>
                      <input
                        type="password"
                        value={keyDraft}
                        onChange={(e) => setKeyDraft(e.target.value)}
                        placeholder="eyJhbGciOi... oder sb_publishable_..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-[#1D4E89] focus:outline-none"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Der öffentliche Anon-Key ist sicher für den Browser, weil Row Level Security
                      in PostgreSQL alle Anfragen ohne freigegebenes Google-Login blockiert. Für
                      GitHub Pages kannst du beide Werte auch als Repository Secrets hinterlegen.
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Verbindung speichern</span>
                      </button>
                      {cloud.configured && (
                        <button
                          type="button"
                          onClick={() => void onDisconnectConfig()}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Unlink className="h-3.5 w-3.5" />
                          <span>Verbindung trennen</span>
                        </button>
                      )}
                    </div>
                  </>
                )}

                {configFeedback && (
                  <div
                    className={`rounded-lg px-3 py-2 text-[11px] ${
                      configFeedback.type === 'ok'
                        ? 'border border-[#0F766E]/30 bg-[#ECFDF5] text-[#064E3B]'
                        : 'border border-red-200 bg-red-50 text-red-800'
                    }`}
                  >
                    {configFeedback.text}
                  </div>
                )}
              </form>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-500">
          <span>
            {cloud.configured ? `Status: verbunden (${cloud.config?.source === 'env' ? 'Env' : 'Lokal'})` : 'Noch nicht konfiguriert'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
};
