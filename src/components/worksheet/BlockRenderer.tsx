import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  CheckSquare,
  Plus,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  FillInTheBlankBlock,
  HeadingBlock,
  ImageAlignment,
  ImageBlock,
  ImageSize,
  InfoBoxBlock,
  InfoBoxVariant,
  MatchingBlock,
  MultipleChoiceBlock,
  TableBlock,
  WorksheetBlock,
  WorksheetViewMode,
  WritingLinesBlock,
  WritingStyle,
} from '../../types/worksheet';
import { generateId, seededShuffle } from '../../utils/id';
import { extractBlanks } from '../../utils/worksheetParser';
import { readImageAsAttachment } from '../../services/fileParser';
import { FormattedInline, FormattedMultiline } from './InlineText';

interface BlockRendererProps {
  block: WorksheetBlock;
  mode: WorksheetViewMode;
  editable: boolean;
  onChange: (updated: WorksheetBlock) => void;
}

const INFO_BOX_STYLES: Record<
  InfoBoxVariant,
  { container: string; title: string; label: string }
> = {
  hinweis: {
    container: 'border-[#1D4E89]/35 bg-[#EFF6FF]',
    title: 'text-[#1D4E89]',
    label: 'Hinweis',
  },
  regel: {
    container: 'border-[#0F766E]/35 bg-[#ECFDF5]',
    title: 'text-[#0F766E]',
    label: 'Merksatz',
  },
  wortschatz: {
    container: 'border-[#5B21B6]/30 bg-[#F5F3FF]',
    title: 'text-[#5B21B6]',
    label: 'Wortschatz',
  },
  warnung: {
    container: 'border-[#B45309]/35 bg-[#FFFBEB]',
    title: 'text-[#B45309]',
    label: 'Wichtig',
  },
};

export const BlockRenderer: React.FC<BlockRendererProps> = ({
  block,
  mode,
  editable,
  onChange,
}) => {
  switch (block.type) {
    case 'heading':
      return <HeadingEditor block={block} editable={editable} onChange={onChange} />;
    case 'info_box':
      return <InfoBoxEditor block={block} editable={editable} onChange={onChange} />;
    case 'text':
      return <TextEditor block={block} editable={editable} onChange={onChange} />;
    case 'fill_in_the_blank':
      return <FillInTheBlankEditor block={block} mode={mode} editable={editable} onChange={onChange} />;
    case 'multiple_choice':
      return <MultipleChoiceEditor block={block} mode={mode} editable={editable} onChange={onChange} />;
    case 'matching':
      return <MatchingEditor block={block} mode={mode} editable={editable} onChange={onChange} />;
    case 'writing_lines':
      return <WritingLinesEditor block={block} mode={mode} editable={editable} onChange={onChange} />;
    case 'table':
      return <TableEditor block={block} editable={editable} onChange={onChange} />;
    case 'image':
      return <ImageEditor block={block} editable={editable} onChange={onChange} />;
    case 'divider':
      return (
        <div className={block.pageBreak ? 'worksheet-page-break py-2' : 'py-2'}>
          {block.pageBreak ? (
            <div className="no-print flex items-center gap-2 text-[11px] font-medium text-[#1D4E89]">
              <span className="h-px flex-1 border-t-2 border-dashed border-[#1D4E89]/40" />
              <span>Manueller Seitenumbruch (A4)</span>
              <button
                type="button"
                onClick={() => onChange({ ...block, pageBreak: false })}
                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] text-slate-600 hover:text-slate-900"
              >
                Zur Trennlinie
              </button>
              <span className="h-px flex-1 border-t-2 border-dashed border-[#1D4E89]/40" />
            </div>
          ) : (
            <div className="group/div flex items-center gap-2">
              <hr className="flex-1 border-t border-slate-300" />
              {editable && (
                <button
                  type="button"
                  onClick={() => onChange({ ...block, pageBreak: true })}
                  className="no-print rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-500 opacity-0 transition-opacity hover:border-[#1D4E89] hover:text-[#1D4E89] group-hover/div:opacity-100"
                >
                  Als Seitenumbruch
                </button>
              )}
            </div>
          )}
        </div>
      );
  }
};

const HeadingEditor: React.FC<{
  block: HeadingBlock;
  editable: boolean;
  onChange: (b: HeadingBlock) => void;
}> = ({ block, editable, onChange }) => {
  const [editing, setEditing] = useState(false);

  const sizeClass =
    block.level === 1
      ? 'text-[1.4em] font-bold'
      : block.level === 3
      ? 'text-[1.05em] font-semibold'
      : 'text-[1.2em] font-bold';

  if (editing && editable) {
    return (
      <div className="no-print space-y-2 rounded-lg border border-[#1D4E89]/40 bg-slate-50 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={block.level}
            onChange={(e) =>
              onChange({ ...block, level: Number(e.target.value) as 1 | 2 | 3 })
            }
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            <option value={1}>H1 Groß</option>
            <option value={2}>H2 Mittel</option>
            <option value={3}>H3 Klein</option>
          </select>
          <input
            type="text"
            value={block.badge ?? ''}
            onChange={(e) => onChange({ ...block, badge: e.target.value })}
            placeholder="Nr. (z. B. 1)"
            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="ml-auto rounded bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white"
          >
            Fertig
          </button>
        </div>
        <input
          type="text"
          autoFocus
          value={block.text}
          onChange={(e) => onChange({ ...block, text: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && setEditing(false)}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold focus:border-[#1D4E89] focus:outline-none"
        />
      </div>
    );
  }

  return (
    <div
      onClick={() => editable && setEditing(true)}
      className={`flex items-baseline gap-2.5 pt-1 ${editable ? 'cursor-text rounded hover:bg-slate-50' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      {block.badge && (
        <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded bg-[#1D4E89] px-1.5 text-[0.78em] font-bold text-white tabular-nums">
          {block.badge}
        </span>
      )}
      <span className={`${sizeClass} leading-snug text-[#18202C]`}>{block.text}</span>
    </div>
  );
};

const InfoBoxEditor: React.FC<{
  block: InfoBoxBlock;
  editable: boolean;
  onChange: (b: InfoBoxBlock) => void;
}> = ({ block, editable, onChange }) => {
  const [editing, setEditing] = useState(false);
  const style = INFO_BOX_STYLES[block.variant] ?? INFO_BOX_STYLES.hinweis;

  if (editing && editable) {
    return (
      <div className={`no-print space-y-2 rounded-lg border p-3 ${style.container}`}>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={block.variant}
            onChange={(e) => onChange({ ...block, variant: e.target.value as InfoBoxVariant })}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            <option value="hinweis">Hinweis</option>
            <option value="regel">Merksatz / Regel</option>
            <option value="wortschatz">Wortschatz</option>
            <option value="warnung">Wichtig / Warnung</option>
          </select>
          <input
            type="text"
            value={block.title}
            onChange={(e) => onChange({ ...block, title: e.target.value })}
            placeholder="Titel"
            className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
          />
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white"
          >
            Fertig
          </button>
        </div>
        <textarea
          rows={3}
          autoFocus
          value={block.content}
          onChange={(e) => onChange({ ...block, content: e.target.value })}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm leading-relaxed focus:border-[#1D4E89] focus:outline-none"
        />
      </div>
    );
  }

  return (
    <div
      onClick={() => editable && setEditing(true)}
      className={`rounded-lg border px-4 py-3 ${style.container} ${editable ? 'cursor-text' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      <div className={`mb-1 text-[0.88em] font-bold tracking-tight ${style.title}`}>
        {block.title || style.label}
      </div>
      <FormattedMultiline text={block.content} className="text-[0.94em] leading-relaxed text-[#18202C]" />
    </div>
  );
};

const TextEditor: React.FC<{
  block: WorksheetBlock & { type: 'text' };
  editable: boolean;
  onChange: (b: WorksheetBlock & { type: 'text' }) => void;
}> = ({ block, editable, onChange }) => {
  const [editing, setEditing] = useState(false);

  if (editing && editable) {
    return (
      <div className="no-print space-y-1.5 rounded-lg border border-[#1D4E89]/40 bg-slate-50 p-2.5">
        <textarea
          rows={4}
          autoFocus
          value={block.content}
          onChange={(e) => onChange({ ...block, content: e.target.value })}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm leading-relaxed focus:border-[#1D4E89] focus:outline-none"
        />
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>Unterstützt **fett** und *kursiv*</span>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white"
          >
            Fertig
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => editable && setEditing(true)}
      className={`text-[1em] leading-relaxed text-[#18202C] ${editable ? 'cursor-text rounded p-1 -m-1 hover:bg-slate-50' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      <FormattedMultiline text={block.content} />
    </div>
  );
};

const FillInTheBlankEditor: React.FC<{
  block: FillInTheBlankBlock;
  mode: WorksheetViewMode;
  editable: boolean;
  onChange: (b: FillInTheBlankBlock) => void;
}> = ({ block, mode, editable, onChange }) => {
  const [editing, setEditing] = useState(false);
  const blanks = extractBlanks(block.text);
  const wordBank = seededShuffle(blanks, block.id);

  if (editing && editable) {
    return (
      <div className="no-print space-y-2 rounded-lg border border-[#1D4E89]/40 bg-slate-50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            Lückentext bearbeiten (Lücken in [[Wort]])
          </span>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={block.showWordBank}
                onChange={(e) => onChange({ ...block, showWordBank: e.target.checked })}
              />
              <span>Wortspeicher anzeigen</span>
            </label>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white"
            >
              Fertig
            </button>
          </div>
        </div>
        <input
          type="text"
          value={block.instruction ?? ''}
          onChange={(e) => onChange({ ...block, instruction: e.target.value })}
          placeholder="Optionale Aufgabenstellung"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        />
        <textarea
          rows={4}
          autoFocus
          value={block.text}
          onChange={(e) => onChange({ ...block, text: e.target.value })}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs leading-relaxed focus:border-[#1D4E89] focus:outline-none"
        />
      </div>
    );
  }

  const renderLine = (line: string, lineIdx: number) => {
    const parts = line.split(/(\[\[[^\]]+\]\])/g);
    return (
      <p key={lineIdx} className={lineIdx > 0 ? 'mt-2 leading-[2]' : 'leading-[2]'}>
        {parts.map((part, idx) => {
          const match = part.match(/^\[\[([^\]]+)\]\]$/);
          if (match) {
            const word = match[1].trim();
            if (mode === 'solution') {
              return (
                <span
                  key={idx}
                  className="mx-0.5 inline-block border-b-2 border-[#B91C1C] px-1 font-semibold text-[#B91C1C]"
                >
                  {word}
                </span>
              );
            }
            const minWidthCh = Math.max(8, Math.min(20, word.length + 3));
            return (
              <span
                key={idx}
                className="mx-1 inline-block border-b border-slate-700 align-baseline"
                style={{ minWidth: `${minWidthCh}ch` }}
                aria-label="Lücke"
              >
                &nbsp;
              </span>
            );
          }
          return <FormattedInline key={idx} text={part} />;
        })}
      </p>
    );
  };

  return (
    <div
      onClick={() => editable && setEditing(true)}
      className={`space-y-2.5 ${editable ? 'cursor-text rounded p-1 -m-1 hover:bg-slate-50' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten der [[Lücken]]' : undefined}
    >
      {block.instruction && (
        <p className="text-[0.96em] font-medium text-[#18202C]">{block.instruction}</p>
      )}
      {block.showWordBank && blanks.length > 0 && mode === 'student' && (
        <div className="rounded-md border border-slate-300 bg-[#F1F5F9] px-3 py-2 text-[0.88em] text-[#18202C]">
          <span className="mr-2 font-semibold text-slate-700">Wortspeicher:</span>
          <span>{wordBank.join('  ·  ')}</span>
        </div>
      )}
      <div className="text-[0.98em] text-[#18202C]">
        {block.text.split('\n').map(renderLine)}
      </div>
    </div>
  );
};

const MultipleChoiceEditor: React.FC<{
  block: MultipleChoiceBlock;
  mode: WorksheetViewMode;
  editable: boolean;
  onChange: (b: MultipleChoiceBlock) => void;
}> = ({ block, mode, editable, onChange }) => {
  const [editing, setEditing] = useState(false);

  if (editing && editable) {
    return (
      <div className="no-print space-y-2 rounded-lg border border-[#1D4E89]/40 bg-slate-50 p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">Multiple-Choice bearbeiten</span>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white"
          >
            Fertig
          </button>
        </div>
        <input
          type="text"
          value={block.question}
          onChange={(e) => onChange({ ...block, question: e.target.value })}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium"
        />
        <div className="space-y-1.5">
          {block.options.map((opt) => (
            <div key={opt.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...block,
                    options: block.options.map((o) =>
                      o.id === opt.id ? { ...o, isCorrect: !o.isCorrect } : o
                    ),
                  })
                }
                title="Als richtig/falsch markieren"
                className={opt.isCorrect ? 'text-[#0F766E]' : 'text-slate-400'}
              >
                {opt.isCorrect ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
              </button>
              <input
                type="text"
                value={opt.text}
                onChange={(e) =>
                  onChange({
                    ...block,
                    options: block.options.map((o) =>
                      o.id === opt.id ? { ...o, text: e.target.value } : o
                    ),
                  })
                }
                className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...block,
                    options: block.options.filter((o) => o.id !== opt.id),
                  })
                }
                className="rounded p-1 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...block,
                options: [
                  ...block.options,
                  { id: generateId('opt'), text: 'Neue Option', isCorrect: false },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded border border-dashed border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-600 hover:border-[#1D4E89] hover:text-[#1D4E89]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Antwort hinzufügen</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => editable && setEditing(true)}
      className={`space-y-2 ${editable ? 'cursor-pointer rounded p-1 -m-1 hover:bg-slate-50' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      <p className="text-[0.98em] font-semibold text-[#18202C]">{block.question}</p>
      <ul className="space-y-1.5 pl-1">
        {block.options.map((opt) => {
          const checked = mode === 'solution' && opt.isCorrect;
          return (
            <li key={opt.id} className="flex items-start gap-2.5 text-[0.95em]">
              <span
                className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border text-[11px] font-bold leading-none ${
                  checked
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-slate-700 bg-white text-transparent'
                }`}
              >
                {checked ? '✓' : ''}
              </span>
              <span className={checked ? 'font-semibold text-[#0F766E]' : 'text-[#18202C]'}>
                {opt.text}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const MatchingEditor: React.FC<{
  block: MatchingBlock;
  mode: WorksheetViewMode;
  editable: boolean;
  onChange: (b: MatchingBlock) => void;
}> = ({ block, mode, editable, onChange }) => {
  const [editing, setEditing] = useState(false);

  const rightEntries = block.pairs.map((p, idx) => ({
    letter: String.fromCharCode(65 + idx),
    text: p.right,
    originalIdx: idx,
  }));
  const displayedRight =
    mode === 'solution' ? rightEntries : seededShuffle(rightEntries, block.id);

  if (editing && editable) {
    return (
      <div className="no-print space-y-2 rounded-lg border border-[#1D4E89]/40 bg-slate-50 p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">
            Zuordnung bearbeiten (Zeile = korrektes Paar)
          </span>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white"
          >
            Fertig
          </button>
        </div>
        <input
          type="text"
          value={block.instruction ?? ''}
          onChange={(e) => onChange({ ...block, instruction: e.target.value })}
          placeholder="Aufgabenstellung"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        />
        <div className="space-y-1.5">
          {block.pairs.map((pair) => (
            <div key={pair.id} className="flex items-center gap-2">
              <input
                type="text"
                value={pair.left}
                onChange={(e) =>
                  onChange({
                    ...block,
                    pairs: block.pairs.map((p) =>
                      p.id === pair.id ? { ...p, left: e.target.value } : p
                    ),
                  })
                }
                placeholder="Begriff"
                className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              />
              <span className="text-xs text-slate-400">↔</span>
              <input
                type="text"
                value={pair.right}
                onChange={(e) =>
                  onChange({
                    ...block,
                    pairs: block.pairs.map((p) =>
                      p.id === pair.id ? { ...p, right: e.target.value } : p
                    ),
                  })
                }
                placeholder="Passende Erklärung"
                className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({ ...block, pairs: block.pairs.filter((p) => p.id !== pair.id) })
                }
                className="rounded p-1 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange({
                ...block,
                pairs: [
                  ...block.pairs,
                  { id: generateId('pair'), left: 'Neuer Begriff', right: 'Passende Erklärung' },
                ],
              })
            }
            className="inline-flex items-center gap-1 rounded border border-dashed border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-600 hover:border-[#1D4E89] hover:text-[#1D4E89]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Paar hinzufügen</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => editable && setEditing(true)}
      className={`space-y-2 ${editable ? 'cursor-pointer rounded p-1 -m-1 hover:bg-slate-50' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      {block.instruction && (
        <p className="text-[0.96em] font-medium text-[#18202C]">{block.instruction}</p>
      )}
      <table className="w-full border-collapse text-[0.92em]">
        <thead>
          <tr className="bg-[#F1F5F9]">
            <th className="w-[42%] border border-slate-300 px-2.5 py-1.5 text-left font-semibold text-slate-800">
              Begriff
            </th>
            <th className="w-[16%] border border-slate-300 px-2 py-1.5 text-center font-semibold text-slate-700">
              {mode === 'solution' ? 'Lösung' : 'Zuordnung'}
            </th>
            <th className="w-[42%] border border-slate-300 px-2.5 py-1.5 text-left font-semibold text-slate-800">
              Erklärung
            </th>
          </tr>
        </thead>
        <tbody>
          {block.pairs.map((pair, idx) => {
            const right = displayedRight[idx];
            const solLetter = String.fromCharCode(65 + idx);
            return (
              <tr key={pair.id}>
                <td className="border border-slate-300 px-2.5 py-2 text-[#18202C]">
                  <span className="mr-1.5 font-semibold tabular-nums">{idx + 1}.</span>
                  {pair.left}
                </td>
                <td
                  className={`border border-slate-300 px-2 py-2 text-center tabular-nums ${
                    mode === 'solution' ? 'font-semibold text-[#0F766E]' : 'text-slate-500'
                  }`}
                >
                  {mode === 'solution' ? `${idx + 1} → ${solLetter}` : `${idx + 1} → ___`}
                </td>
                <td className="border border-slate-300 px-2.5 py-2 text-[#18202C]">
                  <span className="mr-1.5 font-semibold">{right.letter})</span>
                  {right.text}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const WritingLinesEditor: React.FC<{
  block: WritingLinesBlock;
  mode: WorksheetViewMode;
  editable: boolean;
  onChange: (b: WritingLinesBlock) => void;
}> = ({ block, mode, editable, onChange }) => {
  const [editing, setEditing] = useState(false);

  if (editing && editable) {
    return (
      <div className="no-print space-y-2 rounded-lg border border-[#1D4E89]/40 bg-slate-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={block.style}
            onChange={(e) => onChange({ ...block, style: e.target.value as WritingStyle })}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          >
            <option value="lines">Schreiblinien</option>
            <option value="grid">Karo-Gitter (Mathe)</option>
            <option value="blank">Leeres Zeichenfeld</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-slate-700">
            <span>Zeilen/Höhe:</span>
            <input
              type="number"
              min={1}
              max={20}
              value={block.lineCount}
              onChange={(e) =>
                onChange({ ...block, lineCount: Math.max(1, Math.min(20, Number(e.target.value) || 4)) })
              }
              className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
            />
          </label>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="ml-auto rounded bg-[#1D4E89] px-2.5 py-1 text-xs font-medium text-white"
          >
            Fertig
          </button>
        </div>
        <input
          type="text"
          value={block.instruction}
          onChange={(e) => onChange({ ...block, instruction: e.target.value })}
          placeholder="Aufgabenstellung"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
        />
        <textarea
          rows={2}
          value={block.sampleSolution ?? ''}
          onChange={(e) => onChange({ ...block, sampleSolution: e.target.value })}
          placeholder="Optionale Musterlösung (nur im Lösungsblatt sichtbar)"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        />
      </div>
    );
  }

  return (
    <div
      onClick={() => editable && setEditing(true)}
      className={`space-y-2 ${editable ? 'cursor-text rounded p-1 -m-1 hover:bg-slate-50' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      <p className="text-[0.96em] font-medium text-[#18202C]">
        <FormattedInline text={block.instruction} />
      </p>
      {mode === 'solution' && block.sampleSolution ? (
        <div className="rounded-lg border border-[#0F766E]/40 bg-[#ECFDF5] px-3.5 py-2.5 text-[0.92em] text-[#064E3B]">
          <div className="mb-1 text-[0.85em] font-bold text-[#0F766E]">Musterlösung</div>
          <FormattedMultiline text={block.sampleSolution} />
        </div>
      ) : block.style === 'blank' ? (
        <div
          className="w-full rounded-md border border-slate-400 bg-white"
          style={{ height: `${Math.max(2, block.lineCount) * 8}mm` }}
        />
      ) : block.style === 'grid' ? (
        <div
          className="bg-math-grid w-full rounded-md border border-slate-400 bg-white"
          style={{ height: `${Math.max(3, block.lineCount) * 5.5}mm` }}
        />
      ) : (
        <div className="space-y-0 pt-1">
          {Array.from({ length: Math.max(1, block.lineCount) }).map((_, idx) => (
            <div key={idx} className="h-7 border-b border-slate-400" />
          ))}
        </div>
      )}
    </div>
  );
};

const TableEditor: React.FC<{
  block: TableBlock;
  editable: boolean;
  onChange: (b: TableBlock) => void;
}> = ({ block, editable, onChange }) => {
  const [editing, setEditing] = useState(false);

  const updateCell = (rIdx: number, cIdx: number, value: string) => {
    const nextRows = block.rows.map((row, r) =>
      r === rIdx ? row.map((cell, c) => (c === cIdx ? value : cell)) : row
    );
    onChange({ ...block, rows: nextRows });
  };

  const addRow = () => {
    const cols = block.rows[0]?.length ?? 2;
    onChange({ ...block, rows: [...block.rows, Array(cols).fill('')] });
  };

  const removeLastRow = () => {
    if (block.rows.length <= 1) return;
    onChange({ ...block, rows: block.rows.slice(0, -1) });
  };

  const addColumn = () => {
    onChange({ ...block, rows: block.rows.map((row, idx) => [...row, idx === 0 ? 'Spalte' : '']) });
  };

  const removeLastColumn = () => {
    if ((block.rows[0]?.length ?? 0) <= 1) return;
    onChange({ ...block, rows: block.rows.map((row) => row.slice(0, -1)) });
  };

  const cellPadY = block.cellPaddingY ?? 6;

  return (
    <div
      className="space-y-2"
      onFocus={() => setEditing(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setEditing(false);
        }
      }}
    >
      <table className="w-full border-collapse text-[0.92em]">
        <tbody>
          {block.rows.map((row, rIdx) => {
            const isHeader = block.hasHeaderRow && rIdx === 0;
            return (
              <tr key={rIdx} className={isHeader ? 'bg-[#F1F5F9]' : 'bg-white'}>
                {row.map((cell, cIdx) => {
                  const CellTag = isHeader ? 'th' : 'td';
                  const rowPadY = isHeader ? Math.min(cellPadY, 10) : cellPadY;
                  return (
                    <CellTag
                      key={cIdx}
                      className={`border border-slate-400 p-0 text-left align-top ${isHeader ? 'font-semibold' : ''}`}
                    >
                      {editable ? (
                        <input
                          type="text"
                          value={cell}
                          onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                          style={{ paddingTop: `${rowPadY}px`, paddingBottom: `${rowPadY}px` }}
                          className={`w-full bg-transparent px-2.5 text-[1em] focus:bg-[#EFF6FF] focus:outline-none ${
                            isHeader ? 'font-semibold text-[#18202C]' : 'text-[#18202C]'
                          }`}
                        />
                      ) : (
                        <div
                          style={{ paddingTop: `${rowPadY}px`, paddingBottom: `${rowPadY}px` }}
                          className="min-h-[28px] px-2.5"
                        >
                          {cell}
                        </div>
                      )}
                    </CellTag>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>

      {editable && editing && (
        <div className="no-print flex flex-wrap items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]">
          <button
            type="button"
            onClick={addRow}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:border-[#1D4E89]"
          >
            + Zeile
          </button>
          <button
            type="button"
            onClick={removeLastRow}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:border-red-400"
          >
            − Zeile
          </button>
          <button
            type="button"
            onClick={addColumn}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:border-[#1D4E89]"
          >
            + Spalte
          </button>
          <button
            type="button"
            onClick={removeLastColumn}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:border-red-400"
          >
            − Spalte
          </button>
          <label className="ml-auto flex items-center gap-1 text-slate-600">
            <input
              type="checkbox"
              checked={block.hasHeaderRow}
              onChange={(e) => onChange({ ...block, hasHeaderRow: e.target.checked })}
            />
            <span>Kopfzeile</span>
          </label>
        </div>
      )}
    </div>
  );
};

const ImageEditor: React.FC<{
  block: ImageBlock;
  editable: boolean;
  onChange: (b: ImageBlock) => void;
}> = ({ block, editable, onChange }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showControls, setShowControls] = useState(false);

  const handleUpload = async (file: File) => {
    try {
      const att = await readImageAsAttachment(file);
      onChange({ ...block, src: att.dataUrl, alt: file.name.replace(/\.[^.]+$/, '') });
    } catch {
      // ignore invalid file
    }
  };

  const alignClass =
    block.alignment === 'left'
      ? 'items-start'
      : block.alignment === 'right'
      ? 'items-end'
      : 'items-center';

  if (!block.src) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUpload(f);
            e.target.value = '';
          }}
        />
        <Upload className="mb-2 h-6 w-6 text-slate-400" />
        <p className="text-xs text-slate-600">
          Lokales Bild auswählen oder direkt auf das Arbeitsblatt ziehen
        </p>
        {editable && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="no-print mt-3 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163D6B]"
          >
            Bild hochladen
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col ${alignClass}`}
      onMouseEnter={() => setShowControls(true)}
      onMouseLeave={() => setShowControls(false)}
    >
      <figure style={{ width: `${block.size}%` }} className="max-w-full">
        <img
          src={block.src}
          alt={block.alt}
          className={`h-auto w-full rounded object-contain ${
            block.border ? 'border border-slate-300 p-1 bg-white' : ''
          }`}
        />
        {editable ? (
          <input
            type="text"
            value={block.caption ?? ''}
            onChange={(e) => onChange({ ...block, caption: e.target.value })}
            placeholder="Bildunterschrift (optional)"
            className="mt-1 w-full bg-transparent text-center text-[0.82em] italic text-slate-600 placeholder:text-slate-300 focus:bg-slate-50 focus:outline-none"
          />
        ) : (
          block.caption && (
            <figcaption className="mt-1 text-center text-[0.82em] italic text-slate-600">
              {block.caption}
            </figcaption>
          )
        )}
      </figure>

      {editable && showControls && (
        <div className="no-print mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] shadow-xs">
          {([25, 50, 75, 100] as ImageSize[]).map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => onChange({ ...block, size: sz })}
              className={`rounded px-1.5 py-0.5 tabular-nums ${
                Math.round(block.size) === sz
                  ? 'bg-[#1D4E89] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {sz}%
            </button>
          ))}
          <span className="px-1 text-[10px] text-slate-400 tabular-nums">
            ({Math.round(block.size)}%)
          </span>
          <span className="mx-1 h-3 w-px bg-slate-200" />
          {(
            [
              ['left', AlignLeft],
              ['center', AlignCenter],
              ['right', AlignRight],
            ] as [ImageAlignment, typeof AlignLeft][]
          ).map(([al, Icon]) => (
            <button
              key={al}
              type="button"
              onClick={() => onChange({ ...block, alignment: al })}
              className={`rounded p-1 ${
                block.alignment === al
                  ? 'bg-[#1D4E89] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
          <span className="mx-1 h-3 w-px bg-slate-200" />
          <label className="flex items-center gap-1 text-slate-600">
            <input
              type="checkbox"
              checked={block.border}
              onChange={(e) => onChange({ ...block, border: e.target.checked })}
            />
            <span>Rahmen</span>
          </label>
        </div>
      )}
    </div>
  );
};
