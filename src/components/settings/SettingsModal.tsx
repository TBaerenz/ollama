import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FolderCheck,
  FolderOpen,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import type { AppSettings, OllamaModel } from '../../types/chat';
import { fetchOllamaModels, isLocalUrl } from '../../services/ollamaClient';
import { getEstimatedStorageUsage } from '../../services/storage';
import { isFileSystemAccessSupported } from '../../services/localFolderSync';
import { formatTimeDe } from '../../utils/id';

export interface DiskSyncUiState {
  folderName: string | null;
  permission: 'granted' | 'prompt' | 'denied' | 'none';
  lastSavedAt: string | null;
  isSaving: boolean;
  error: string | null;
  isPersistentStorage: boolean;
}

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  diskSync: DiskSyncUiState;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
  onClearAllData: () => void;
  onModelsUpdated: (models: OllamaModel[]) => void;
  onPickDiskFolder: () => Promise<void>;
  onReconnectDiskFolder: () => Promise<void>;
  onSyncNowToDisk: () => Promise<void>;
  onRestoreFromDisk: () => Promise<void>;
  onDisconnectDiskFolder: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  diskSync,
  onSave,
  onClose,
  onClearAllData,
  onModelsUpdated,
  onPickDiskFolder,
  onReconnectDiskFolder,
  onSyncNowToDisk,
  onRestoreFromDisk,
  onDisconnectDiskFolder,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [testState, setTestState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');
  const [storageInfo, setStorageInfo] = useState<{ usedMB: string; countChats: number; countWorksheets: number } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(settings);
      setTestState('idle');
      setTestMessage('');
      setConfirmReset(false);
      void getEstimatedStorageUsage().then(setStorageInfo);
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const urlIsLocal = isLocalUrl(draft.ollamaBaseUrl);

  const handleTestConnection = async () => {
    setTestState('loading');
    setTestMessage('');
    try {
      const models = await fetchOllamaModels(draft);
      onModelsUpdated(models);
      setTestState('ok');
      setTestMessage(
        models.length > 0
          ? `Verbunden! ${models.length} lokale${models.length === 1 ? 's Modell' : ' Modelle'} gefunden.`
          : 'Ollama ist erreichbar, aber es sind noch keine Modelle installiert (z. B. `ollama pull qwen2.5:7b`).'
      );
    } catch (err) {
      setTestState('error');
      setTestMessage(
        err instanceof Error
          ? err.message
          : 'Verbindung zu Ollama fehlgeschlagen.'
      );
    }
  };

  const handleApply = () => {
    onSave(draft);
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E6EC] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#18202C]">
              Einstellungen & Datenschutz
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Lokale Ollama-Anbindung, Generierungsparameter & DSGVO-Status
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#18202C]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-sm">
          {/* Privacy confirmation */}
          <div className="rounded-xl border border-[#0F766E]/30 bg-[#ECFDF5] p-3.5 text-xs text-[#064E3B]">
            <div className="flex items-center gap-2 font-semibold text-[#0F766E]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>DSGVO- & Offline-Schutz aktiv</span>
            </div>
            <ul className="mt-2 space-y-1 pl-6 list-disc leading-relaxed">
              <li>Strikte Content Security Policy (CSP) erlaubt nur lokale Anfragen & optional dein eigenes Supabase-Projekt.</li>
              <li>Keine Google Fonts, keine CDNs, kein Tracking.</li>
              <li>PDF-, DOCX- und Text-Analysen sowie Exporte erfolgen zu 100 % im Browser.</li>
              <li>Alle Chats, Arbeitsblätter und Bilder liegen lokal in IndexedDB (optionaler Cloud-Sync nutzt isolierte <code className="font-mono">ollama_*</code>-Tabellen + privaten Bilder-Bucket).</li>
            </ul>
          </div>

          {/* Ollama connection */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ollama-Verbindung
            </h3>

            <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <input
                type="checkbox"
                checked={draft.useProxy}
                onChange={(e) => setDraft({ ...draft, useProxy: e.target.checked })}
                className="mt-0.5"
              />
              <span>
                <span className="block font-semibold text-[#18202C]">
                  Lokalen Vite-Proxy verwenden {import.meta.env.DEV ? '(empfohlen)' : '(nur bei npm run dev)'}
                </span>
                <span className="mt-0.5 block text-slate-600">
                  Leitet Anfragen über <code className="font-mono">/api/ollama</code> an{' '}
                  <code className="font-mono">http://127.0.0.1:11434</code> weiter und vermeidet CORS-Probleme.
                  {!import.meta.env.DEV && (
                    <span className="mt-1 block font-medium text-amber-800">
                      Hinweis: In diesem Produktions-Build (z. B. GitHub Pages / Preview) ist kein Vite-Proxy vorhanden — deaktiviere diese Option für die Direktverbindung.
                    </span>
                  )}
                </span>
              </span>
            </label>

            {!draft.useProxy && (
              <div className="space-y-1.5">
                <label htmlFor="ollama-url" className="block text-xs font-medium text-slate-700">
                  Manuelle Ollama-URL
                </label>
                <input
                  id="ollama-url"
                  type="url"
                  value={draft.ollamaBaseUrl}
                  onChange={(e) => setDraft({ ...draft, ollamaBaseUrl: e.target.value })}
                  placeholder="http://127.0.0.1:11434"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-[#1D4E89] focus:outline-none focus:ring-2 focus:ring-[#1D4E89]/15"
                />
                {!urlIsLocal && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <span>
                      Warnung: Dies ist keine lokale Adresse (<code className="font-mono">localhost</code> /{' '}
                      <code className="font-mono">127.0.0.1</code>). Die CSP blockiert externe Ziele zum Datenschutz.
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testState === 'loading'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#18202C] hover:border-[#1D4E89] hover:text-[#1D4E89] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${testState === 'loading' ? 'animate-spin' : ''}`} />
                <span>Verbindung prüfen</span>
              </button>

              {testState === 'ok' && (
                <span className="flex items-center gap-1.5 text-xs font-medium text-[#0F766E]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {testMessage}
                </span>
              )}
              {testState === 'error' && (
                <span className="flex items-center gap-1.5 text-xs text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {testMessage}
                </span>
              )}
            </div>
          </div>

          {/* Temperature & System prompt */}
          <div className="space-y-3 border-t border-[#E2E6EC] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Modell-Steuerung
            </h3>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label htmlFor="temp-slider" className="font-medium text-slate-700">
                  Temperatur (Kreativität)
                </label>
                <span className="font-mono font-semibold text-[#1D4E89] tabular-nums">
                  {draft.temperature.toFixed(1)}
                </span>
              </div>
              <input
                id="temp-slider"
                type="range"
                min={0}
                max={1.2}
                step={0.1}
                value={draft.temperature}
                onChange={(e) => setDraft({ ...draft, temperature: Number(e.target.value) })}
                className="w-full accent-[#1D4E89]"
              />
              <div className="mt-0.5 flex justify-between text-[11px] text-slate-500">
                <span>0.0 (Präzises JSON)</span>
                <span>0.4 (Empfohlen)</span>
                <span>1.2 (Kreativ)</span>
              </div>
            </div>

            <div>
              <label htmlFor="custom-system-prompt" className="mb-1 block text-xs font-medium text-slate-700">
                Eigener Zusatz-System-Prompt (optional)
              </label>
              <textarea
                id="custom-system-prompt"
                rows={3}
                value={draft.customSystemPrompt}
                onChange={(e) => setDraft({ ...draft, customSystemPrompt: e.target.value })}
                placeholder="z. B. Verwende einfache Sprache für eine 5. Klasse Realschule und nutze das 'Du'."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed focus:border-[#1D4E89] focus:outline-none focus:ring-2 focus:ring-[#1D4E89]/15"
              />
            </div>
          </div>

          {/* Local Storage & Automatic Disk Sync */}
          <div className="space-y-3 border-t border-[#E2E6EC] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Database className="h-3.5 w-3.5" />
                <span>Lokaler Speicher</span>
              </h3>
              {storageInfo && (
                <span className="text-xs text-slate-600 tabular-nums">
                  {storageInfo.countChats} Chats · {storageInfo.countWorksheets} Blätter · {storageInfo.usedMB} MB
                </span>
              )}
            </div>

            {/* Automatic local hard-drive folder sync */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4E89]" />
                  <div>
                    <div className="font-semibold text-[#18202C]">
                      Automatisch als echte Dateien auf der Festplatte speichern
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                      Wähle einmal einen Ordner auf deinem PC (z. B. <code className="font-mono">Dokumente/OllamaLokal</code>). Alle Chats, Ordner und Arbeitsblätter werden automatisch als <code className="font-mono">.json</code>-Dateien gesichert und überleben selbst gelöschte Browserdaten.
                    </p>
                  </div>
                </div>
              </div>

              {!isFileSystemAccessSupported() ? (
                <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span>
                    Dieser Browser unterstützt kein direktes Schreiben in lokale Ordner (File System Access API). Bitte nutze Chrome, Edge, Brave oder Opera für die automatische Festplatten-Synchronisation.
                  </span>
                </div>
              ) : diskSync.folderName ? (
                <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold text-[#18202C]">
                      <FolderCheck className={`h-4 w-4 ${diskSync.permission === 'granted' ? 'text-[#0F766E]' : 'text-amber-600'}`} />
                      <span>Ordner: {diskSync.folderName}</span>
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {diskSync.isSaving
                        ? 'Speichere...'
                        : diskSync.permission === 'granted'
                        ? diskSync.lastSavedAt
                          ? `Zuletzt gesichert: ${formatTimeDe(diskSync.lastSavedAt)}`
                          : 'Aktiv'
                        : 'Zugriff pausiert (bitte reaktivieren)'}
                    </span>
                  </div>

                  {diskSync.error && (
                    <div className="text-[11px] text-red-700">{diskSync.error}</div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {diskSync.permission !== 'granted' ? (
                      <button
                        type="button"
                        onClick={() => void onReconnectDiskFolder()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#163D6B]"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        <span>Zugriff reaktivieren</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onSyncNowToDisk()}
                        disabled={diskSync.isSaving}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#18202C] hover:border-[#1D4E89] hover:text-[#1D4E89] disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3 w-3 ${diskSync.isSaving ? 'animate-spin' : ''}`} />
                        <span>Jetzt sichern</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void onRestoreFromDisk()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#0F766E] hover:text-[#0F766E]"
                    >
                      <FolderOpen className="h-3 w-3" />
                      <span>Aus Ordner laden</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void onPickDiskFolder()}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Ordner ändern
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDisconnectDiskFolder()}
                      className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Unlink className="h-3 w-3" />
                      <span>Trennen</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onPickDiskFolder()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B]"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Speicherordner auf Festplatte wählen</span>
                  </button>
                  {diskSync.error && (
                    <span className="text-[11px] text-red-700">{diskSync.error}</span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <ShieldCheck className={`h-3.5 w-3.5 shrink-0 ${diskSync.isPersistentStorage ? 'text-[#0F766E]' : 'text-slate-400'}`} />
                <span>
                  Browser-Speicher (IndexedDB):{' '}
                  <strong>
                    {diskSync.isPersistentStorage
                      ? 'Dauerhaft geschützt (kein automatisches Löschen)'
                      : 'Standard'}
                  </strong>
                </span>
              </div>
            </div>

            {confirmReset ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                <span>Wirklich alle lokalen Chats und Arbeitsblätter im Browser löschen?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-slate-700"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAllData();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="rounded bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700"
                  >
                    Endgültig löschen
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Browser-Speicher zurücksetzen</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#E2E6EC] bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="rounded-lg bg-[#1D4E89] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B]"
          >
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
};
