import type { WorksheetBlock, WorksheetDocument } from '../../types/worksheet';
import { generateId } from '../../utils/id';

export function createEmptyWorksheet(): WorksheetDocument {
  return {
    id: generateId('ws'),
    title: 'Neues Arbeitsblatt',
    subject: 'Fach',
    gradeLevel: 'Klasse',
    dateUpdated: new Date().toISOString(),
    headerStyle: {
      showName: true,
      showDate: true,
      showClass: true,
      showScore: true,
      maxScore: 20,
    },
    font: 'sans',
    fontSize: 11,
    blocks: [
      {
        id: generateId('blk'),
        type: 'info_box',
        variant: 'hinweis',
        title: 'Bearbeitungshinweis',
        content: 'Lies die Aufgabenstellung genau durch und bearbeite alle Aufgaben sauber und vollständig.',
        width: 'full',
      },
      {
        id: generateId('blk'),
        type: 'heading',
        level: 2,
        badge: '1',
        text: 'Erste Aufgabe',
        width: 'full',
      },
      {
        id: generateId('blk'),
        type: 'writing_lines',
        instruction: 'Notiere hier deine Antwort:',
        style: 'lines',
        lineCount: 4,
        sampleSolution: 'Hier steht die Musterlösung für das Lösungsblatt.',
        width: 'full',
      },
    ],
  };
}

export function createBlock(type: WorksheetBlock['type']): WorksheetBlock {
  const id = generateId('blk');

  switch (type) {
    case 'heading':
      return { id, type: 'heading', level: 2, badge: '', text: 'Neue Überschrift', width: 'full' };
    case 'info_box':
      return {
        id,
        type: 'info_box',
        variant: 'regel',
        title: 'Merksatz',
        content: 'Formuliere hier eine wichtige Regel oder Definition.',
        width: 'full',
      };
    case 'text':
      return {
        id,
        type: 'text',
        content: 'Hier steht ein Absatz oder eine Aufgabenstellung. **Fett** und *kursiv* werden unterstützt.',
        width: 'full',
      };
    case 'fill_in_the_blank':
      return {
        id,
        type: 'fill_in_the_blank',
        instruction: 'Setze die passenden Begriffe aus dem Wortspeicher in die Lücken ein.',
        text: 'Die Hauptstadt von Deutschland ist [[Berlin]]. Durch die Stadt fließt die [[Spree]].',
        showWordBank: true,
        width: 'full',
      };
    case 'multiple_choice':
      return {
        id,
        type: 'multiple_choice',
        question: 'Welche Aussage ist richtig?',
        multiSelect: false,
        options: [
          { id: generateId('opt'), text: 'Erste Antwortmöglichkeit', isCorrect: true },
          { id: generateId('opt'), text: 'Zweite Antwortmöglichkeit', isCorrect: false },
          { id: generateId('opt'), text: 'Dritte Antwortmöglichkeit', isCorrect: false },
        ],
        width: 'full',
      };
    case 'matching':
      return {
        id,
        type: 'matching',
        instruction: 'Ordne die Begriffe der passenden Erklärung zu.',
        pairs: [
          { id: generateId('pair'), left: 'Begriff A', right: 'Erklärung A' },
          { id: generateId('pair'), left: 'Begriff B', right: 'Erklärung B' },
          { id: generateId('pair'), left: 'Begriff C', right: 'Erklärung C' },
        ],
        width: 'full',
      };
    case 'writing_lines':
      return {
        id,
        type: 'writing_lines',
        instruction: 'Begründe deine Antwort in zwei bis drei Sätzen:',
        style: 'lines',
        lineCount: 4,
        sampleSolution: 'Beispielhafte Musterlösung...',
        width: 'full',
      };
    case 'table':
      return {
        id,
        type: 'table',
        hasHeaderRow: true,
        rows: [
          ['Begriff', 'Eigenschaft', 'Beispiel'],
          ['', '', ''],
          ['', '', ''],
        ],
        width: 'full',
      };
    case 'image':
      return {
        id,
        type: 'image',
        src: '',
        alt: 'Abbildung',
        caption: '',
        size: 75,
        alignment: 'center',
        border: true,
        width: 'full',
      };
    case 'divider':
      return {
        id,
        type: 'divider',
        pageBreak: false,
        label: '',
        width: 'full',
      };
  }
}

export function getBlockTypeLabel(type: WorksheetBlock['type']): string {
  const labels: Record<WorksheetBlock['type'], string> = {
    heading: 'Überschrift',
    info_box: 'Info-/Merkkasten',
    text: 'Textabsatz',
    fill_in_the_blank: 'Lückentext',
    multiple_choice: 'Multiple-Choice',
    matching: 'Zuordnung',
    writing_lines: 'Schreibfeld / Karos',
    table: 'Tabelle',
    image: 'Bild',
    divider: 'Trennlinie / Umbruch',
  };
  return labels[type];
}

export function duplicateBlock(block: WorksheetBlock): WorksheetBlock {
  const cloned = structuredClone(block);
  cloned.id = generateId('blk');
  if (cloned.type === 'multiple_choice') {
    cloned.options = cloned.options.map((opt) => ({ ...opt, id: generateId('opt') }));
  } else if (cloned.type === 'matching') {
    cloned.pairs = cloned.pairs.map((p) => ({ ...p, id: generateId('pair') }));
  }
  return cloned;
}
