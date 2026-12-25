# LernStudio Lokal

100 % lokal laufende, DSGVO-konforme Web-App für den Bildungsbereich (React + TypeScript + Vite + Ollama).
Sie verbindet einen vollwertigen lokalen KI-Chat mit einem interaktiven **Arbeitsblatt-Studio (Split-Screen)** samt Live-A4-Vorschau, Drag & Drop, Inline-Bearbeitung sowie **PDF-** und editierbarem **Word (.docx)-Export**.

## Installation & Start

Voraussetzungen: **Node.js 20+** und ein lokal installiertes **Ollama**.

```bash
npm install
npm run dev
```

Die App startet lokal unter `http://localhost:3000`.
Für einen Produktions-Build:

```bash
npm run build
npm run preview
```

## Lokale Ollama-Einrichtung

1. **Ollama installieren & starten:**
   Lade Ollama auf deinem Rechner herunter und starte den Dienst (standardmäßig unter `http://127.0.0.1:11434`).
   ```bash
   ollama serve
   ```
2. **Empfohlene Modelle für zuverlässiges `<WORKSHEET_JSON>`:**
   - **Gute Balance (ab 8–16 GB RAM):** `ollama pull qwen2.5:7b` oder `ollama pull gemma3:12b`
   - **Sehr zuverlässige Strukturierung:** `ollama pull qwen2.5:14b` oder `ollama pull llama3.1:8b`
   - **Für Bildanalyse (Vision):** `ollama pull qwen2.5vl:7b` oder `ollama pull gemma3:12b`
3. **CORS / Vite-Proxy:**
   Im Entwicklungsmodus (`npm run dev`) leitet der integrierte Vite-Proxy alle Anfragen von `/api/ollama` an `http://127.0.0.1:11434` weiter – es sind keine zusätzlichen CORS-Änderungen nötig.
   Falls du die App ohne Vite-Proxy direkt gegen `http://127.0.0.1:11434` betreibst (in den Einstellungen umschaltbar), starte Ollama ggf. mit `OLLAMA_ORIGINS`:
   ```bash
   # macOS / Linux
   OLLAMA_ORIGINS="http://localhost:3000,http://127.0.0.1:3000" ollama serve

   # Windows (PowerShell)
   $env:OLLAMA_ORIGINS="http://localhost:3000,http://127.0.0.1:3000"
   ollama serve
   ```

## DSGVO-, Privacy- & Offline-Architektur

Diese Anwendung ist strikt auf **Zero External Requests** ausgelegt:

- **Content Security Policy (CSP):** In `index.html` blockiert ein strikter CSP-Header jede ausgehende Verbindung außer zu `'self'` sowie lokalem Ollama (`http://localhost:*` / `http://127.0.0.1:*`).
- **Keine CDNs & keine Google Fonts:** Alle Schriften (`@fontsource/plus-jakarta-sans`, `@fontsource/source-serif-4`, `@fontsource/ibm-plex-mono`), Icons (`lucide-react`), Mathematik-Schriften (`katex`) sowie der `pdfjs-dist`-Worker werden lokal über Vite gebündelt.
- **100 % lokale Dateiverarbeitung:** Hochgeladene PDF-, DOCX-, TXT-, MD-, CSV-Dateien und Bilder werden ausschließlich im Browser ausgewertet (`pdfjs-dist`, `mammoth`, File API).
- **100 % lokale Speicherung:** Chats, Arbeitsblätter, Einstellungen und eingebettete Bilder werden ausschließlich in **IndexedDB** (`idb-keyval`) gespeichert.
- **Reiner Client-Side-Export:** Druckfertige A4-PDFs entstehen über die dedizierte `@media print`-Ansicht; editierbare `.docx`-Dateien werden vollständig lokal mit `docx` und `file-saver` erzeugt.
- **Kein Tracking & keine Telemetrie.**
