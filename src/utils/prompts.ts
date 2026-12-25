import type { WorksheetDocument } from '../types/worksheet';

const WORKSHEET_SCHEMA_INSTRUCTIONS = `
JSON-Schema für ein Arbeitsblatt (MUSS exakt in <WORKSHEET_JSON>...</WORKSHEET_JSON> eingebettet sein):
{
  "title": "Aussagekräftiger Titel des Arbeitsblatts",
  "subject": "Fach (z. B. Biologie, Mathematik, Deutsch)",
  "gradeLevel": "Klassenstufe (z. B. Klasse 7)",
  "headerStyle": {
    "showName": true,
    "showDate": true,
    "showClass": true,
    "showScore": true,
    "maxScore": 20
  },
  "blocks": [
    // Verfügbare Block-Typen (verwende Abwechslung und pädagogisch sinnvolle Reihenfolge):
    { "type": "info_box", "variant": "hinweis" | "regel" | "wortschatz" | "warnung", "title": "Merke", "content": "Kompakte Erklärung..." },
    { "type": "heading", "level": 2, "badge": "1", "text": "Aufgabentitel" },
    { "type": "text", "content": "Fließtext oder Aufgabenstellung (unterstützt **fett** und *kursiv*)." },
    { "type": "fill_in_the_blank", "instruction": "Ergänze die fehlenden Begriffe.", "text": "Die [[Fotosynthese]] findet in den [[Chloroplasten]] statt.", "showWordBank": true },
    { "type": "multiple_choice", "question": "Welche Aussage trifft zu?", "multiSelect": false, "options": [{ "text": "Antwort A", "isCorrect": false }, { "text": "Antwort B", "isCorrect": true }] },
    { "type": "matching", "instruction": "Ordne die Begriffe richtig zu.", "pairs": [{ "left": "Begriff 1", "right": "Erklärung 1" }, { "left": "Begriff 2", "right": "Erklärung 2" }] },
    { "type": "writing_lines", "instruction": "Erkläre den Vorgang in eigenen Worten.", "style": "lines" | "grid" | "blank", "lineCount": 4, "sampleSolution": "Musterlösung für die Lehrkraft..." },
    { "type": "table", "hasHeaderRow": true, "rows": [["Spalte 1", "Spalte 2"], ["Wert A", ""]] },
    { "type": "divider", "pageBreak": false }
  ]
}

Wichtige Regeln für <WORKSHEET_JSON>:
1. Schreibe vor dem Tag eine kurze, freundliche deutsche Antwort (1–2 Sätze).
2. Gib innerhalb von <WORKSHEET_JSON> und </WORKSHEET_JSON> ausschließlich valides JSON aus (keine Kommentare, keine Trailing Commas, keine Markdown-Codefences).
3. Verwende bei Lückentexten zwingend doppelte eckige Klammern wie [[Lösungswort]].
4. Gib bei writing_lines nach Möglichkeit eine hilfreiche "sampleSolution" an.
5. Setze optionale "width": "half" nur bei kurzen, nebeneinander passenden Blöcken; Standard ist "full".
`;

export interface BuildSystemPromptOptions {
  worksheetModeEnabled: boolean;
  customSystemPrompt?: string;
  activeWorksheet?: WorksheetDocument | null;
  reviseBlockId?: string | null;
}

export function buildSystemPrompt({
  worksheetModeEnabled,
  customSystemPrompt,
  activeWorksheet,
  reviseBlockId,
}: BuildSystemPromptOptions): string {
  const customPart = customSystemPrompt?.trim()
    ? `\n\nZusätzliche Anweisungen des Nutzers:\n${customSystemPrompt.trim()}`
    : '';

  const currentWorksheetContext = activeWorksheet
    ? `\n\nAKTUELLES ARBEITSBLATT (immer diese exakt aktuelle Version als Grundlage verwenden, niemals eigene Änderungen löschen):\n${JSON.stringify(
        sanitizeWorksheetForContext(activeWorksheet),
        null,
        2
      )}${
        reviseBlockId
          ? `\n\nSTRIKTER EINZEL-BAUSTEIN-MODUS (ID: "${reviseBlockId}"):
- Ändere AUSSCHLIESSLICH den Baustein mit der ID "${reviseBlockId}".
- Lasse ALLE anderen Bausteine (Titel, Kopfzeile, Reihenfolge, Texte, IDs) zu 100 % unverändert!
- Behalte die exakte ID "${reviseBlockId}" beim überarbeiteten Baustein bei.
- Gib das vollständige Arbeitsblatt in <WORKSHEET_JSON>...</WORKSHEET_JSON> zurück (alle unveränderten Blöcke wörtlich übernehmen).`
          : '\n\nWenn der Nutzer Änderungen, Ergänzungen oder Schwierigkeitsanpassungen am aktuellen Arbeitsblatt wünscht, übernimm alle bestehenden Bausteine exakt und gib das vollständige aktualisierte Arbeitsblatt in <WORKSHEET_JSON>...</WORKSHEET_JSON> zurück.'
      }`
    : '';

  if (worksheetModeEnabled) {
    return `Du bist ein hilfreicher, pädagogisch erfahrener KI-Assistent für Lehrkräfte in Deutschland. Der Nutzer hat den Modus "Arbeitsblatt erzeugen" aktiviert.
Erstelle ein strukturiertes, sofort druckfertiges, fachlich korrektes und schülergerechtes Arbeitsblatt auf Deutsch (sofern keine andere Sprache gewünscht ist).
Halte die Aufgaben abwechslungsreich, klar formuliert und altersangemessen.
${WORKSHEET_SCHEMA_INSTRUCTIONS}${currentWorksheetContext}${customPart}`;
  }

  return `Du bist ein hilfreicher, fachkundiger KI-Assistent für den Bildungsbereich. Antworte klar, präzise und in gut lesbarem Markdown auf Deutsch (sofern der Nutzer nicht in einer anderen Sprache schreibt).

AUTOMATISCHE ARBEITSBLATT-ERKENNUNG:
Wenn der Nutzer dich eindeutig bittet, ein Arbeitsblatt, Aufgabenblatt, Übungsblatt, Klassenarbeit, Quiz, Test oder strukturiertes Unterrichtsmaterial zu erstellen (oder ein bestehendes Arbeitsblatt zu überarbeiten), schalte automatisch in die strukturierte Arbeitsblatt-Erzeugung um und bette das Arbeitsblatt in <WORKSHEET_JSON>...</WORKSHEET_JSON> ein.
Wenn der Nutzer nur eine normale Frage stellt, chattet, Brainstorming macht oder einen Text erklären/zusammenfassen lässt, antworte einfach ganz normal OHNE <WORKSHEET_JSON>-Tags.
${WORKSHEET_SCHEMA_INSTRUCTIONS}${currentWorksheetContext}${customPart}`;
}

/** Strips large base64 image data before sending the worksheet JSON back to the LLM */
function sanitizeWorksheetForContext(ws: WorksheetDocument): WorksheetDocument {
  return {
    ...ws,
    blocks: ws.blocks.map((b) =>
      b.type === 'image'
        ? { ...b, src: '[BILD_LOKAL_GESPEICHERT]' }
        : b
    ),
  };
}
