import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  AlignLeft,
  ArrowLeftRight,
  GitCompare,
  Heading2,
  Image as ImageIcon,
  Info,
  ListChecks,
  Minus,
  PenLine,
  Plus,
  SeparatorHorizontal,
  Table2,
  TextCursorInput,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  DEFAULT_PAGE_MARGINS,
  type ImageBlock,
  type PageMargins,
  type WorksheetBlock,
  type WorksheetDocument,
  type WorksheetViewMode,
} from '../../types/worksheet';
import { createBlock, duplicateBlock, getBlockTypeLabel } from './defaultBlocks';
import { SortableBlock } from './SortableBlock';
import { WorksheetToolbar, type FormatAction } from './WorksheetToolbar';
import { BlockRenderer, type ActiveInputSetter } from './BlockRenderer';
import { isSupportedImageFile, readImageAsAttachment } from '../../services/fileParser';
import { generateId } from '../../utils/id';
import {
  insertAtCursor,
  stripInlineFormatting,
  toggleLineListPrefix,
  wrapInputSelection,
} from '../../utils/inlineFormat';

interface WorksheetStudioProps {
  worksheet: WorksheetDocument;
  viewMode: WorksheetViewMode;
  onChangeViewMode: (mode: WorksheetViewMode) => void;
  onUpdateWorksheet: (
    updater: (ws: WorksheetDocument) => WorksheetDocument,
    options?: { skipHistory?: boolean }
  ) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onChangeZoom: (zoom: number) => void;
  showMargins: boolean;
  onToggleMargins: () => void;
  onExportPdf: () => void;
  onExportDocx: () => Promise<void>;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onCloseStudio: () => void;
  onReviseBlockWithAI: (block: WorksheetBlock) => void;
  /** Optional pending AI change banner right after an AI update */
  recentAiChange?: {
    messageId: string;
    label: string;
    onOpenDiff: () => void;
    onUndoAi: () => void;
    onDismiss: () => void;
  } | null;
}

const A4_HEIGHT_MM = 297;
const MM_TO_PX = 96 / 25.4;
const ROW_GAP_PX = 16;

const BLOCK_MENU_ITEMS: {
  type: WorksheetBlock['type'] | 'page_break';
  label?: string;
  icon: typeof Heading2;
}[] = [
  { type: 'heading', icon: Heading2 },
  { type: 'info_box', icon: Info },
  { type: 'text', icon: AlignLeft },
  { type: 'fill_in_the_blank', icon: TextCursorInput },
  { type: 'multiple_choice', icon: ListChecks },
  { type: 'matching', icon: ArrowLeftRight },
  { type: 'writing_lines', icon: PenLine },
  { type: 'table', icon: Table2 },
  { type: 'image', icon: ImageIcon },
  { type: 'divider', icon: Minus },
  { type: 'page_break', label: 'Seitenumbruch', icon: SeparatorHorizontal },
];

interface PageGroup {
  pageNumber: number;
  breakBlockId?: string;
  blocks: WorksheetBlock[];
}

function getPagePadding(pageNumber: number, margins: PageMargins) {
  const isEven = pageNumber % 2 === 0;
  const leftMm = margins.mirrorMargins && isEven ? margins.outerMm : margins.innerMm;
  const rightMm = margins.mirrorMargins && isEven ? margins.innerMm : margins.outerMm;
  return {
    topMm: margins.topMm,
    bottomMm: margins.bottomMm,
    leftMm,
    rightMm,
    gutterSide: margins.mirrorMargins ? (isEven ? 'rechts' : 'links') : null,
  };
}

function isFloatedImage(block: WorksheetBlock): boolean {
  return (
    block.type === 'image' &&
    ((block as ImageBlock).wrapMode === 'float-left' ||
      (block as ImageBlock).wrapMode === 'float-right')
  );
}

/** Groups blocks into visual A4 pages, keeping floated images with their wrapped text */
function paginateBlocks(
  blocks: WorksheetBlock[],
  measuredHeights: Record<string, number>,
  headerHeightPx: number,
  usablePageHeightPx: number
): PageGroup[] {
  const pages: PageGroup[] = [{ pageNumber: 1, blocks: [] }];
  let currentHeight = headerHeightPx;
  let pendingHalf: WorksheetBlock | null = null;

  const getHeight = (blk: WorksheetBlock) => measuredHeights[blk.id] ?? 64;

  const flushPendingHalf = () => {
    if (!pendingHalf) return;
    const h = getHeight(pendingHalf);
    const activePage = pages[pages.length - 1];
    const gap = activePage.blocks.length > 0 ? ROW_GAP_PX : 0;
    if (activePage.blocks.length > 0 && currentHeight + gap + h > usablePageHeightPx) {
      pages.push({ pageNumber: pages.length + 1, blocks: [pendingHalf] });
      currentHeight = h;
    } else {
      activePage.blocks.push(pendingHalf);
      currentHeight += gap + h;
    }
    pendingHalf = null;
  };

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];

    if (blk.type === 'divider' && blk.pageBreak) {
      flushPendingHalf();
      pages.push({
        pageNumber: pages.length + 1,
        breakBlockId: blk.id,
        blocks: [],
      });
      currentHeight = 0;
      continue;
    }

    if (isFloatedImage(blk)) {
      flushPendingHalf();
      const activePage = pages[pages.length - 1];
      const h = getHeight(blk);
      if (activePage.blocks.length > 0 && currentHeight + h > usablePageHeightPx) {
        pages.push({ pageNumber: pages.length + 1, blocks: [blk] });
        currentHeight = Math.round(h * 0.4); // floated image shares vertical space with following block
      } else {
        activePage.blocks.push(blk);
        // Reserve modest vertical credit so following wrapped text stays on same page
        currentHeight += Math.round(h * 0.25);
      }
      continue;
    }

    if (blk.width === 'half' && blk.type !== 'divider') {
      if (!pendingHalf) {
        pendingHalf = blk;
      } else {
        const pairHeight = Math.max(getHeight(pendingHalf), getHeight(blk));
        const activePage = pages[pages.length - 1];
        const gap = activePage.blocks.length > 0 ? ROW_GAP_PX : 0;
        if (activePage.blocks.length > 0 && currentHeight + gap + pairHeight > usablePageHeightPx) {
          pages.push({ pageNumber: pages.length + 1, blocks: [pendingHalf, blk] });
          currentHeight = pairHeight;
        } else {
          activePage.blocks.push(pendingHalf, blk);
          currentHeight += gap + pairHeight;
        }
        pendingHalf = null;
      }
      continue;
    }

    flushPendingHalf();
    const h = getHeight(blk);
    const activePage = pages[pages.length - 1];
    const gap = activePage.blocks.length > 0 ? ROW_GAP_PX : 0;
    if (activePage.blocks.length > 0 && currentHeight + gap + h > usablePageHeightPx) {
      pages.push({ pageNumber: pages.length + 1, blocks: [blk] });
      currentHeight = h;
    } else {
      activePage.blocks.push(blk);
      currentHeight += gap + h;
    }
  }

  flushPendingHalf();
  return pages;
}

/** Counts words across all blocks for the subtle status readout */
function countWorksheetWords(ws: WorksheetDocument): number {
  const parts: string[] = [ws.title];
  for (const b of ws.blocks) {
    if (b.type === 'heading') parts.push(b.text);
    else if (b.type === 'info_box') parts.push(b.title, b.content);
    else if (b.type === 'text') parts.push(b.content);
    else if (b.type === 'fill_in_the_blank') parts.push(b.instruction ?? '', b.text);
    else if (b.type === 'multiple_choice')
      parts.push(b.question, ...b.options.map((o) => o.text));
    else if (b.type === 'matching')
      parts.push(b.instruction ?? '', ...b.pairs.flatMap((p) => [p.left, p.right]));
    else if (b.type === 'writing_lines') parts.push(b.instruction, b.sampleSolution ?? '');
    else if (b.type === 'table') parts.push(...b.rows.flat());
    else if (b.type === 'image') parts.push(b.caption ?? '');
  }
  const joined = stripInlineFormatting(parts.join(' ')).replace(/\[\[|\]\]/g, ' ');
  return joined.trim() ? joined.trim().split(/\s+/).length : 0;
}

/** Replaces search occurrences across all text fields of a worksheet */
function replaceInWorksheet(
  ws: WorksheetDocument,
  search: string,
  replacement: string,
  caseSensitive: boolean
): { next: WorksheetDocument; count: number } {
  if (!search) return { next: ws, count: 0 };
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
  let count = 0;

  const rep = (str: string) =>
    str.replace(regex, () => {
      count++;
      return replacement;
    });

  const blocks: WorksheetBlock[] = ws.blocks.map((b) => {
    switch (b.type) {
      case 'heading':
        return { ...b, text: rep(b.text) };
      case 'info_box':
        return { ...b, title: rep(b.title), content: rep(b.content) };
      case 'text':
        return { ...b, content: rep(b.content) };
      case 'fill_in_the_blank':
        return {
          ...b,
          instruction: b.instruction ? rep(b.instruction) : b.instruction,
          text: rep(b.text),
        };
      case 'multiple_choice':
        return {
          ...b,
          question: rep(b.question),
          options: b.options.map((o) => ({ ...o, text: rep(o.text) })),
        };
      case 'matching':
        return {
          ...b,
          instruction: b.instruction ? rep(b.instruction) : b.instruction,
          pairs: b.pairs.map((p) => ({ ...p, left: rep(p.left), right: rep(p.right) })),
        };
      case 'writing_lines':
        return {
          ...b,
          instruction: rep(b.instruction),
          sampleSolution: b.sampleSolution ? rep(b.sampleSolution) : b.sampleSolution,
        };
      case 'table':
        return { ...b, rows: b.rows.map((r) => r.map((c) => rep(c))) };
      case 'image':
        return { ...b, caption: b.caption ? rep(b.caption) : b.caption };
      default:
        return b;
    }
  });

  return {
    next: { ...ws, title: rep(ws.title), dateUpdated: new Date().toISOString(), blocks },
    count,
  };
}

/** Groups consecutive half-width blocks into 2-column rows while keeping floated images in normal block flow for true wrapping */
type FlowChunk =
  | { kind: 'single'; block: WorksheetBlock; globalIndex: number }
  | { kind: 'pair'; left: WorksheetBlock; right: WorksheetBlock; leftIndex: number; rightIndex: number };

function buildFlowChunks(pageBlocks: WorksheetBlock[], blockIndexMap: Map<string, number>): FlowChunk[] {
  const chunks: FlowChunk[] = [];
  let i = 0;
  while (i < pageBlocks.length) {
    const cur = pageBlocks[i];
    const next = pageBlocks[i + 1];
    if (
      cur.width === 'half' &&
      cur.type !== 'divider' &&
      !isFloatedImage(cur) &&
      next &&
      next.width === 'half' &&
      next.type !== 'divider' &&
      !isFloatedImage(next)
    ) {
      chunks.push({
        kind: 'pair',
        left: cur,
        right: next,
        leftIndex: blockIndexMap.get(cur.id) ?? 0,
        rightIndex: blockIndexMap.get(next.id) ?? 0,
      });
      i += 2;
      continue;
    }
    chunks.push({
      kind: 'single',
      block: cur,
      globalIndex: blockIndexMap.get(cur.id) ?? 0,
    });
    i++;
  }
  return chunks;
}

const InsertBetweenLine: React.FC<{
  open: boolean;
  onToggle: () => void;
  onInsert: (type: WorksheetBlock['type'] | 'page_break') => void;
}> = ({ open, onToggle, onInsert }) => (
  <div className="no-print group/ins relative clear-both flex h-3 items-center justify-center">
    <div
      className={`h-px w-full transition-colors ${
        open ? 'bg-[#1D4E89]/60' : 'bg-transparent group-hover/ins:bg-[#1D4E89]/35'
      }`}
    />
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      title="Hier ein Element einfügen"
      className={`absolute flex h-5 w-5 items-center justify-center rounded-full border shadow-2xs transition-all ${
        open
          ? 'scale-100 border-[#1D4E89] bg-[#1D4E89] text-white opacity-100'
          : 'scale-90 border-slate-300 bg-white text-[#1D4E89] opacity-0 group-hover/ins:scale-100 group-hover/ins:opacity-100 hover:border-[#1D4E89] hover:bg-[#1D4E89] hover:text-white'
      }`}
    >
      <Plus className="h-3 w-3" />
    </button>

    {open && (
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute top-full z-40 mt-1 grid w-72 grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-2 font-sans shadow-xl"
      >
        {BLOCK_MENU_ITEMS.map(({ type, label, icon: Icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => onInsert(type)}
            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-[#1D4E89]/10 hover:text-[#1D4E89]"
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {label ?? getBlockTypeLabel(type as WorksheetBlock['type'])}
            </span>
          </button>
        ))}
      </div>
    )}
  </div>
);

export const WorksheetStudio: React.FC<WorksheetStudioProps> = ({
  worksheet,
  viewMode,
  onChangeViewMode,
  onUpdateWorksheet,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onChangeZoom,
  showMargins,
  onToggleMargins,
  onExportPdf,
  onExportDocx,
  onExportJson,
  onImportJson,
  onCloseStudio,
  onReviseBlockWithAI,
  recentAiChange,
}) => {
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [openInsertIndex, setOpenInsertIndex] = useState<number | null>(null);
  const [editingHeader, setEditingHeader] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});
  const [headerHeightPx, setHeaderHeightPx] = useState(110);

  const imageUploadRef = useRef<HTMLInputElement>(null);
  const pendingImageInsertIndexRef = useRef<number | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  const activeInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const activeInputSetterRef = useRef<ActiveInputSetter | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const margins: PageMargins = worksheet.pageMargins ?? DEFAULT_PAGE_MARGINS;
  const usablePageHeightPx = Math.max(
    400,
    (A4_HEIGHT_MM - margins.topMm - margins.bottomMm) * MM_TO_PX - 12
  );

  const fontClass =
    worksheet.font === 'serif'
      ? 'worksheet-font-serif'
      : worksheet.font === 'primary'
      ? 'worksheet-font-primary'
      : 'worksheet-font-sans';

  const selectedBlock = useMemo(
    () => worksheet.blocks.find((b) => b.id === selectedBlockId) ?? null,
    [worksheet.blocks, selectedBlockId]
  );

  const wordCount = useMemo(() => countWorksheetWords(worksheet), [worksheet]);

  const blockIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    worksheet.blocks.forEach((b, idx) => map.set(b.id, idx));
    return map;
  }, [worksheet.blocks]);

  // Keyboard shortcuts for Undo / Redo / Find inside Studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!sectionRef.current?.contains(document.activeElement) && document.activeElement !== document.body) {
        return;
      }
      const isMod = e.metaKey || e.ctrlKey;
      const inTextInput =
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement;

      if (isMod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      } else if (isMod && e.key.toLowerCase() === 'z' && !inTextInput) {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
      } else if (isMod && e.key.toLowerCase() === 'y' && !inTextInput) {
        e.preventDefault();
        onRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onUndo, onRedo]);

  // Close insert popovers on outside click
  useEffect(() => {
    if (openInsertIndex === null && !addMenuOpen) return;
    const close = () => {
      setOpenInsertIndex(null);
      setAddMenuOpen(false);
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openInsertIndex, addMenuOpen]);

  // Measure live heights of header and every block
  const measureAll = () => {
    const scale = Math.max(0.5, zoom / 100);
    const root = scrollContainerRef.current;
    if (!root) return;

    if (headerRef.current) {
      const h = Math.round(headerRef.current.getBoundingClientRect().height / scale) + 20;
      setHeaderHeightPx((prev) => (Math.abs(prev - h) > 2 ? h : prev));
    }

    const nodes = root.querySelectorAll<HTMLElement>('[data-block-id]');
    const next: Record<string, number> = {};
    let changed = false;
    nodes.forEach((node) => {
      const id = node.dataset.blockId;
      if (!id) return;
      const h = Math.round(node.getBoundingClientRect().height / scale);
      next[id] = h;
      if (Math.abs((measuredHeights[id] ?? 0) - h) > 2) changed = true;
    });
    if (changed || Object.keys(next).length !== Object.keys(measuredHeights).length) {
      setMeasuredHeights(next);
    }
  };

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(measureAll);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    worksheet.blocks,
    worksheet.font,
    worksheet.fontSize,
    viewMode,
    zoom,
    editingHeader,
    margins.innerMm,
    margins.outerMm,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(measureAll, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worksheet.blocks.length]);

  const pages = useMemo(
    () => paginateBlocks(worksheet.blocks, measuredHeights, headerHeightPx, usablePageHeightPx),
    [worksheet.blocks, measuredHeights, headerHeightPx, usablePageHeightPx]
  );

  const handleRegisterInput = (
    el: HTMLInputElement | HTMLTextAreaElement | null,
    setter: ActiveInputSetter | null
  ) => {
    activeInputRef.current = el;
    activeInputSetterRef.current = setter;
  };

  const applyToActiveInput = (
    fn: (el: HTMLInputElement | HTMLTextAreaElement) => {
      nextValue: string;
      selStart: number;
      selEnd: number;
    }
  ): boolean => {
    const el = activeInputRef.current;
    const setter = activeInputSetterRef.current;
    if (!el || !setter || !document.body.contains(el)) return false;
    const { nextValue, selStart, selEnd } = fn(el);
    setter(nextValue, selStart, selEnd);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
    return true;
  };

  const handleFormatAction = (action: FormatAction) => {
    if (action.type === 'inline') {
      const pair: Record<typeof action.format, [string, string, string]> = {
        bold: ['**', '**', 'fett'],
        italic: ['*', '*', 'kursiv'],
        underline: ['__', '__', 'unterstrichen'],
        strike: ['~~', '~~', 'durchgestrichen'],
        sup: ['^^', '^^', '2'],
        sub: ['~', '~', '2'],
      };
      const [pre, suf, ph] = pair[action.format];
      if (applyToActiveInput((el) => wrapInputSelection(el, pre, suf, ph))) return;

      // Fallback when no text box is actively focused: wrap whole active text/heading content
      if (selectedBlock && (selectedBlock.type === 'text' || selectedBlock.type === 'heading')) {
        handleUpdateBlock(
          selectedBlock.type === 'text'
            ? { ...selectedBlock, content: `${pre}${selectedBlock.content}${suf}` }
            : { ...selectedBlock, text: `${pre}${selectedBlock.text}${suf}` }
        );
      }
      return;
    }

    if (action.type === 'color') {
      if (
        applyToActiveInput((el) =>
          wrapInputSelection(el, `{color:${action.color}|`, '}', 'Text')
        )
      ) {
        return;
      }
      if (selectedBlock) {
        handleUpdateBlock({ ...selectedBlock, textColor: action.color });
      }
      return;
    }

    if (action.type === 'highlight') {
      if (!action.color) {
        if (selectedBlock) {
          handleUpdateBlock({ ...selectedBlock, bgColor: undefined });
        }
        return;
      }
      if (
        applyToActiveInput((el) =>
          wrapInputSelection(el, `{hl:${action.color}|`, '}', 'Text')
        )
      ) {
        return;
      }
      if (selectedBlock) {
        handleUpdateBlock({ ...selectedBlock, bgColor: action.color });
      }
      return;
    }

    if (action.type === 'clearFormat') {
      if (
        applyToActiveInput((el) => {
          const nextValue = stripInlineFormatting(el.value);
          return { nextValue, selStart: 0, selEnd: nextValue.length };
        })
      ) {
        return;
      }
      if (selectedBlock) {
        const cleared: WorksheetBlock = {
          ...selectedBlock,
          textAlign: undefined,
          verticalAlign: undefined,
          lineSpacing: undefined,
          textColor: undefined,
          bgColor: undefined,
          fontSizePx: undefined,
        };
        if (cleared.type === 'text') cleared.content = stripInlineFormatting(cleared.content);
        if (cleared.type === 'heading') cleared.text = stripInlineFormatting(cleared.text);
        if (cleared.type === 'info_box') cleared.content = stripInlineFormatting(cleared.content);
        handleUpdateBlock(cleared);
      }
      return;
    }

    if (action.type === 'list') {
      applyToActiveInput((el) => toggleLineListPrefix(el, action.kind));
      return;
    }

    if (action.type === 'symbol') {
      applyToActiveInput((el) => insertAtCursor(el, action.symbol));
      return;
    }

    if (action.type === 'align' && selectedBlock) {
      handleUpdateBlock({ ...selectedBlock, textAlign: action.align });
      return;
    }

    if (action.type === 'valign' && selectedBlock) {
      handleUpdateBlock({ ...selectedBlock, verticalAlign: action.valign });
      return;
    }

    if (action.type === 'lineSpacing' && selectedBlock) {
      handleUpdateBlock({ ...selectedBlock, lineSpacing: action.spacing });
      return;
    }

    if (action.type === 'blockStyle' && selectedBlock) {
      const currentText =
        selectedBlock.type === 'heading'
          ? selectedBlock.text
          : selectedBlock.type === 'text'
          ? selectedBlock.content
          : selectedBlock.type === 'info_box'
          ? selectedBlock.content
          : '';
      if (action.style === 'text') {
        handleUpdateBlock({
          id: selectedBlock.id,
          width: selectedBlock.width,
          type: 'text',
          content: currentText,
        });
      } else if (action.style === 'info_box') {
        handleUpdateBlock({
          id: selectedBlock.id,
          width: selectedBlock.width,
          type: 'info_box',
          variant: 'regel',
          title: 'Merksatz',
          content: currentText,
        });
      } else {
        const level = action.style === 'h1' ? 1 : action.style === 'h3' ? 3 : 2;
        handleUpdateBlock({
          id: selectedBlock.id,
          width: selectedBlock.width,
          type: 'heading',
          level,
          text: currentText || 'Überschrift',
          badge: selectedBlock.type === 'heading' ? selectedBlock.badge : undefined,
        });
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onUpdateWorksheet((ws) => {
      const oldIndex = ws.blocks.findIndex((b) => b.id === active.id);
      const newIndex = ws.blocks.findIndex((b) => b.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return ws;
      return {
        ...ws,
        dateUpdated: new Date().toISOString(),
        blocks: arrayMove(ws.blocks, oldIndex, newIndex),
      };
    });
  };

  const handleUpdateBlock = (updated: WorksheetBlock) => {
    onUpdateWorksheet((ws) => ({
      ...ws,
      dateUpdated: new Date().toISOString(),
      blocks: ws.blocks.map((b) => (b.id === updated.id ? updated : b)),
    }));
  };

  const handleUpdateSelectedBlock = (patch: Partial<WorksheetBlock>) => {
    if (!selectedBlock) return;
    handleUpdateBlock({ ...selectedBlock, ...patch } as WorksheetBlock);
  };

  const handleDeleteBlock = (id: string) => {
    if (selectedBlockId === id) setSelectedBlockId(null);
    onUpdateWorksheet((ws) => ({
      ...ws,
      dateUpdated: new Date().toISOString(),
      blocks: ws.blocks.filter((b) => b.id !== id),
    }));
  };

  const handleDuplicateBlock = (id: string) => {
    onUpdateWorksheet((ws) => {
      const idx = ws.blocks.findIndex((b) => b.id === id);
      if (idx === -1) return ws;
      const next = [...ws.blocks];
      next.splice(idx + 1, 0, duplicateBlock(ws.blocks[idx]));
      return { ...ws, dateUpdated: new Date().toISOString(), blocks: next };
    });
  };

  const handleToggleWidth = (id: string) => {
    onUpdateWorksheet((ws) => ({
      ...ws,
      dateUpdated: new Date().toISOString(),
      blocks: ws.blocks.map((b) =>
        b.id === id ? { ...b, width: b.width === 'half' ? 'full' : 'half' } : b
      ),
    }));
  };

  const handleInsertBlockAt = (
    type: WorksheetBlock['type'] | 'page_break',
    insertIndex: number | null
  ) => {
    setAddMenuOpen(false);
    setOpenInsertIndex(null);

    if (type === 'image') {
      pendingImageInsertIndexRef.current = insertIndex;
      imageUploadRef.current?.click();
      return;
    }

    const newBlock: WorksheetBlock =
      type === 'page_break'
        ? { id: generateId('blk'), type: 'divider', pageBreak: true, width: 'full' }
        : createBlock(type);

    onUpdateWorksheet((ws) => {
      const next = [...ws.blocks];
      if (insertIndex === null || insertIndex < 0 || insertIndex > next.length) {
        next.push(newBlock);
      } else {
        next.splice(insertIndex, 0, newBlock);
      }
      return { ...ws, dateUpdated: new Date().toISOString(), blocks: next };
    });
    setSelectedBlockId(newBlock.id);
  };

  const insertImageFile = async (file: File, atIndex: number | null = null) => {
    if (!isSupportedImageFile(file)) return;
    try {
      const att = await readImageAsAttachment(file);
      const imageBlock: WorksheetBlock = {
        id: generateId('blk'),
        type: 'image',
        src: att.dataUrl,
        alt: file.name.replace(/\.[^.]+$/, ''),
        caption: '',
        size: 50,
        alignment: 'center',
        wrapMode: 'block',
        border: true,
        width: 'full',
      };
      onUpdateWorksheet((ws) => {
        const next = [...ws.blocks];
        if (atIndex === null || atIndex < 0 || atIndex > next.length) {
          next.push(imageBlock);
        } else {
          next.splice(atIndex, 0, imageBlock);
        }
        return { ...ws, dateUpdated: new Date().toISOString(), blocks: next };
      });
      setSelectedBlockId(imageBlock.id);
    } catch {
      // ignore invalid image
    }
  };

  const hs = worksheet.headerStyle;

  const renderHeaderContent = (isPrint: boolean) => (
    <div ref={isPrint ? undefined : headerRef} className="mb-5 border-b-2 border-[#18202C] pb-3">
      {!isPrint && editingHeader ? (
        <div className="space-y-2 rounded-lg border border-[#1D4E89]/40 bg-slate-50 p-3 font-sans text-xs">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={worksheet.subject}
              onChange={(e) =>
                onUpdateWorksheet((ws) => ({ ...ws, subject: e.target.value }))
              }
              placeholder="Fach (z. B. Biologie)"
              className="rounded border border-slate-300 bg-white px-2 py-1"
            />
            <input
              type="text"
              value={worksheet.gradeLevel}
              onChange={(e) =>
                onUpdateWorksheet((ws) => ({ ...ws, gradeLevel: e.target.value }))
              }
              placeholder="Klasse (z. B. Klasse 7)"
              className="rounded border border-slate-300 bg-white px-2 py-1"
            />
          </div>
          <input
            type="text"
            value={worksheet.title}
            onChange={(e) =>
              onUpdateWorksheet((ws) => ({ ...ws, title: e.target.value }))
            }
            placeholder="Titel des Arbeitsblatts"
            className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold"
          />
          <div className="flex flex-wrap items-center gap-3 pt-1 text-slate-700">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={hs.showName}
                onChange={(e) =>
                  onUpdateWorksheet((ws) => ({
                    ...ws,
                    headerStyle: { ...ws.headerStyle, showName: e.target.checked },
                  }))
                }
              />
              <span>Name</span>
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={hs.showClass}
                onChange={(e) =>
                  onUpdateWorksheet((ws) => ({
                    ...ws,
                    headerStyle: { ...ws.headerStyle, showClass: e.target.checked },
                  }))
                }
              />
              <span>Klasse</span>
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={hs.showDate}
                onChange={(e) =>
                  onUpdateWorksheet((ws) => ({
                    ...ws,
                    headerStyle: { ...ws.headerStyle, showDate: e.target.checked },
                  }))
                }
              />
              <span>Datum</span>
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={hs.showScore}
                onChange={(e) =>
                  onUpdateWorksheet((ws) => ({
                    ...ws,
                    headerStyle: { ...ws.headerStyle, showScore: e.target.checked },
                  }))
                }
              />
              <span>Punkte</span>
            </label>
            {hs.showScore && (
              <input
                type="number"
                min={1}
                max={200}
                value={hs.maxScore ?? ''}
                onChange={(e) =>
                  onUpdateWorksheet((ws) => ({
                    ...ws,
                    headerStyle: {
                      ...ws.headerStyle,
                      maxScore: e.target.value ? Number(e.target.value) : undefined,
                    },
                  }))
                }
                placeholder="Max."
                className="w-16 rounded border border-slate-300 bg-white px-2 py-0.5 tabular-nums"
              />
            )}
            <button
              type="button"
              onClick={() => setEditingHeader(false)}
              className="ml-auto rounded bg-[#1D4E89] px-2.5 py-1 font-medium text-white"
            >
              Fertig
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={() => !isPrint && setEditingHeader(true)}
          className={!isPrint ? 'cursor-text rounded p-1 -m-1 transition-colors hover:bg-slate-50' : ''}
          title={!isPrint ? 'Klicken zum Bearbeiten von Titel & Kopfzeile' : undefined}
        >
          <div className="mb-1 flex flex-wrap items-center gap-2 text-[0.78em] font-semibold tracking-wide text-slate-500">
            {worksheet.subject && <span>{worksheet.subject}</span>}
            {worksheet.subject && worksheet.gradeLevel && <span aria-hidden="true">·</span>}
            {worksheet.gradeLevel && <span>{worksheet.gradeLevel}</span>}
            {viewMode === 'solution' && (
              <>
                {(worksheet.subject || worksheet.gradeLevel) && <span aria-hidden="true">·</span>}
                <span className="text-[#0F766E]">LÖSUNGSBLATT</span>
              </>
            )}
          </div>
          <h1 className="text-[1.75em] font-bold leading-tight tracking-tight text-[#18202C]">
            {worksheet.title || 'Arbeitsblatt'}
          </h1>

          {(hs.showName || hs.showClass || hs.showDate || hs.showScore) && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[0.84em] text-slate-700">
              {hs.showName && (
                <div className="flex min-w-[40%] items-end gap-1.5">
                  <span className="font-semibold">Name:</span>
                  <span className="flex-1 border-b border-slate-500">&nbsp;</span>
                </div>
              )}
              {hs.showClass && (
                <div className="flex items-end gap-1.5">
                  <span className="font-semibold">Klasse:</span>
                  <span className="w-16 border-b border-slate-500">&nbsp;</span>
                </div>
              )}
              {hs.showDate && (
                <div className="flex items-end gap-1.5">
                  <span className="font-semibold">Datum:</span>
                  <span className="w-24 border-b border-slate-500">&nbsp;</span>
                </div>
              )}
              {hs.showScore && (
                <div className="flex items-end gap-1 tabular-nums">
                  <span className="font-semibold">Punkte:</span>
                  <span>___ / {hs.maxScore ?? '___'}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const sortableIds = worksheet.blocks
    .filter((b) => !(b.type === 'divider' && b.pageBreak))
    .map((b) => b.id);

  return (
    <section
      ref={sectionRef}
      className="flex h-full min-w-0 flex-1 flex-col border-l border-[#E2E6EC] bg-[#DDE2E9]"
      onClick={() => {
        // clicking outer canvas clears image/block selection only if user clicked directly on backdrop
      }}
    >
      <WorksheetToolbar
        worksheet={worksheet}
        viewMode={viewMode}
        onChangeViewMode={onChangeViewMode}
        onUpdateWorksheet={onUpdateWorksheet}
        selectedBlock={selectedBlock}
        onFormatAction={handleFormatAction}
        onUpdateSelectedBlock={handleUpdateSelectedBlock}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        zoom={zoom}
        onChangeZoom={onChangeZoom}
        showMargins={showMargins}
        onToggleMargins={onToggleMargins}
        pageCount={pages.length}
        wordCount={wordCount}
        findOpen={findOpen}
        onToggleFind={() => setFindOpen((prev) => !prev)}
        onReplaceAll={(search, replace, caseSensitive) => {
          let replacedCount = 0;
          onUpdateWorksheet((ws) => {
            const res = replaceInWorksheet(ws, search, replace, caseSensitive);
            replacedCount = res.count;
            return res.count > 0 ? res.next : ws;
          });
          return replacedCount;
        }}
        onExportPdf={onExportPdf}
        onExportDocx={onExportDocx}
        onExportJson={onExportJson}
        onImportJson={onImportJson}
        onCloseStudio={onCloseStudio}
      />

      {/* Non-intrusive banner right after an AI update */}
      {recentAiChange && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#0F766E]/25 bg-[#ECFDF5] px-3 py-1.5 text-xs text-[#065F46]">
          <span className="font-medium">{recentAiChange.label}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={recentAiChange.onOpenDiff}
              className="inline-flex items-center gap-1 rounded border border-[#0F766E]/40 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0F766E] hover:bg-[#0F766E]/10"
            >
              <GitCompare className="h-3 w-3" />
              <span>Diff vergleichen</span>
            </button>
            <button
              type="button"
              onClick={recentAiChange.onUndoAi}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-red-400 hover:text-red-700"
            >
              <Undo2 className="h-3 w-3" />
              <span>Rückgängig</span>
            </button>
            <button
              type="button"
              onClick={recentAiChange.onDismiss}
              title="Hinweis schließen"
              className="rounded p-0.5 text-slate-500 hover:bg-white hover:text-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Hidden image upload input */}
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const atIdx = pendingImageInsertIndexRef.current;
          pendingImageInsertIndexRef.current = null;
          if (f) void insertImageFile(f, atIdx);
          e.target.value = '';
        }}
      />

      {/* Interactive multi-page A4 canvas area */}
      <div
        ref={scrollContainerRef}
        className="no-print relative flex-1 overflow-auto p-6 sm:p-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setSelectedBlockId(null);
          }
        }}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault();
            setIsDraggingImage(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDraggingImage(false);
          }
        }}
        onDrop={(e) => {
          const files = Array.from(e.dataTransfer.files);
          const imgFiles = files.filter(isSupportedImageFile);
          if (imgFiles.length > 0) {
            e.preventDefault();
            setIsDraggingImage(false);
            imgFiles.forEach((f) => void insertImageFile(f, null));
          } else {
            setIsDraggingImage(false);
          }
        }}
      >
        {isDraggingImage && (
          <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#1D4E89]/10 backdrop-blur-[1px]">
            <div className="rounded-2xl border-2 border-dashed border-[#1D4E89] bg-white px-8 py-5 text-sm font-semibold text-[#1D4E89] shadow-lg">
              Bild hier ablegen, um es direkt ins Arbeitsblatt einzufügen
            </div>
          </div>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
            <div
              className="mx-auto flex flex-col items-center gap-6"
              style={{
                transform: `scale(${zoom / 100})`,
                transformOrigin: 'top center',
              }}
            >
              {pages.map((page, pageIdx) => {
                const pad = getPagePadding(page.pageNumber, margins);
                const isLast = pageIdx === pages.length - 1;
                const chunks = buildFlowChunks(page.blocks, blockIndexMap);

                return (
                  <div key={`page-${page.pageNumber}`} className="flex flex-col items-center">
                    {/* Visible page header label (NOT printed) */}
                    <div className="mb-1.5 flex w-[210mm] items-center justify-between px-1 font-sans text-[11px] font-medium text-slate-600">
                      <span className="tabular-nums">
                        Seite {page.pageNumber} von {pages.length}
                        {pad.gutterSide && (
                          <span className="ml-2 text-[#1D4E89]">
                            · Bundsteg {pad.gutterSide} ({margins.innerMm} mm)
                          </span>
                        )}
                      </span>
                      {page.breakBlockId ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteBlock(page.breakBlockId!)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Manuellen Umbruch entfernen</span>
                        </button>
                      ) : (
                        page.pageNumber > 1 && (
                          <span className="text-[10px] text-slate-400">
                            Automatischer Seitenumbruch
                          </span>
                        )
                      )}
                    </div>

                    {/* Discrete A4 page card */}
                    <div
                      onClick={(e) => {
                        if (e.target === e.currentTarget) {
                          setSelectedBlockId(null);
                        }
                      }}
                      className={`relative box-border bg-white text-[#18202C] shadow-lg ring-1 ring-slate-300/80 ${fontClass}`}
                      style={{
                        width: '210mm',
                        minHeight: '297mm',
                        paddingTop: `${pad.topMm}mm`,
                        paddingBottom: `${pad.bottomMm}mm`,
                        paddingLeft: `${pad.leftMm}mm`,
                        paddingRight: `${pad.rightMm}mm`,
                        fontSize: `${worksheet.fontSize ?? 11}pt`,
                      }}
                    >
                      {showMargins && (
                        <div
                          className="print-margin-guide pointer-events-none absolute border border-dashed border-sky-300/75"
                          style={{
                            top: `${pad.topMm}mm`,
                            bottom: `${pad.bottomMm}mm`,
                            left: `${pad.leftMm}mm`,
                            right: `${pad.rightMm}mm`,
                          }}
                        />
                      )}

                      {margins.mirrorMargins && showMargins && (
                        <div
                          className="print-margin-guide pointer-events-none absolute inset-y-0 bg-[#1D4E89]/[0.03]"
                          style={
                            pad.gutterSide === 'links'
                              ? { left: 0, width: `${pad.leftMm}mm` }
                              : { right: 0, width: `${pad.rightMm}mm` }
                          }
                        />
                      )}

                      {page.pageNumber === 1 && renderHeaderContent(false)}

                      {/* Flow-root block container enables REAL CSS float text wrapping around images! */}
                      <div className="flow-root">
                        {chunks.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center font-sans text-xs text-slate-400">
                            Leere Seite — füge unten Bausteine hinzu oder ziehe einen Block hierher.
                          </div>
                        ) : (
                          chunks.map((chunk, chunkIdx) => {
                            if (chunk.kind === 'pair') {
                              return (
                                <React.Fragment key={`pair-${chunk.left.id}`}>
                                  {chunkIdx === 0 && (
                                    <InsertBetweenLine
                                      open={openInsertIndex === chunk.leftIndex}
                                      onToggle={() =>
                                        setOpenInsertIndex((prev) =>
                                          prev === chunk.leftIndex ? null : chunk.leftIndex
                                        )
                                      }
                                      onInsert={(t) => handleInsertBlockAt(t, chunk.leftIndex)}
                                    />
                                  )}
                                  <div className="my-1 clear-both flex gap-x-5">
                                    <SortableBlock
                                      block={chunk.left}
                                      mode={viewMode}
                                      zoom={zoom}
                                      isSelected={selectedBlockId === chunk.left.id}
                                      onSelectBlock={setSelectedBlockId}
                                      onRegisterInput={handleRegisterInput}
                                      onChange={handleUpdateBlock}
                                      onDuplicate={handleDuplicateBlock}
                                      onDelete={handleDeleteBlock}
                                      onToggleWidth={handleToggleWidth}
                                      onReviseWithAI={onReviseBlockWithAI}
                                    />
                                    <SortableBlock
                                      block={chunk.right}
                                      mode={viewMode}
                                      zoom={zoom}
                                      isSelected={selectedBlockId === chunk.right.id}
                                      onSelectBlock={setSelectedBlockId}
                                      onRegisterInput={handleRegisterInput}
                                      onChange={handleUpdateBlock}
                                      onDuplicate={handleDuplicateBlock}
                                      onDelete={handleDeleteBlock}
                                      onToggleWidth={handleToggleWidth}
                                      onReviseWithAI={onReviseBlockWithAI}
                                    />
                                  </div>
                                  <InsertBetweenLine
                                    open={openInsertIndex === chunk.rightIndex + 1}
                                    onToggle={() =>
                                      setOpenInsertIndex((prev) =>
                                        prev === chunk.rightIndex + 1 ? null : chunk.rightIndex + 1
                                      )
                                    }
                                    onInsert={(t) => handleInsertBlockAt(t, chunk.rightIndex + 1)}
                                  />
                                </React.Fragment>
                              );
                            }

                            const { block, globalIndex } = chunk;
                            const floated = isFloatedImage(block);

                            return (
                              <React.Fragment key={block.id}>
                                {chunkIdx === 0 && !floated && (
                                  <InsertBetweenLine
                                    open={openInsertIndex === globalIndex}
                                    onToggle={() =>
                                      setOpenInsertIndex((prev) =>
                                        prev === globalIndex ? null : globalIndex
                                      )
                                    }
                                    onInsert={(t) => handleInsertBlockAt(t, globalIndex)}
                                  />
                                )}
                                <div className={floated ? 'contents' : 'my-1'}>
                                  <SortableBlock
                                    block={block}
                                    mode={viewMode}
                                    zoom={zoom}
                                    isSelected={selectedBlockId === block.id}
                                    onSelectBlock={setSelectedBlockId}
                                    onRegisterInput={handleRegisterInput}
                                    onChange={handleUpdateBlock}
                                    onDuplicate={handleDuplicateBlock}
                                    onDelete={handleDeleteBlock}
                                    onToggleWidth={handleToggleWidth}
                                    onReviseWithAI={onReviseBlockWithAI}
                                  />
                                </div>
                                {!floated && (
                                  <InsertBetweenLine
                                    open={openInsertIndex === globalIndex + 1}
                                    onToggle={() =>
                                      setOpenInsertIndex((prev) =>
                                        prev === globalIndex + 1 ? null : globalIndex + 1
                                      )
                                    }
                                    onInsert={(t) => handleInsertBlockAt(t, globalIndex + 1)}
                                  />
                                )}
                              </React.Fragment>
                            );
                          })
                        )}
                      </div>

                      {/* Add block menu at bottom of final page */}
                      {isLast && (
                        <div className="relative mt-6 clear-both flex justify-center border-t border-dashed border-slate-200 pt-5 font-sans">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAddMenuOpen((prev) => !prev);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-[#1D4E89] hover:text-[#1D4E89]"
                          >
                            <Plus className="h-4 w-4" />
                            <span>Baustein hinzufügen</span>
                          </button>

                          {addMenuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute bottom-full z-30 mb-2 grid w-72 grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
                            >
                              {BLOCK_MENU_ITEMS.map(({ type, label, icon: Icon }) => (
                                <button
                                  key={type}
                                  type="button"
                                  onClick={() => handleInsertBlockAt(type, null)}
                                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-[#1D4E89]/10 hover:text-[#1D4E89]"
                                >
                                  <Icon className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">
                                    {label ?? getBlockTypeLabel(type as WorksheetBlock['type'])}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      </div>

      {/* Dedicated clean multi-page A4 print container (matches editor pagination, wrapping & mirror margins 1:1) */}
      <div
        className={`print-only-container hidden ${fontClass}`}
        style={{ fontSize: `${worksheet.fontSize ?? 11}pt` }}
      >
        {pages.map((page) => {
          const pad = getPagePadding(page.pageNumber, margins);
          const chunks = buildFlowChunks(page.blocks, blockIndexMap);
          return (
            <div
              key={`print-page-${page.pageNumber}`}
              className="print-sheet"
              style={{
                paddingTop: `${pad.topMm}mm`,
                paddingBottom: `${pad.bottomMm}mm`,
                paddingLeft: `${pad.leftMm}mm`,
                paddingRight: `${pad.rightMm}mm`,
              }}
            >
              {page.pageNumber === 1 && renderHeaderContent(true)}
              <div className="flow-root">
                {chunks.map((chunk) => {
                  if (chunk.kind === 'pair') {
                    return (
                      <div key={`print-pair-${chunk.left.id}`} className="mb-4 clear-both grid grid-cols-2 gap-x-5">
                        <div className="worksheet-block">
                          <BlockRenderer
                            block={chunk.left}
                            mode={viewMode}
                            editable={false}
                            onChange={() => {}}
                          />
                        </div>
                        <div className="worksheet-block">
                          <BlockRenderer
                            block={chunk.right}
                            mode={viewMode}
                            editable={false}
                            onChange={() => {}}
                          />
                        </div>
                      </div>
                    );
                  }
                  const { block } = chunk;
                  const floated = isFloatedImage(block);
                  const wrapMode = floated ? (block as ImageBlock).wrapMode : undefined;
                  return (
                    <div
                      key={block.id}
                      className={`worksheet-block ${
                        floated
                          ? wrapMode === 'float-left'
                            ? 'mr-4 mb-2'
                            : 'ml-4 mb-2'
                          : 'mb-4'
                      }`}
                      style={
                        floated
                          ? {
                              float: wrapMode === 'float-left' ? 'left' : 'right',
                              width: `${Math.max(15, Math.min(75, (block as ImageBlock).size))}%`,
                            }
                          : block.minHeightPx &&
                            block.type !== 'writing_lines' &&
                            block.type !== 'table' &&
                            block.type !== 'image' &&
                            block.type !== 'divider'
                          ? { minHeight: `${block.minHeightPx}px` }
                          : undefined
                      }
                    >
                      <BlockRenderer
                        block={block}
                        mode={viewMode}
                        editable={false}
                        onChange={() => {}}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
