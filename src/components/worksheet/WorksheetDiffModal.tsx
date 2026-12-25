import React, { useMemo, useState } from 'react';
import {
  Check,
  GitCompare,
  MinusCircle,
  PlusCircle,
  RefreshCw,
  Undo2,
  X,
} from 'lucide-react';
import type { WorksheetBlock, WorksheetDocument } from '../../types/worksheet';
import { getBlockTypeLabel } from './defaultBlocks';

interface WorksheetDiffModalProps {
  isOpen: boolean;
  before: WorksheetDocument | null;
  after: WorksheetDocument | null;
  revisedBlockId?: string;
  onClose: () => void;
  onApplyMerged: (merged: WorksheetDocument) => void;
  onRevertAll: () => void;
}

type DiffStatus = 'unchanged' | 'modified' | 'added' | 'removed';

interface BlockDiffEntry {
  key: string;
  status: DiffStatus;
  before?: WorksheetBlock;
  after?: WorksheetBlock;
}

/** Human-readable text summary of a block for crisp diff comparison */
function blockSummaryText(b?: WorksheetBlock): string {
  if (!b) return '';
  switch (b.type) {
    case 'heading':
      return `${b.badge ? `[${b.badge}] ` : ''}${b.text}`;
    case 'info_box':
      return `${b.title}\n${b.content}`;
    case 'text':
      return b.content;
    case 'fill_in_the_blank':
      return [b.instruction, b.text].filter(Boolean).join('\n');
    case 'multiple_choice':
      return [
        b.question,
        ...b.options.map((o) => `${o.isCorrect ? '[x]' : '[ ]'} ${o.text}`),
      ].join('\n');
    case 'matching':
      return [b.instruction, ...b.pairs.map((p) => `${p.left} ↔ ${p.right}`)]
        .filter(Boolean)
        .join('\n');
    case 'writing_lines':
      return [
        b.instruction,
        `(${b.style}, ${b.lineCount} Einheiten)`,
        b.sampleSolution ? `Lösung: ${b.sampleSolution}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    case 'table':
      return b.rows.map((r) => r.join(' | ')).join('\n');
    case 'image':
      return `Bild: ${b.alt}${b.caption ? `\nUntertitel: ${b.caption}` : ''}\nGröße: ${b.size}% · Umlauf: ${b.wrapMode ?? 'block'}`;
    case 'divider':
      return b.pageBreak ? '--- Seitenumbruch ---' : '--- Trennlinie ---';
  }
}

/** Simple word-level LCS diff highlighting added and removed words cleanly */
function computeWordDiff(oldStr: string, newStr: string): {
  oldTokens: { text: string; changed: boolean }[];
  newTokens: { text: string; changed: boolean }[];
} {
  const a = oldStr.split(/(\s+)/);
  const b = newStr.split(/(\s+)/);

  // Guard huge blocks so diff stays instant
  if (a.length * b.length > 40000) {
    return {
      oldTokens: [{ text: oldStr, changed: oldStr !== newStr }],
      newTokens: [{ text: newStr, changed: oldStr !== newStr }],
    };
  }

  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array(b.length + 1).fill(0)
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] =
        a[i] === b[j]
          ? 1 + dp[i + 1][j + 1]
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const oldTokens: { text: string; changed: boolean }[] = [];
  const newTokens: { text: string; changed: boolean }[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      oldTokens.push({ text: a[i], changed: false });
      newTokens.push({ text: b[j], changed: false });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      oldTokens.push({ text: a[i], changed: true });
      i++;
    } else {
      newTokens.push({ text: b[j], changed: true });
      j++;
    }
  }
  while (i < a.length) {
    oldTokens.push({ text: a[i++], changed: true });
  }
  while (j < b.length) {
    newTokens.push({ text: b[j++], changed: true });
  }

  return { oldTokens, newTokens };
}

function buildBlockDiff(
  before: WorksheetDocument,
  after: WorksheetDocument
): BlockDiffEntry[] {
  const afterById = new Map(after.blocks.map((b) => [b.id, b]));
  const seenAfterIds = new Set<string>();
  const entries: BlockDiffEntry[] = [];

  for (const oldBlk of before.blocks) {
    const newBlk = afterById.get(oldBlk.id);
    if (!newBlk) {
      entries.push({ key: `rem-${oldBlk.id}`, status: 'removed', before: oldBlk });
      continue;
    }
    seenAfterIds.add(newBlk.id);
    const same =
      JSON.stringify(oldBlk) === JSON.stringify(newBlk) ||
      (blockSummaryText(oldBlk) === blockSummaryText(newBlk) && oldBlk.type === newBlk.type);
    entries.push({
      key: `blk-${oldBlk.id}`,
      status: same ? 'unchanged' : 'modified',
      before: oldBlk,
      after: newBlk,
    });
  }

  for (const newBlk of after.blocks) {
    if (!seenAfterIds.has(newBlk.id)) {
      entries.push({ key: `add-${newBlk.id}`, status: 'added', after: newBlk });
    }
  }

  return entries;
}

export const WorksheetDiffModal: React.FC<WorksheetDiffModalProps> = ({
  isOpen,
  before,
  after,
  revisedBlockId,
  onClose,
  onApplyMerged,
  onRevertAll,
}) => {
  const entries = useMemo(() => {
    if (!before || !after) return [];
    return buildBlockDiff(before, after);
  }, [before, after]);

  const [choices, setChoices] = useState<Record<string, 'old' | 'new'>>({});
  const [showUnchanged, setShowUnchanged] = useState(false);

  if (!isOpen || !before || !after) return null;

  const getChoice = (key: string): 'old' | 'new' => choices[key] ?? 'new';

  const stats = entries.reduce(
    (acc, e) => {
      acc[e.status]++;
      return acc;
    },
    { added: 0, modified: 0, removed: 0, unchanged: 0 }
  );

  const titleChanged = before.title !== after.title;
  const visibleEntries = showUnchanged
    ? entries
    : entries.filter((e) => e.status !== 'unchanged');

  const handleApply = () => {
    const mergedBlocks: WorksheetBlock[] = [];
    for (const entry of entries) {
      const pick = getChoice(entry.key);
      if (entry.status === 'unchanged') {
        if (entry.after) mergedBlocks.push(entry.after);
      } else if (entry.status === 'modified') {
        const chosen = pick === 'old' ? entry.before : entry.after;
        if (chosen) mergedBlocks.push(chosen);
      } else if (entry.status === 'added') {
        if (pick === 'new' && entry.after) mergedBlocks.push(entry.after);
      } else if (entry.status === 'removed') {
        if (pick === 'old' && entry.before) mergedBlocks.push(entry.before);
      }
    }

    const merged: WorksheetDocument = {
      ...before,
      title: titleChanged && getChoice('__title__') === 'new' ? after.title : before.title,
      subject: after.subject || before.subject,
      gradeLevel: after.gradeLevel || before.gradeLevel,
      headerStyle: before.headerStyle,
      dateUpdated: new Date().toISOString(),
      blocks: mergedBlocks,
    };
    onApplyMerged(merged);
  };

  return (
    <div
      className="no-print fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4E89]/10 text-[#1D4E89]">
              <GitCompare className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#18202C]">
                Änderungen vergleichen (Merge-Ansicht)
              </h2>
              <p className="text-[11px] text-slate-500">
                {revisedBlockId
                  ? `Gezielte KI-Überarbeitung von Baustein „${revisedBlockId}“ — wähle pro Block die gewünschte Version.`
                  : 'Vergleiche Vorher und Nachher und entscheide für jeden Baustein einzeln.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            {stats.added > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 ring-1 ring-emerald-200">
                <PlusCircle className="h-3 w-3" />+{stats.added} neu
              </span>
            )}
            {stats.modified > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800 ring-1 ring-amber-200">
                <RefreshCw className="h-3 w-3" />~{stats.modified} geändert
              </span>
            )}
            {stats.removed > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-red-700 ring-1 ring-red-200">
                <MinusCircle className="h-3 w-3" />−{stats.removed} entfernt
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="ml-1 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#18202C]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-2 text-xs text-slate-600">
          <div className="flex items-center gap-4">
            <span className="font-semibold text-red-700">Links: Vorher (Alt)</span>
            <span className="font-semibold text-emerald-700">Rechts: Nachher (KI-Vorschlag)</span>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showUnchanged}
              onChange={(e) => setShowUnchanged(e.target.checked)}
            />
            <span>Unveränderte anzeigen ({stats.unchanged})</span>
          </label>
        </div>

        {/* Diff entries */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-[#F6F7F9] p-5">
          {titleChanged && (
            <div className="overflow-hidden rounded-xl border border-amber-200 bg-white">
              <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50/70 px-3.5 py-2 text-xs">
                <span className="font-semibold text-amber-900">Titel des Arbeitsblatts</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setChoices((prev) => ({ ...prev, __title__: 'old' }))}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      getChoice('__title__') === 'old'
                        ? 'bg-red-600 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200'
                    }`}
                  >
                    Alt behalten
                  </button>
                  <button
                    type="button"
                    onClick={() => setChoices((prev) => ({ ...prev, __title__: 'new' }))}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      getChoice('__title__') === 'new'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200'
                    }`}
                  >
                    Neu übernehmen
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-2">
                <div className="bg-red-50/40 p-3 text-xs text-slate-800">{before.title}</div>
                <div className="bg-emerald-50/40 p-3 text-xs text-slate-800">{after.title}</div>
              </div>
            </div>
          )}

          {visibleEntries.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Keine inhaltlichen Unterschiede gefunden.
            </div>
          ) : (
            visibleEntries.map((entry) => {
              const pick = getChoice(entry.key);
              const label = getBlockTypeLabel((entry.after ?? entry.before)!.type);
              const oldText = blockSummaryText(entry.before);
              const newText = blockSummaryText(entry.after);
              const diff =
                entry.status === 'modified' ? computeWordDiff(oldText, newText) : null;

              const headerBg =
                entry.status === 'added'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : entry.status === 'removed'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : entry.status === 'modified'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600';

              return (
                <div
                  key={entry.key}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
                >
                  <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 text-xs ${headerBg}`}>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{label}</span>
                      <span className="font-mono text-[10px] opacity-65">
                        {(entry.after ?? entry.before)!.id}
                      </span>
                      <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                        {entry.status === 'added'
                          ? 'Neu'
                          : entry.status === 'removed'
                          ? 'Gelöscht'
                          : entry.status === 'modified'
                          ? 'Geändert'
                          : 'Unverändert'}
                      </span>
                    </div>

                    {entry.status !== 'unchanged' && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setChoices((p) => ({ ...p, [entry.key]: 'old' }))}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            pick === 'old'
                              ? 'bg-red-600 text-white'
                              : 'bg-white text-slate-600 ring-1 ring-slate-300 hover:bg-red-50'
                          }`}
                        >
                          {entry.status === 'added' ? 'Verwerfen' : 'Alt behalten'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setChoices((p) => ({ ...p, [entry.key]: 'new' }))}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            pick === 'new'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white text-slate-600 ring-1 ring-slate-300 hover:bg-emerald-50'
                          }`}
                        >
                          {entry.status === 'removed' ? 'Löschung übernehmen' : 'Neu übernehmen'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-2">
                    <div
                      className={`whitespace-pre-wrap p-3 text-xs leading-relaxed ${
                        entry.status === 'removed'
                          ? 'bg-red-50/70 text-red-950'
                          : entry.status === 'modified'
                          ? 'bg-red-50/30 text-slate-800'
                          : 'bg-white text-slate-500'
                      } ${pick === 'old' && entry.status !== 'unchanged' ? 'ring-2 ring-inset ring-red-400/50' : ''}`}
                    >
                      {entry.status === 'added' ? (
                        <span className="italic text-slate-400">(nicht vorhanden)</span>
                      ) : diff ? (
                        diff.oldTokens.map((t, idx) => (
                          <span
                            key={idx}
                            className={
                              t.changed ? 'rounded-[2px] bg-red-200/80 text-red-950 line-through' : ''
                            }
                          >
                            {t.text}
                          </span>
                        ))
                      ) : (
                        oldText
                      )}
                    </div>

                    <div
                      className={`whitespace-pre-wrap p-3 text-xs leading-relaxed ${
                        entry.status === 'added'
                          ? 'bg-emerald-50/70 text-emerald-950'
                          : entry.status === 'modified'
                          ? 'bg-emerald-50/30 text-slate-800'
                          : 'bg-white text-slate-500'
                      } ${pick === 'new' && entry.status !== 'unchanged' ? 'ring-2 ring-inset ring-emerald-400/50' : ''}`}
                    >
                      {entry.status === 'removed' ? (
                        <span className="italic text-slate-400">(gelöscht)</span>
                      ) : diff ? (
                        diff.newTokens.map((t, idx) => (
                          <span
                            key={idx}
                            className={
                              t.changed ? 'rounded-[2px] bg-emerald-200/80 font-medium text-emerald-950' : ''
                            }
                          >
                            {t.text}
                          </span>
                        ))
                      ) : (
                        newText
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={onRevertAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Alles rückgängig (Alt)</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Schließen
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#163D6B]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Auswahl übernehmen</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
