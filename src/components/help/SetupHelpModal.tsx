import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  HardDrive,
  Search,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';

interface SetupHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type HelpTab = 'quickstart' | 'commands' | 'errors' | 'storage';

interface CommandItem {
  title: string;
  description: string;
  command: string;
  category: 'setup' | 'models' | 'diag';
  note?: string;
}

interface ErrorItem {
  id: string;
  errorTitle: string;
  symptom: string;
  cause: string;
  steps: string[];
  command?: string;
}

const CopyCommandBox: React.FC<{ command: string; label?: string }> = ({ command, label }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-700/80 bg-[#0F172A]">
      {label && (
        <div className="flex items-center justify-between border-b border-slate-700/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          <span>{label}</span>
          <span>PowerShell</span>
        </div>
      )}
      <div className="flex items-start justify-between gap-2 px-3 py-2.5">
        <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all font-mono text-[12px] leading-relaxed text-emerald-300">
          {command}
        </pre>
        <button
          type="button"
          onClick={handleCopy}
          title="Befehl kopieren"
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span>Kopiert</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Kopieren</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};

export const SetupHelpModal: React.FC<SetupHelpModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<HelpTab>('quickstart');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedErrorId, setExpandedErrorId] = useState<string>('failed-to-fetch');

  const appOrigin = useMemo(() => {
    if (typeof window === 'undefined') return 'https://tbaerenz.github.io';
    const origin = window.location.origin;
    return origin && origin.startsWith('http') ? origin : 'https://tbaerenz.github.io';
  }, []);

  const commands: CommandItem[] = useMemo(
    () => [
      {
        category: 'setup',
        title: 'Ollama-Version prüfen',
        description: 'Prüft, ob Ollama korrekt installiert ist und von PowerShell gefunden wird.',
        command: 'ollama --version',
      },
      {
        category: 'setup',
        title: 'Zugriff für diese Website DAUERHAFT erlauben (empfohlen)',
        description:
          'Setzt die Windows-Benutzervariable OLLAMA_ORIGINS dauerhaft, damit du sie nicht bei jedem Start neu eingeben musst.',
        command: `[Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "${appOrigin}", "User")`,
        note: 'Danach PowerShell einmal schließen, neu öffnen und Ollama neu starten.',
      },
      {
        category: 'setup',
        title: 'Zugriff für diese Website TEMPORÄR erlauben (nur aktuelle Sitzung)',
        description: 'Gilt nur für das gerade offene PowerShell-Fenster — ideal zum schnellen Testen.',
        command: `$env:OLLAMA_ORIGINS="${appOrigin}"\nollama serve`,
      },
      {
        category: 'setup',
        title: 'Laufendes Ollama komplett beenden',
        description: 'Beendet Hintergrundprozesse von Ollama (z. B. wenn Port 11434 schon belegt ist).',
        command: 'Stop-Process -Name "ollama*" -Force -ErrorAction SilentlyContinue',
      },
      {
        category: 'setup',
        title: 'Ollama-Server starten',
        description: 'Startet den lokalen KI-Server unter http://127.0.0.1:11434. Dieses Fenster offen lassen.',
        command: 'ollama serve',
      },
      {
        category: 'models',
        title: 'Empfohlenes Modell für Arbeitsblätter laden (ca. 4,7 GB)',
        description: 'Gute Balance aus Geschwindigkeit, Deutschkenntnissen und zuverlässigem Arbeitsblatt-JSON.',
        command: 'ollama pull qwen2.5:7b',
      },
      {
        category: 'models',
        title: 'Kleines, schnelles Modell laden (für ältere PCs / wenig VRAM)',
        description: 'Läuft auch auf Laptops oder GPUs mit 4 GB Speicher oder auf der CPU deutlich flüssiger.',
        command: 'ollama pull qwen2.5:3b',
      },
      {
        category: 'models',
        title: 'Alternative Allrounder-Modelle laden',
        description: 'Gemma 3 (gut für Texte) oder Llama 3.1 (starkes Allgemeinmodell).',
        command: 'ollama pull gemma3:4b\n# oder:\nollama pull llama3.1:8b',
      },
      {
        category: 'models',
        title: 'Modell für Bildanalyse (Vision) laden',
        description: 'Erlaubt es, hochgeladene Bilder direkt im KI-Chat analysieren zu lassen.',
        command: 'ollama pull llava:7b',
      },
      {
        category: 'models',
        title: 'Alle installierten Modelle anzeigen',
        description: 'Zeigt Namen, Größe und letztes Änderungsdatum deiner lokalen Modelle.',
        command: 'ollama list',
      },
      {
        category: 'models',
        title: 'Modell direkt im Terminal testen',
        description: 'Prüft, ob das Modell ohne die Web-App sauber antwortet (Beenden mit /bye).',
        command: 'ollama run qwen2.5:7b "Erkläre Fotosynthese in zwei Sätzen."',
      },
      {
        category: 'models',
        title: 'Modell löschen (Speicherplatz freigeben)',
        description: 'Entfernt ein nicht mehr benötigtes Modell dauerhaft von der Festplatte.',
        command: 'ollama rm qwen2.5:3b',
      },
      {
        category: 'models',
        title: 'Gerade geladene Modelle & GPU/CPU-Nutzung anzeigen',
        description: 'Zeigt, ob dein Modell im Grafikkarten-Speicher (GPU) oder Arbeitsspeicher (CPU) läuft.',
        command: 'ollama ps',
      },
      {
        category: 'diag',
        title: 'Ollama-API lokal testen',
        description: 'Gibt direkt in PowerShell zurück, ob der lokale Server auf Port 11434 antwortet.',
        command: 'Invoke-RestMethod http://127.0.0.1:11434/api/tags',
      },
      {
        category: 'diag',
        title: 'Gesetzte OLLAMA_ORIGINS überprüfen',
        description: 'Zeigt sowohl die temporäre Sitzungsvariable als auch die dauerhafte Windows-Einstellung.',
        command:
          'Write-Host "Sitzung: $env:OLLAMA_ORIGINS"\nWrite-Host "Dauerhaft: $([Environment]::GetEnvironmentVariable(\'OLLAMA_ORIGINS\', \'User\'))"',
      },
      {
        category: 'diag',
        title: 'Prüfen, ob Port 11434 belegt ist',
        description: 'Zeigt den Prozess an, der gerade auf dem Ollama-Port lauscht.',
        command: 'Get-NetTCPConnection -LocalPort 11434 -ErrorAction SilentlyContinue | Select-Object LocalAddress, LocalPort, State, OwningProcess',
      },
      {
        category: 'diag',
        title: 'NVIDIA-Grafikkarte & freien VRAM prüfen',
        description: 'Hilft zu erkennen, ob ein Modell in den Grafikspeicher passt.',
        command: 'nvidia-smi',
      },
    ],
    [appOrigin]
  );

  const errors: ErrorItem[] = useMemo(
    () => [
      {
        id: 'failed-to-fetch',
        errorTitle: 'http://127.0.0.1:11434 failed to fetch / NetworkError',
        symptom: 'Die App kann keine Verbindung zu Ollama aufbauen und zeigt eine Warnung an.',
        cause:
          'Entweder läuft Ollama gerade nicht, die Website-Adresse fehlt in OLLAMA_ORIGINS (CORS-Block), oder der Browser blockiert HTTPS→HTTP.',
        steps: [
          'Prüfe in PowerShell mit dem Befehl unten, ob Ollama läuft.',
          `Stelle sicher, dass OLLAMA_ORIGINS genau "${appOrigin}" enthält (ohne Schrägstrich am Ende).`,
          'Schließe vorhandene Ollama-Hintergrundprozesse (oder das Lama-Symbol unten rechts in der Taskleiste) und starte ollama serve neu.',
          'Falls du Brave/Firefox nutzt: Erlaube für diese Seite lokale Zugriffe bzw. deaktiviere „Shields“ für diese URL.',
        ],
        command: `Stop-Process -Name "ollama*" -Force -ErrorAction SilentlyContinue\n$env:OLLAMA_ORIGINS="${appOrigin}"\nollama serve`,
      },
      {
        id: 'http-404',
        errorTitle: 'Ollama antwortete mit HTTP 404',
        symptom: 'Verbindung wird versucht, bricht aber sofort mit Statuscode 404 ab.',
        cause:
          'Meistens ist in den Einstellungen noch „Lokalen Vite-Proxy verwenden“ aktiviert (funktioniert nur lokal im Dev-Modus, nicht auf GitHub Pages) oder die URL endet fälschlich auf /api.',
        steps: [
          'Öffne unten links „Einstellungen & Datenschutz“.',
          'Deaktiviere auf der Online-Seite den Haken „Lokalen Vite-Proxy verwenden“.',
          'Trage als Server-URL exakt http://127.0.0.1:11434 ein (ohne /api oder / am Ende).',
          'Klicke auf „Verbindung testen“ und anschließend auf „Speichern“.',
        ],
      },
      {
        id: 'no-models',
        errorTitle: 'Ollama ist erreichbar, aber es sind noch keine Modelle installiert',
        symptom: 'Die Verbindung klappt, aber die Modell-Auswahl links ist leer.',
        cause: 'Ollama selbst ist zwar gestartet, aber es wurde noch kein Sprachmodell heruntergeladen.',
        steps: [
          'Öffne ein NEUES PowerShell-Fenster (das Fenster mit ollama serve offen lassen!).',
          'Führe den Download-Befehl unten aus und warte, bis 100 % erreicht sind.',
          'Klicke in der App links neben der Modell-Auswahl auf das Aktualisieren-Symbol.',
        ],
        command: 'ollama pull qwen2.5:7b',
      },
      {
        id: 'port-in-use',
        errorTitle: 'bind: Only one usage of each socket address / Port 11434 already in use',
        symptom: 'Beim Start von ollama serve erscheint eine rote Fehlermeldung, dass Port 11434 belegt ist.',
        cause: 'Die Ollama-Desktop-App läuft bereits automatisch im Hintergrund (Infobereich unten rechts neben der Uhr).',
        steps: [
          'Mache unten rechts in der Windows-Taskleiste einen Rechtsklick auf das Lama-Symbol → „Quit Ollama“.',
          'Oder beende den Prozess direkt per PowerShell mit dem Befehl unten.',
          'Starte Ollama anschließend mit gesetztem OLLAMA_ORIGINS neu.',
        ],
        command: `Stop-Process -Name "ollama*" -Force -ErrorAction SilentlyContinue\n$env:OLLAMA_ORIGINS="${appOrigin}"\nollama serve`,
      },
      {
        id: 'cmdlet-not-found',
        errorTitle: 'Die Benennung „ollama“ wurde nicht als Name eines Cmdlet erkannt',
        symptom: 'PowerShell kennt den Befehl ollama nicht.',
        cause: 'Ollama ist noch nicht installiert oder PowerShell wurde noch nicht neu gestartet, nachdem Ollama installiert wurde.',
        steps: [
          'Schließe alle offenen PowerShell-Fenster komplett und öffne PowerShell neu.',
          'Wenn der Fehler bleibt, lade Ollama von ollama.com herunter und installiere es erneut.',
          'Prüfe anschließend mit dem Befehl unten, ob der Befehl jetzt erkannt wird.',
        ],
        command: 'ollama --version',
      },
      {
        id: 'skipping-cuda',
        errorTitle: 'skipping CUDA device / KI antwortet sehr langsam',
        symptom: 'Im Server-Fenster steht eine Meldung zu CUDA / compute capability oder Antworten dauern lange.',
        cause:
          'Bei älteren NVIDIA-Karten (z. B. GTX 1070, Compute Capability 6.1) überspringt Ollama zuerst die neuere CUDA-13-Bibliothek und nutzt automatisch CUDA 12. Erst wenn danach kein „library=CUDA“ erscheint, weicht Ollama auf die CPU aus.',
        steps: [
          'Schau im Server-Fenster ein paar Zeilen tiefer: Steht dort „inference compute ... library=CUDA“ (z. B. mit cuda_v12), ist alles in Ordnung und die Meldung davor harmlos.',
          'Prüfe während einer Anfrage mit ollama ps, ob bei PROCESSOR „GPU“ oder „CPU“ steht.',
          'Falls wirklich nur „CPU“ genutzt wird, nimm am besten ein kleineres, flottes Modell (3B–4B) — das läuft deutlich schneller.',
        ],
        command: 'ollama ps\n# Schnelleres Modell für CPU / wenig VRAM:\nollama pull qwen2.5:3b',
      },
      {
        id: 'json-parse-error',
        errorTitle: 'Arbeitsblatt konnte nicht vollständig gelesen werden (JSON-Fehler)',
        symptom: 'Statt eines fertigen Arbeitsblatts erscheint eine gelbe Hinweis-Karte im Chat.',
        cause:
          'Sehr kleine Modelle (unter 7B) vergessen manchmal eine schließende Klammer oder schreiben Kommentare ins JSON-Format.',
        steps: [
          'Klicke zuerst auf „Erneut versuchen“ direkt in der Hinweis-Karte.',
          'Klappt es wiederholt nicht, wechsle links auf ein stärkeres Modell wie qwen2.5:7b oder qwen2.5:14b.',
          'Wenn du nur einen Baustein ändern willst, nutze direkt den „KI“-Button an genau diesem Element.',
        ],
      },
      {
        id: 'folder-sync-prompt',
        errorTitle: '„Sync fortsetzen“ blinkt/erscheint nach Browser-Neustart',
        symptom: 'Oben über den Einstellungen erscheint nach dem Neuladen ein gelber Hinweis für deinen Speicherordner.',
        cause:
          'Aus Sicherheitsgründen verlangen Chrome, Edge und Brave nach jedem kompletten Browser-Neustart einmalig deine Bestätigung für den Ordnerzugriff.',
        steps: [
          'Klicke links einmal auf „Sync fortsetzen: <dein Ordner>“.',
          'Bestätige im Browser-Dialog „Dateien bearbeiten“.',
          'Ab sofort werden alle Änderungen wieder vollautomatisch im Hintergrund gespeichert.',
        ],
      },
      {
        id: 'browser-no-fsa',
        errorTitle: 'Kein direkter Ordnerzugriff in Firefox oder Safari',
        symptom: 'In den Einstellungen lässt sich kein lokaler Festplatten-Ordner verknüpfen.',
        cause:
          'Firefox und Safari unterstützen die File System Access API bisher nicht. Alle Daten werden aber trotzdem lokal in IndexedDB gespeichert.',
        steps: [
          'Nutze für automatisches Speichern als echte Dateien auf deiner Festplatte Chrome, Edge, Brave oder Opera.',
          'Alternativ kannst du jedes Arbeitsblatt oben über das JSON-Icon manuell auf deinem Gerät sichern.',
        ],
      },
    ],
    [appOrigin]
  );

  if (!isOpen) return null;

  const q = searchQuery.trim().toLowerCase();
  const filteredCommands = q
    ? commands.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.command.toLowerCase().includes(q)
      )
    : commands;

  const filteredErrors = q
    ? errors.filter(
        (e) =>
          e.errorTitle.toLowerCase().includes(q) ||
          e.symptom.toLowerCase().includes(q) ||
          e.cause.toLowerCase().includes(q) ||
          e.steps.some((s) => s.toLowerCase().includes(q)) ||
          (e.command ?? '').toLowerCase().includes(q)
      )
    : errors;

  return (
    <div
      className="no-print fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4E89]/10 text-[#1D4E89]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#18202C]">
                Anleitung, PowerShell-Befehle & Fehlerhilfe
              </h2>
              <p className="text-xs text-slate-500">
                Schritt-für-Schritt-Start für Windows mit Ollama · Deine App-Adresse:{' '}
                <span className="font-mono font-medium text-slate-700">{appOrigin}</span>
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

        {/* Navigation Tabs + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 text-xs font-semibold">
            {(
              [
                ['quickstart', 'Schnellstart', BookOpen],
                ['commands', 'PowerShell-Befehle', Terminal],
                ['errors', 'Fehlerhilfe', Wrench],
                ['storage', 'Speichern & Backup', HardDrive],
              ] as [HelpTab, string, typeof BookOpen][]
            ).map(([tab, label, Icon]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 whitespace-nowrap transition-colors ${
                  activeTab === tab
                    ? 'bg-white text-[#1D4E89] shadow-xs'
                    : 'text-slate-600 hover:text-[#18202C]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {(activeTab === 'commands' || activeTab === 'errors') && (
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Befehl oder Fehler suchen..."
                className="w-48 bg-transparent text-xs focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 text-sm text-[#18202C]">
          {activeTab === 'quickstart' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[#1D4E89]/25 bg-[#EFF6FF] p-4 text-xs leading-relaxed text-[#1E3A8A]">
                <strong>Wichtig für den Anfang:</strong> Alle KI-Berechnungen laufen komplett lokal
                auf deinem eigenen PC über <strong>Ollama</strong>. Deshalb brauchst du PowerShell
                nur, um Ollama einmal richtig zu erlauben und dein erstes Sprachmodell herunterzuladen.
              </div>

              {/* Step 1 */}
              <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1D4E89] text-xs font-bold text-white">
                    1
                  </span>
                  <h3 className="font-bold text-[#18202C]">PowerShell öffnen & Installation prüfen</h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Drücke die Windows-Taste, tippe <strong>PowerShell</strong> ein und öffne es.
                  Prüfe danach, ob Ollama installiert ist:
                </p>
                <CopyCommandBox command="ollama --version" />
                <p className="text-[11px] text-slate-500">
                  Wird eine Versionsnummer angezeigt (z. B. <code>0.x.x</code>), ist alles bereit.
                  Wenn „nicht erkannt“ erscheint, installiere Ollama von ollama.com und öffne PowerShell neu.
                </p>
              </div>

              {/* Step 2 */}
              <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1D4E89] text-xs font-bold text-white">
                    2
                  </span>
                  <h3 className="font-bold text-[#18202C]">
                    Diese Website einmalig in Windows freigeben
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Damit dein Browser lokal mit Ollama sprechen darf, muss diese Web-Adresse in der
                  Umgebungsvariable <code>OLLAMA_ORIGINS</code> stehen. Dieser Befehl speichert das
                  <strong> dauerhaft</strong> für dein Windows-Konto:
                </p>
                <CopyCommandBox
                  label="Einmalig ausführen (dauerhaft)"
                  command={`[Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "${appOrigin}", "User")`}
                />
                <p className="text-[11px] text-slate-500">
                  Danach PowerShell schließen, neu öffnen und weiter mit Schritt 3.
                </p>
              </div>

              {/* Step 3 */}
              <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1D4E89] text-xs font-bold text-white">
                    3
                  </span>
                  <h3 className="font-bold text-[#18202C]">Laufendes Ollama neu starten</h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Falls Ollama schon im Hintergrund läuft (Lama-Symbol unten rechts in der Taskleiste),
                  beende es kurz und starte den Server frisch, damit die neue Freigabe aktiv wird:
                </p>
                <CopyCommandBox
                  label="Alten Dienst stoppen & frisch starten"
                  command={`Stop-Process -Name "ollama*" -Force -ErrorAction SilentlyContinue\n$env:OLLAMA_ORIGINS="${appOrigin}"\nollama serve`}
                />
                <p className="text-[11px] text-amber-800">
                  <strong>Lass dieses PowerShell-Fenster offen</strong>, solange du die App nutzt.
                  Sobald dort <code>Listening on 127.0.0.1:11434</code> steht, läuft der Server!
                </p>
              </div>

              {/* Step 4 */}
              <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1D4E89] text-xs font-bold text-white">
                    4
                  </span>
                  <h3 className="font-bold text-[#18202C]">Erstes KI-Modell herunterladen</h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Öffne ein <strong>zweites PowerShell-Fenster</strong> und lade dein erstes Modell
                  (empfohlen für Arbeitsblätter auf Deutsch: <code>qwen2.5:7b</code>):
                </p>
                <CopyCommandBox label="Standard-Empfehlung (ca. 4,7 GB)" command="ollama pull qwen2.5:7b" />
                <p className="text-[11px] text-slate-500">
                  Tipp für schwächere PCs / ältere Grafikkarten: <code>ollama pull qwen2.5:3b</code>{' '}
                  (nur ca. 2 GB, deutlich schneller).
                </p>
              </div>

              {/* Step 5 */}
              <div className="space-y-2 rounded-xl border border-[#0F766E]/30 bg-[#ECFDF5] p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F766E] text-xs font-bold text-white">
                    5
                  </span>
                  <h3 className="font-bold text-[#064E3B]">In der App verbinden & loslegen</h3>
                </div>
                <ul className="list-disc space-y-1 pl-5 text-xs text-[#064E3B]">
                  <li>
                    Öffne <strong>Einstellungen & Datenschutz</strong> und prüfe, dass auf der Online-Seite
                    der Haken <em>„Lokalen Vite-Proxy verwenden“</em> <strong>aus</strong> ist.
                  </li>
                  <li>
                    Die Server-URL muss exakt <code>http://127.0.0.1:11434</code> lauten.
                  </li>
                  <li>
                    Klicke links neben der Modell-Auswahl auf das Aktualisieren-Symbol — dein Modell
                    erscheint sofort!
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'commands' && (
            <div className="space-y-5">
              {(['setup', 'models', 'diag'] as const).map((cat) => {
                const items = filteredCommands.filter((c) => c.category === cat);
                if (items.length === 0) return null;
                const heading =
                  cat === 'setup'
                    ? 'Start, Freigabe & Server'
                    : cat === 'models'
                    ? 'Modelle verwalten & testen'
                    : 'Diagnose & Fehlersuche';
                return (
                  <div key={cat} className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {heading}
                    </h3>
                    {items.map((item) => (
                      <div
                        key={item.title}
                        className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#18202C]">{item.title}</div>
                          <p className="text-xs text-slate-600">{item.description}</p>
                        </div>
                        <CopyCommandBox command={item.command} />
                        {item.note && (
                          <p className="text-[11px] text-amber-800">{item.note}</p>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}

              {filteredCommands.length === 0 && (
                <div className="rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  Keine Befehle für „{searchQuery}“ gefunden.
                </div>
              )}
            </div>
          )}

          {activeTab === 'errors' && (
            <div className="space-y-2.5">
              {filteredErrors.map((err) => {
                const open = expandedErrorId === err.id || Boolean(q);
                return (
                  <div
                    key={err.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedErrorId(open && !q ? '' : err.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                        <span className="truncate font-mono text-xs font-semibold text-[#18202C]">
                          {err.errorTitle}
                        </span>
                      </span>
                      {open ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                    </button>

                    {open && (
                      <div className="space-y-2.5 border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs leading-relaxed">
                        <p>
                          <strong className="text-slate-800">Was passiert:</strong>{' '}
                          <span className="text-slate-600">{err.symptom}</span>
                        </p>
                        <p>
                          <strong className="text-slate-800">Ursache:</strong>{' '}
                          <span className="text-slate-600">{err.cause}</span>
                        </p>
                        <div>
                          <strong className="text-slate-800">So behebst du es:</strong>
                          <ol className="mt-1 list-decimal space-y-1 pl-5 text-slate-700">
                            {err.steps.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ol>
                        </div>
                        {err.command && <CopyCommandBox label="Lösungs-Befehl" command={err.command} />}
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredErrors.length === 0 && (
                <div className="rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  Keine passenden Fehlermeldungen für „{searchQuery}“ gefunden.
                </div>
              )}
            </div>
          )}

          {activeTab === 'storage' && (
            <div className="space-y-4 text-xs leading-relaxed text-slate-700">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-1.5 text-sm font-bold text-[#18202C]">
                  1. Automatischer Browser-Speicher (IndexedDB)
                </h3>
                <p>
                  Alle Chats, Ordner, Bilder und Arbeitsblätter werden sofort lokal in deinem Browser
                  gespeichert (niemals auf einem fremden Server). Beim Start fordert die App zusätzlich
                  dauerhaften Speicherplatz (<em>Persistent Storage</em>) an, damit der Browser deine
                  Daten nicht automatisch bereinigt.
                </p>
              </div>

              <div className="rounded-xl border border-[#0F766E]/30 bg-[#ECFDF5] p-4">
                <h3 className="mb-1.5 text-sm font-bold text-[#064E3B]">
                  2. Dauerhafte echte Dateien auf deiner Festplatte (empfohlen)
                </h3>
                <p className="mb-2">
                  Unter <strong>Einstellungen & Datenschutz → Lokaler Speicher → Speicherordner wählen</strong>{' '}
                  kannst du einen beliebigen Ordner auf deinem PC festlegen (funktioniert in Chrome, Edge,
                  Brave und Opera). Dort legt die App automatisch an:
                </p>
                <ul className="list-disc space-y-1 pl-5 text-[#064E3B]">
                  <li>
                    <code>lernstudio-backup.json</code> — vollständiges Backup aller Chats, Ordner,
                    Einstellungen und Arbeitsblätter.
                  </li>
                  <li>
                    <code>arbeitsblaetter/</code> — jedes Arbeitsblatt als eigene lesbare JSON-Datei.
                  </li>
                  <li>
                    <code>chats/</code> — jeder Chatverlauf als eigene JSON-Datei.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-1.5 text-sm font-bold text-[#18202C]">
                  3. Tipp zum täglichen Starten ohne viel Tipparbeit
                </h3>
                <p className="mb-2">
                  Wenn du Ollama nicht jedes Mal manuell starten möchtest, reicht nach einmaligem Setzen
                  der dauerhaften Variable <code>OLLAMA_ORIGINS</code> oft ein einziger Befehl — oder
                  du startest Ollama wie gewohnt über das Startmenü (nach einem Windows-Neustart).
                </p>
                <CopyCommandBox
                  label="Schnell-Check beim Starten"
                  command="Invoke-RestMethod http://127.0.0.1:11434/api/tags; ollama list"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-white px-5 py-3 text-xs text-slate-500">
          <span>Alle Befehle werden 100 % lokal auf deinem Rechner ausgeführt.</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#1D4E89] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B]"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
};
