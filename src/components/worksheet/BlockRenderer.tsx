import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Bold,
  CheckSquare,
  Eraser,
  Plus,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  FillInTheBlankBlock,
  HeadingBlock,
  ImageBlock,
  InfoBoxBlock,
  InfoBoxVariant,
  MatchingBlock,
  MultipleChoiceBlock,
  TableBlock,
  TableCellStyle,
  TextAlign,
  VerticalAlign,
  WorksheetBlock,
  WorksheetViewMode,
  WritingLinesBlock,
  WritingStyle,
} from '../../types/worksheet';
import { generateId, seededShuffle } from '../../utils/id';
import { extractBlanks } from '../../utils/worksheetParser';
import { readImageAsAttachment } from '../../services/fileParser';
import { FormattedInline, FormattedMultiline } from './InlineText';

export type ActiveInputSetter = (nextValue: string, selStart?: number, selEnd?: number) => void;

interface BlockRendererProps {
  block: WorksheetBlock;
  mode: WorksheetViewMode;
  editable: boolean;
  isSelected?: boolean;
  zoom?: number;
  onSelectBlock?: (id: string) => void;
  onRegisterInput?: (
    el: HTMLInputElement | HTMLTextAreaElement | null,
    setter: ActiveInputSetter | null
  ) => void;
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

const CELL_BG_COLORS = [
  { label: 'Keine', value: '' },
  { label: 'Grau', value: '#F1F5F9' },
  { label: 'Blau', value: '#DBEAFE' },
  { label: 'Grün', value: '#DCFCE7' },
  { label: 'Gelb', value: '#FEF9C3' },
  { label: 'Rosa', value: '#FCE7F3' },
];

function blockTextStyle(block: WorksheetBlock): React.CSSProperties {
  return {
    textAlign: block.textAlign,
    lineHeight: block.lineSpacing,
    color: block.textColor,
    backgroundColor: block.bgColor,
    fontSize: block.fontSizePx ? `${block.fontSizePx}px` : undefined,
  };
}

function verticalAlignFlex(v?: VerticalAlign): string {
  if (v === 'middle') return 'justify-center';
  if (v === 'bottom') return 'justify-end';
  return 'justify-start';
}

function verticalAlignCss(v?: VerticalAlign): 'top' | 'middle' | 'bottom' {
  return v === 'middle' ? 'middle' : v === 'bottom' ? 'bottom' : 'top';
}

function makeInputBindProps(
  onRegisterInput: BlockRendererProps['onRegisterInput'],
  setter: ActiveInputSetter
) {
  return {
    onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onRegisterInput?.(e.currentTarget, setter);
    },
  };
}

function toggleChecklistLineInText(text: string, lineIdx: number): string {
  const lines = text.split('\n');
  if (lineIdx < 0 || lineIdx >= lines.length) return text;
  lines[lineIdx] = lines[lineIdx].replace(/^(\s*)\[([ xX])\]/, (_m, sp, ch) =>
    ch.toLowerCase() === 'x' ? `${sp}[ ]` : `${sp}[x]`
  );
  return lines.join('\n');
}

export const BlockRenderer: React.FC<BlockRendererProps> = ({
  block,
  mode,
  editable,
  isSelected = false,
  zoom = 100,
  onSelectBlock,
  onRegisterInput,
  onChange,
}) => {
  switch (block.type) {
    case 'heading':
      return (
        <HeadingEditor
          block={block}
          editable={editable}
          onSelectBlock={onSelectBlock}
          onRegisterInput={onRegisterInput}
          onChange={onChange}
        />
      );
    case 'info_box':
      return (
        <InfoBoxEditor
          block={block}
          editable={editable}
          onSelectBlock={onSelectBlock}
          onRegisterInput={onRegisterInput}
          onChange={onChange}
        />
      );
    case 'text':
      return (
        <TextEditor
          block={block}
          editable={editable}
          onSelectBlock={onSelectBlock}
          onRegisterInput={onRegisterInput}
          onChange={onChange}
        />
      );
    case 'fill_in_the_blank':
      return (
        <FillInTheBlankEditor
          block={block}
          mode={mode}
          editable={editable}
          onSelectBlock={onSelectBlock}
          onRegisterInput={onRegisterInput}
          onChange={onChange}
        />
      );
    case 'multiple_choice':
      return (
        <MultipleChoiceEditor
          block={block}
          mode={mode}
          editable={editable}
          onSelectBlock={onSelectBlock}
          onRegisterInput={onRegisterInput}
          onChange={onChange}
        />
      );
    case 'matching':
      return (
        <MatchingEditor
          block={block}
          mode={mode}
          editable={editable}
          onSelectBlock={onSelectBlock}
          onChange={onChange}
        />
      );
    case 'writing_lines':
      return (
        <WritingLinesEditor
          block={block}
          mode={mode}
          editable={editable}
          onSelectBlock={onSelectBlock}
          onRegisterInput={onRegisterInput}
          onChange={onChange}
        />
      );
    case 'table':
      return (
        <TableEditor
          block={block}
          editable={editable}
          onSelectBlock={onSelectBlock}
          onRegisterInput={onRegisterInput}
          onChange={onChange}
        />
      );
    case 'image':
      return (
        <ImageEditor
          block={block}
          editable={editable}
          isSelected={isSelected}
          zoom={zoom}
          onSelectBlock={onSelectBlock}
          onChange={onChange}
        />
      );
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
  onSelectBlock?: (id: string) => void;
  onRegisterInput?: BlockRendererProps['onRegisterInput'];
  onChange: (b: HeadingBlock) => void;
}> = ({ block, editable, onSelectBlock, onRegisterInput, onChange }) => {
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
          {...makeInputBindProps(onRegisterInput, (val) => onChange({ ...block, text: val }))}
          onChange={(e) => onChange({ ...block, text: e.target.value })}
          onKeyDown={(e) => e.key === 'Enter' && setEditing(false)}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold focus:border-[#1D4E89] focus:outline-none"
        />
      </div>
    );
  }

  const justifyAlign =
    block.textAlign === 'center'
      ? 'justify-center'
      : block.textAlign === 'right'
      ? 'justify-end'
      : 'justify-start';

  return (
    <div
      onClick={() => {
        onSelectBlock?.(block.id);
        if (editable) setEditing(true);
      }}
      style={blockTextStyle(block)}
      className={`flex items-baseline gap-2.5 pt-1 ${justifyAlign} ${
        block.bgColor ? 'rounded px-2 py-1' : ''
      } ${editable ? 'cursor-text rounded hover:bg-slate-50/70' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      {block.badge && (
        <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded bg-[#1D4E89] px-1.5 text-[0.78em] font-bold text-white tabular-nums">
          {block.badge}
        </span>
      )}
      <span className={`${sizeClass} leading-snug`} style={{ color: block.textColor ?? '#18202C' }}>
        <FormattedInline text={block.text} />
      </span>
    </div>
  );
};

const InfoBoxEditor: React.FC<{
  block: InfoBoxBlock;
  editable: boolean;
  onSelectBlock?: (id: string) => void;
  onRegisterInput?: BlockRendererProps['onRegisterInput'];
  onChange: (b: InfoBoxBlock) => void;
}> = ({ block, editable, onSelectBlock, onRegisterInput, onChange }) => {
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
            {...makeInputBindProps(onRegisterInput, (val) => onChange({ ...block, title: val }))}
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
          {...makeInputBindProps(onRegisterInput, (val) => onChange({ ...block, content: val }))}
          onChange={(e) => onChange({ ...block, content: e.target.value })}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm leading-relaxed focus:border-[#1D4E89] focus:outline-none"
        />
      </div>
    );
  }

  return (
    <div
      onClick={() => {
        onSelectBlock?.(block.id);
        if (editable) setEditing(true);
      }}
      style={{
        ...blockTextStyle(block),
        minHeight: block.minHeightPx ? `${block.minHeightPx}px` : undefined,
      }}
      className={`flex flex-col rounded-lg border px-4 py-3 ${verticalAlignFlex(
        block.verticalAlign
      )} ${style.container} ${editable ? 'cursor-text' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      <div className={`mb-1 text-[0.88em] font-bold tracking-tight ${style.title}`}>
        <FormattedInline text={block.title || style.label} />
      </div>
      <FormattedMultiline
        text={block.content}
        className="text-[0.94em] leading-relaxed"
        onToggleChecklistLine={
          editable
            ? (idx) => onChange({ ...block, content: toggleChecklistLineInText(block.content, idx) })
            : undefined
        }
      />
    </div>
  );
};

const TextEditor: React.FC<{
  block: WorksheetBlock & { type: 'text' };
  editable: boolean;
  onSelectBlock?: (id: string) => void;
  onRegisterInput?: BlockRendererProps['onRegisterInput'];
  onChange: (b: WorksheetBlock & { type: 'text' }) => void;
}> = ({ block, editable, onSelectBlock, onRegisterInput, onChange }) => {
  const [editing, setEditing] = useState(false);

  if (editing && editable) {
    return (
      <div className="no-print space-y-1.5 rounded-lg border border-[#1D4E89]/40 bg-slate-50 p-2.5">
        <textarea
          rows={4}
          autoFocus
          value={block.content}
          {...makeInputBindProps(onRegisterInput, (val) => onChange({ ...block, content: val }))}
          onChange={(e) => onChange({ ...block, content: e.target.value })}
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm leading-relaxed focus:border-[#1D4E89] focus:outline-none"
        />
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>Markiere Text und nutze die Formatierungsleiste oben</span>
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
      onClick={() => {
        onSelectBlock?.(block.id);
        if (editable) setEditing(true);
      }}
      style={{
        ...blockTextStyle(block),
        minHeight: block.minHeightPx ? `${block.minHeightPx}px` : undefined,
      }}
      className={`flex flex-col text-[1em] leading-relaxed ${verticalAlignFlex(
        block.verticalAlign
      )} ${block.bgColor ? 'rounded-md px-3 py-2' : ''} ${
        editable ? 'cursor-text rounded p-1 -m-1 hover:bg-slate-50/70' : ''
      }`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      <FormattedMultiline
        text={block.content}
        onToggleChecklistLine={
          editable
            ? (idx) => onChange({ ...block, content: toggleChecklistLineInText(block.content, idx) })
            : undefined
        }
      />
    </div>
  );
};

const FillInTheBlankEditor: React.FC<{
  block: FillInTheBlankBlock;
  mode: WorksheetViewMode;
  editable: boolean;
  onSelectBlock?: (id: string) => void;
  onRegisterInput?: BlockRendererProps['onRegisterInput'];
  onChange: (b: FillInTheBlankBlock) => void;
}> = ({ block, mode, editable, onSelectBlock, onRegisterInput, onChange }) => {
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
          {...makeInputBindProps(onRegisterInput, (val) => onChange({ ...block, instruction: val }))}
          onChange={(e) => onChange({ ...block, instruction: e.target.value })}
          placeholder="Optionale Aufgabenstellung"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        />
        <textarea
          rows={4}
          autoFocus
          value={block.text}
          {...makeInputBindProps(onRegisterInput, (val) => onChange({ ...block, text: val }))}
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
      onClick={() => {
        onSelectBlock?.(block.id);
        if (editable) setEditing(true);
      }}
      style={blockTextStyle(block)}
      className={`space-y-2.5 ${editable ? 'cursor-text rounded p-1 -m-1 hover:bg-slate-50/70' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten der [[Lücken]]' : undefined}
    >
      {block.instruction && (
        <p className="text-[0.96em] font-medium">
          <FormattedInline text={block.instruction} />
        </p>
      )}
      {block.showWordBank && blanks.length > 0 && mode === 'student' && (
        <div className="rounded-md border border-slate-300 bg-[#F1F5F9] px-3 py-2 text-[0.88em] text-[#18202C]">
          <span className="mr-2 font-semibold text-slate-700">Wortspeicher:</span>
          <span>{wordBank.join('  ·  ')}</span>
        </div>
      )}
      <div className="text-[0.98em]">{block.text.split('\n').map(renderLine)}</div>
    </div>
  );
};

const MultipleChoiceEditor: React.FC<{
  block: MultipleChoiceBlock;
  mode: WorksheetViewMode;
  editable: boolean;
  onSelectBlock?: (id: string) => void;
  onRegisterInput?: BlockRendererProps['onRegisterInput'];
  onChange: (b: MultipleChoiceBlock) => void;
}> = ({ block, mode, editable, onSelectBlock, onRegisterInput, onChange }) => {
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
          {...makeInputBindProps(onRegisterInput, (val) => onChange({ ...block, question: val }))}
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
                {...makeInputBindProps(onRegisterInput, (val) =>
                  onChange({
                    ...block,
                    options: block.options.map((o) =>
                      o.id === opt.id ? { ...o, text: val } : o
                    ),
                  })
                )}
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
      onClick={() => {
        onSelectBlock?.(block.id);
        if (editable) setEditing(true);
      }}
      style={blockTextStyle(block)}
      className={`space-y-2 ${editable ? 'cursor-pointer rounded p-1 -m-1 hover:bg-slate-50/70' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      <p className="text-[0.98em] font-semibold">
        <FormattedInline text={block.question} />
      </p>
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
              <span className={checked ? 'font-semibold text-[#0F766E]' : ''}>
                <FormattedInline text={opt.text} />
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
  onSelectBlock?: (id: string) => void;
  onChange: (b: MatchingBlock) => void;
}> = ({ block, mode, editable, onSelectBlock, onChange }) => {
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
      onClick={() => {
        onSelectBlock?.(block.id);
        if (editable) setEditing(true);
      }}
      style={blockTextStyle(block)}
      className={`space-y-2 ${editable ? 'cursor-pointer rounded p-1 -m-1 hover:bg-slate-50/70' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      {block.instruction && (
        <p className="text-[0.96em] font-medium">
          <FormattedInline text={block.instruction} />
        </p>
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
  onSelectBlock?: (id: string) => void;
  onRegisterInput?: BlockRendererProps['onRegisterInput'];
  onChange: (b: WritingLinesBlock) => void;
}> = ({ block, mode, editable, onSelectBlock, onRegisterInput, onChange }) => {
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
              max={28}
              value={block.lineCount}
              onChange={(e) =>
                onChange({
                  ...block,
                  lineCount: Math.max(1, Math.min(28, Number(e.target.value) || 4)),
                })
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
          {...makeInputBindProps(onRegisterInput, (val) => onChange({ ...block, instruction: val }))}
          onChange={(e) => onChange({ ...block, instruction: e.target.value })}
          placeholder="Aufgabenstellung"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
        />
        <textarea
          rows={2}
          value={block.sampleSolution ?? ''}
          {...makeInputBindProps(onRegisterInput, (val) =>
            onChange({ ...block, sampleSolution: val })
          )}
          onChange={(e) => onChange({ ...block, sampleSolution: e.target.value })}
          placeholder="Optionale Musterlösung (nur im Lösungsblatt sichtbar)"
          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
        />
      </div>
    );
  }

  return (
    <div
      onClick={() => {
        onSelectBlock?.(block.id);
        if (editable) setEditing(true);
      }}
      style={blockTextStyle(block)}
      className={`space-y-2 ${editable ? 'cursor-text rounded p-1 -m-1 hover:bg-slate-50/70' : ''}`}
      title={editable ? 'Klicken zum Bearbeiten' : undefined}
    >
      <p className="text-[0.96em] font-medium">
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

interface CellCoord {
  r: number;
  c: number;
}

const TableEditor: React.FC<{
  block: TableBlock;
  editable: boolean;
  onSelectBlock?: (id: string) => void;
  onRegisterInput?: BlockRendererProps['onRegisterInput'];
  onChange: (b: TableBlock) => void;
}> = ({ block, editable, onSelectBlock, onRegisterInput, onChange }) => {
  const [showAddBar, setShowAddBar] = useState(false);
  const [selStart, setSelStart] = useState<CellCoord | null>(null);
  const [selEnd, setSelEnd] = useState<CellCoord | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const stop = () => setIsSelecting(false);
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [contextMenu]);

  const getBounds = () => {
    if (!selStart || !selEnd) return null;
    return {
      rMin: Math.min(selStart.r, selEnd.r),
      rMax: Math.max(selStart.r, selEnd.r),
      cMin: Math.min(selStart.c, selEnd.c),
      cMax: Math.max(selStart.c, selEnd.c),
    };
  };

  const bounds = getBounds();
  const isCellSelected = (r: number, c: number) =>
    bounds !== null &&
    r >= bounds.rMin &&
    r <= bounds.rMax &&
    c >= bounds.cMin &&
    c <= bounds.cMax;

  const selectedRowCount = bounds ? bounds.rMax - bounds.rMin + 1 : 0;
  const selectedColCount = bounds ? bounds.cMax - bounds.cMin + 1 : 0;

  const remapStyles = (
    oldStyles: Record<string, TableCellStyle> | undefined,
    rowMap: (r: number) => number | null,
    colMap: (c: number) => number | null
  ): Record<string, TableCellStyle> => {
    const next: Record<string, TableCellStyle> = {};
    if (!oldStyles) return next;
    for (const [key, val] of Object.entries(oldStyles)) {
      const [rStr, cStr] = key.split(':');
      const r = rowMap(Number(rStr));
      const c = colMap(Number(cStr));
      if (r !== null && c !== null) {
        next[`${r}:${c}`] = val;
      }
    }
    return next;
  };

  const updateCell = (rIdx: number, cIdx: number, value: string) => {
    const nextRows = block.rows.map((row, r) =>
      r === rIdx ? row.map((cell, c) => (c === cIdx ? value : cell)) : row
    );
    onChange({ ...block, rows: nextRows });
  };

  const addRowAt = (insertIdx: number) => {
    const cols = block.rows[0]?.length ?? 2;
    const nextRows = [...block.rows];
    nextRows.splice(insertIdx, 0, Array(cols).fill(''));
    const nextStyles = remapStyles(
      block.cellStyles,
      (r) => (r >= insertIdx ? r + 1 : r),
      (c) => c
    );
    onChange({ ...block, rows: nextRows, cellStyles: nextStyles });
    setContextMenu(null);
  };

  const deleteSelectedRows = () => {
    if (!bounds) return;
    const remaining = block.rows.length - selectedRowCount;
    if (remaining < 1) return;
    const nextRows = block.rows.filter((_, r) => r < bounds.rMin || r > bounds.rMax);
    const nextStyles = remapStyles(
      block.cellStyles,
      (r) => {
        if (r >= bounds.rMin && r <= bounds.rMax) return null;
        return r > bounds.rMax ? r - selectedRowCount : r;
      },
      (c) => c
    );
    onChange({ ...block, rows: nextRows, cellStyles: nextStyles });
    setSelStart(null);
    setSelEnd(null);
    setContextMenu(null);
  };

  const addColAt = (insertIdx: number) => {
    const nextRows = block.rows.map((row, rIdx) => {
      const next = [...row];
      next.splice(insertIdx, 0, block.hasHeaderRow && rIdx === 0 ? 'Spalte' : '');
      return next;
    });
    const nextStyles = remapStyles(
      block.cellStyles,
      (r) => r,
      (c) => (c >= insertIdx ? c + 1 : c)
    );
    onChange({ ...block, rows: nextRows, cellStyles: nextStyles });
    setContextMenu(null);
  };

  const deleteSelectedCols = () => {
    if (!bounds) return;
    const colCount = block.rows[0]?.length ?? 0;
    if (colCount - selectedColCount < 1) return;
    const nextRows = block.rows.map((row) =>
      row.filter((_, c) => c < bounds.cMin || c > bounds.cMax)
    );
    const nextStyles = remapStyles(
      block.cellStyles,
      (r) => r,
      (c) => {
        if (c >= bounds.cMin && c <= bounds.cMax) return null;
        return c > bounds.cMax ? c - selectedColCount : c;
      }
    );
    onChange({ ...block, rows: nextRows, cellStyles: nextStyles });
    setSelStart(null);
    setSelEnd(null);
    setContextMenu(null);
  };

  const clearSelectedCells = () => {
    if (!bounds) return;
    const nextRows = block.rows.map((row, r) =>
      row.map((cell, c) => (isCellSelected(r, c) ? '' : cell))
    );
    onChange({ ...block, rows: nextRows });
    setContextMenu(null);
  };

  const patchSelectedCellStyles = (patch: Partial<TableCellStyle>) => {
    if (!bounds) return;
    const nextStyles: Record<string, TableCellStyle> = { ...(block.cellStyles ?? {}) };
    for (let r = bounds.rMin; r <= bounds.rMax; r++) {
      for (let c = bounds.cMin; c <= bounds.cMax; c++) {
        const key = `${r}:${c}`;
        nextStyles[key] = { ...(nextStyles[key] ?? {}), ...patch };
      }
    }
    onChange({ ...block, cellStyles: nextStyles });
  };

  const toggleBoldSelectedCells = () => {
    if (!bounds) return;
    const firstKey = `${bounds.rMin}:${bounds.cMin}`;
    const currentlyBold = Boolean(block.cellStyles?.[firstKey]?.bold);
    patchSelectedCellStyles({ bold: !currentlyBold });
    setContextMenu(null);
  };

  const cellPadY = block.cellPaddingY ?? 6;
  const colCount = block.rows[0]?.length ?? 1;

  return (
    <div
      className="relative space-y-1.5"
      onClick={() => onSelectBlock?.(block.id)}
      onFocus={() => {
        setShowAddBar(true);
        onSelectBlock?.(block.id);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setShowAddBar(false);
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
                  const cStyle = block.cellStyles?.[`${rIdx}:${cIdx}`];
                  const selected = editable && isCellSelected(rIdx, cIdx);
                  const hAlign: TextAlign = cStyle?.align ?? block.textAlign ?? 'left';
                  const vAlign: VerticalAlign =
                    cStyle?.verticalAlign ?? block.verticalAlign ?? 'top';
                  const bgColor = cStyle?.bgColor || undefined;
                  const textColor = cStyle?.textColor || block.textColor || '#18202C';
                  const isBold = cStyle?.bold ?? isHeader;

                  return (
                    <CellTag
                      key={cIdx}
                      onMouseDown={(e) => {
                        if (!editable || e.button !== 0) return;
                        onSelectBlock?.(block.id);
                        if (e.shiftKey && selStart) {
                          setSelEnd({ r: rIdx, c: cIdx });
                        } else {
                          setSelStart({ r: rIdx, c: cIdx });
                          setSelEnd({ r: rIdx, c: cIdx });
                          setIsSelecting(true);
                        }
                      }}
                      onMouseEnter={() => {
                        if (editable && isSelecting) {
                          setSelEnd({ r: rIdx, c: cIdx });
                        }
                      }}
                      onContextMenu={(e) => {
                        if (!editable) return;
                        e.preventDefault();
                        e.stopPropagation();
                        onSelectBlock?.(block.id);
                        if (!isCellSelected(rIdx, cIdx)) {
                          setSelStart({ r: rIdx, c: cIdx });
                          setSelEnd({ r: rIdx, c: cIdx });
                        }
                        setContextMenu({ x: e.clientX, y: e.clientY });
                      }}
                      style={{
                        backgroundColor: selected ? '#DBEAFE' : bgColor,
                        verticalAlign: verticalAlignCss(vAlign),
                      }}
                      className={`border p-0 transition-colors ${
                        selected
                          ? 'border-[#1D4E89] ring-1 ring-inset ring-[#1D4E89]/60'
                          : 'border-slate-400'
                      }`}
                    >
                      {editable ? (
                        <input
                          type="text"
                          value={cell}
                          {...makeInputBindProps(onRegisterInput, (val) =>
                            updateCell(rIdx, cIdx, val)
                          )}
                          onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                          style={{
                            paddingTop: `${rowPadY}px`,
                            paddingBottom: `${rowPadY}px`,
                            textAlign: hAlign,
                            color: textColor,
                            fontWeight: isBold ? 600 : 400,
                          }}
                          className="w-full bg-transparent px-2.5 text-[1em] focus:bg-[#EFF6FF]/60 focus:outline-none"
                        />
                      ) : (
                        <div
                          style={{
                            paddingTop: `${rowPadY}px`,
                            paddingBottom: `${rowPadY}px`,
                            textAlign: hAlign,
                            color: textColor,
                            fontWeight: isBold ? 600 : 400,
                          }}
                          className="min-h-[28px] px-2.5"
                        >
                          <FormattedInline text={cell} />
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

      {/* Keep simple + Zeile / + Spalte buttons (no cluttered − buttons) */}
      {editable && (showAddBar || bounds !== null) && (
        <div className="no-print flex flex-wrap items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]">
          <button
            type="button"
            onClick={() => addRowAt(block.rows.length)}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700 hover:border-[#1D4E89] hover:text-[#1D4E89]"
          >
            + Zeile
          </button>
          <button
            type="button"
            onClick={() => addColAt(colCount)}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 font-medium text-slate-700 hover:border-[#1D4E89] hover:text-[#1D4E89]"
          >
            + Spalte
          </button>
          <span className="text-[10px] text-slate-500">
            Zellen markieren + Rechtsklick für Optionen
          </span>
          <label className="ml-auto flex cursor-pointer items-center gap-1 text-slate-600">
            <input
              type="checkbox"
              checked={block.hasHeaderRow}
              onChange={(e) => onChange({ ...block, hasHeaderRow: e.target.checked })}
            />
            <span>Kopfzeile</span>
          </label>
        </div>
      )}

      {/* Right-click context menu */}
      {contextMenu && bounds && (
        <div
          style={{
            position: 'fixed',
            top: Math.min(contextMenu.y, window.innerHeight - 360),
            left: Math.min(contextMenu.x, window.innerWidth - 240),
          }}
          onClick={(e) => e.stopPropagation()}
          className="no-print z-[100] w-56 rounded-xl border border-slate-200 bg-white p-1.5 font-sans text-xs text-slate-800 shadow-2xl"
        >
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Auswahl: {selectedRowCount} Z. × {selectedColCount} Sp.
          </div>

          <button
            type="button"
            onClick={() => addRowAt(bounds.rMin)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
          >
            <ArrowUpToLine className="h-3.5 w-3.5 text-slate-500" />
            <span>Zeile darüber einfügen</span>
          </button>
          <button
            type="button"
            onClick={() => addRowAt(bounds.rMax + 1)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
          >
            <ArrowDownToLine className="h-3.5 w-3.5 text-slate-500" />
            <span>Zeile darunter einfügen</span>
          </button>
          <button
            type="button"
            disabled={block.rows.length - selectedRowCount < 1}
            onClick={deleteSelectedRows}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-red-700 hover:bg-red-50 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>
              {selectedRowCount > 1
                ? `${selectedRowCount} markierte Zeilen löschen`
                : 'Markierte Zeile löschen'}
            </span>
          </button>

          <div className="my-1 h-px bg-slate-100" />

          <button
            type="button"
            onClick={() => addColAt(bounds.cMin)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
          >
            <ArrowLeftToLine className="h-3.5 w-3.5 text-slate-500" />
            <span>Spalte links einfügen</span>
          </button>
          <button
            type="button"
            onClick={() => addColAt(bounds.cMax + 1)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
          >
            <ArrowRightToLine className="h-3.5 w-3.5 text-slate-500" />
            <span>Spalte rechts einfügen</span>
          </button>
          <button
            type="button"
            disabled={colCount - selectedColCount < 1}
            onClick={deleteSelectedCols}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-red-700 hover:bg-red-50 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>
              {selectedColCount > 1
                ? `${selectedColCount} markierte Spalten löschen`
                : 'Markierte Spalte löschen'}
            </span>
          </button>

          <div className="my-1 h-px bg-slate-100" />

          <button
            type="button"
            onClick={clearSelectedCells}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
          >
            <Eraser className="h-3.5 w-3.5 text-slate-500" />
            <span>Zelleninhalt leeren</span>
          </button>
          <button
            type="button"
            onClick={toggleBoldSelectedCells}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-100"
          >
            <Bold className="h-3.5 w-3.5 text-slate-500" />
            <span>Fett umschalten</span>
          </button>

          {/* Alignment buttons row */}
          <div className="mt-1 flex items-center justify-between gap-1 px-2 py-1">
            <div className="flex items-center gap-0.5">
              {(
                [
                  ['left', AlignLeft],
                  ['center', AlignCenter],
                  ['right', AlignRight],
                ] as [TextAlign, typeof AlignLeft][]
              ).map(([al, Icon]) => (
                <button
                  key={al}
                  type="button"
                  onClick={() => {
                    patchSelectedCellStyles({ align: al });
                    setContextMenu(null);
                  }}
                  title={`Ausrichtung: ${al}`}
                  className="rounded p-1 hover:bg-slate-100"
                >
                  <Icon className="h-3.5 w-3.5 text-slate-600" />
                </button>
              ))}
            </div>
            <div className="h-3.5 w-px bg-slate-200" />
            <div className="flex items-center gap-0.5">
              {(
                [
                  ['top', AlignVerticalJustifyStart],
                  ['middle', AlignVerticalJustifyCenter],
                  ['bottom', AlignVerticalJustifyEnd],
                ] as [VerticalAlign, typeof AlignVerticalJustifyStart][]
              ).map(([va, Icon]) => (
                <button
                  key={va}
                  type="button"
                  onClick={() => {
                    patchSelectedCellStyles({ verticalAlign: va });
                    setContextMenu(null);
                  }}
                  title={`Vertikal: ${va}`}
                  className="rounded p-1 hover:bg-slate-100"
                >
                  <Icon className="h-3.5 w-3.5 text-slate-600" />
                </button>
              ))}
            </div>
          </div>

          {/* Cell background colors */}
          <div className="flex items-center gap-1.5 px-2 py-1.5">
            {CELL_BG_COLORS.map((c) => (
              <button
                key={c.label}
                type="button"
                title={`Hintergrund: ${c.label}`}
                onClick={() => {
                  patchSelectedCellStyles({ bgColor: c.value });
                  setContextMenu(null);
                }}
                className="flex h-5 w-5 items-center justify-center rounded border border-slate-300 text-[10px] text-slate-500 hover:scale-110"
                style={{ backgroundColor: c.value || '#FFFFFF' }}
              >
                {!c.value ? '×' : ''}
              </button>
            ))}
          </div>

          <div className="my-1 h-px bg-slate-100" />
          <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-slate-100">
            <input
              type="checkbox"
              checked={block.hasHeaderRow}
              onChange={(e) => {
                onChange({ ...block, hasHeaderRow: e.target.checked });
                setContextMenu(null);
              }}
            />
            <span>Erste Zeile als Kopfzeile</span>
          </label>
        </div>
      )}
    </div>
  );
};

const ImageEditor: React.FC<{
  block: ImageBlock;
  editable: boolean;
  isSelected: boolean;
  zoom: number;
  onSelectBlock?: (id: string) => void;
  onChange: (b: ImageBlock) => void;
}> = ({ block, editable, isSelected, zoom, onSelectBlock, onChange }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const figureRef = useRef<HTMLElement>(null);
  const [resizingSize, setResizingSize] = useState<number | null>(null);

  const handleUpload = async (file: File) => {
    try {
      const att = await readImageAsAttachment(file);
      onChange({ ...block, src: att.dataUrl, alt: file.name.replace(/\.[^.]+$/, '') });
    } catch {
      // ignore invalid file
    }
  };

  const startCornerResize = (
    e: React.PointerEvent<HTMLDivElement>,
    direction: 'left' | 'right'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const scale = Math.max(0.5, zoom / 100);
    const parentWidth =
      figureRef.current?.parentElement?.getBoundingClientRect().width || 600;
    const normalizedParentWidth = parentWidth / scale;
    const initialPx = (block.size / 100) * normalizedParentWidth;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / scale;
      const adjusted = direction === 'right' ? dx : -dx;
      const nextPx = initialPx + adjusted;
      const nextPct = Math.max(15, Math.min(100, Math.round((nextPx / normalizedParentWidth) * 100)));
      setResizingSize(nextPct);
      onChange({ ...block, size: nextPct });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setResizingSize(null);
      document.body.style.cursor = '';
    };

    document.body.style.cursor = direction === 'right' ? 'nwse-resize' : 'nesw-resize';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!block.src) {
    return (
      <div
        onClick={() => onSelectBlock?.(block.id)}
        className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center"
      >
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

  const wrapMode = block.wrapMode ?? 'block';
  const alignClass =
    wrapMode !== 'block'
      ? ''
      : block.alignment === 'left'
      ? 'items-start'
      : block.alignment === 'right'
      ? 'items-end'
      : 'items-center';

  // When floated, the outer wrapper in WorksheetStudio handles float positioning,
  // so inside ImageEditor the figure simply takes 100% of that floated container.
  const figureWidth = wrapMode === 'block' ? `${block.size}%` : '100%';

  return (
    <div
      className={`flex flex-col ${alignClass}`}
      onClick={(e) => {
        if (editable) {
          e.stopPropagation();
          onSelectBlock?.(block.id);
        }
      }}
    >
      <figure
        ref={figureRef}
        style={{ width: figureWidth }}
        className={`relative max-w-full ${
          editable && isSelected ? 'ring-2 ring-[#1D4E89] ring-offset-1 rounded' : ''
        }`}
      >
        <img
          src={block.src}
          alt={block.alt}
          draggable={false}
          className={`h-auto w-full rounded object-contain select-none ${
            block.border ? 'border border-slate-300 bg-white p-1' : ''
          }`}
        />

        {/* Frictionless corner drag handles (only visible when selected, ZERO blocking popups!) */}
        {editable && isSelected && (
          <>
            <div
              onPointerDown={(e) => startCornerResize(e, 'right')}
              title="Ziehen, um Bildgröße zu ändern"
              className="no-print absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-[#1D4E89] shadow-xs"
            />
            <div
              onPointerDown={(e) => startCornerResize(e, 'left')}
              title="Ziehen, um Bildgröße zu ändern"
              className="no-print absolute -bottom-1.5 -left-1.5 h-3.5 w-3.5 cursor-nesw-resize rounded-full border-2 border-white bg-[#1D4E89] shadow-xs"
            />
            <div
              onPointerDown={(e) => startCornerResize(e, 'right')}
              title="Ziehen, um Bildgröße zu ändern"
              className="no-print absolute -right-1.5 -top-1.5 h-3.5 w-3.5 cursor-nesw-resize rounded-full border-2 border-white bg-[#1D4E89] shadow-xs"
            />
            <div
              onPointerDown={(e) => startCornerResize(e, 'left')}
              title="Ziehen, um Bildgröße zu ändern"
              className="no-print absolute -left-1.5 -top-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-[#1D4E89] shadow-xs"
            />
          </>
        )}

        {resizingSize !== null && (
          <div className="no-print pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded bg-[#18202C]/90 px-2 py-0.5 font-sans text-[10px] font-semibold text-white tabular-nums shadow-sm">
            {resizingSize}%
          </div>
        )}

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
    </div>
  );
};
