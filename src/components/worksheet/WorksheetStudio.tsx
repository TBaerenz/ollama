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
} from 'lucide-react';
import {
  DEFAULT_PAGE_MARGINS,
  type PageMargins,
  type WorksheetBlock,
  type WorksheetDocument,
  type WorksheetViewMode,
} from '../../types/worksheet';
import { createBlock, duplicateBlock, getBlockTypeLabel } from './defaultBlocks';
import { SortableBlock } from './SortableBlock';
import { WorksheetToolbar } from './WorksheetToolbar';
import { BlockRenderer } from './BlockRenderer';
import { isSupportedImageFile, readImageAsAttachment } from '../../services/fileParser';
import { generateId } from '../../utils/id';

interface WorksheetStudioProps {
  worksheet: WorksheetDocument;
  viewMode: WorksheetViewMode;
  onChangeViewMode: (mode: WorksheetViewMode) => void;
  onUpdateWorksheet: (updater: (ws: WorksheetDocument) => WorksheetDocument) => void;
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
}

const A4_HEIGHT_MM = 297;
const MM_TO_PX = 96 / 25.4;
const ROW_GAP_PX = 16; // matches gap-y-4

const BLOCK_MENU_ITEMS: { type: WorksheetBlock['type'] | 'page_break'; label?: string; icon: typeof Heading2 }[] = [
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
  /** Manual page break block that caused this page (if any), so user can delete it cleanly */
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

/** Groups blocks into visual A4 rows so side-by-side half-width blocks paginate together */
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

  for (const blk of blocks) {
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

export const WorksheetStudio: React.FC<WorksheetStudioProps> = ({
  worksheet,
  viewMode,
  onChangeViewMode,
  onUpdateWorksheet,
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
}) => {
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [editingHeader, setEditingHeader] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});
  const [headerHeightPx, setHeaderHeightPx] = useState(110);

  const imageUploadRef = useRef<HTMLInputElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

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

  // Measure live heights of header and every block (normalized against zoom scale)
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
  }, [worksheet.blocks, worksheet.font, worksheet.fontSize, viewMode, zoom, editingHeader, margins.innerMm, margins.outerMm]);

  useEffect(() => {
    const timer = window.setTimeout(measureAll, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worksheet.blocks.length]);

  const pages = useMemo(
    () => paginateBlocks(worksheet.blocks, measuredHeights, headerHeightPx, usablePageHeightPx),
    [worksheet.blocks, measuredHeights, headerHeightPx, usablePageHeightPx]
  );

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

  const handleDeleteBlock = (id: string) => {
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

  const handleAddBlock = (type: WorksheetBlock['type'] | 'page_break') => {
    setAddMenuOpen(false);
    if (type === 'image') {
      imageUploadRef.current?.click();
      return;
    }
    const newBlock: WorksheetBlock =
      type === 'page_break'
        ? { id: generateId('blk'), type: 'divider', pageBreak: true, width: 'full' }
        : createBlock(type);
    onUpdateWorksheet((ws) => ({
      ...ws,
      dateUpdated: new Date().toISOString(),
      blocks: [...ws.blocks, newBlock],
    }));
  };

  const insertImageFile = async (file: File) => {
    if (!isSupportedImageFile(file)) return;
    try {
      const att = await readImageAsAttachment(file);
      const imageBlock: WorksheetBlock = {
        id: generateId('blk'),
        type: 'image',
        src: att.dataUrl,
        alt: file.name.replace(/\.[^.]+$/, ''),
        caption: '',
        size: 75,
        alignment: 'center',
        border: true,
        width: 'full',
      };
      onUpdateWorksheet((ws) => ({
        ...ws,
        dateUpdated: new Date().toISOString(),
        blocks: [...ws.blocks, imageBlock],
      }));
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

  // Ordered sortable IDs exclude pageBreak markers rendered as page dividers
  const sortableIds = worksheet.blocks
    .filter((b) => !(b.type === 'divider' && b.pageBreak))
    .map((b) => b.id);

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col border-l border-[#E2E6EC] bg-[#DDE2E9]">
      <WorksheetToolbar
        worksheet={worksheet}
        viewMode={viewMode}
        onChangeViewMode={onChangeViewMode}
        onUpdateWorksheet={onUpdateWorksheet}
        zoom={zoom}
        onChangeZoom={onChangeZoom}
        showMargins={showMargins}
        onToggleMargins={onToggleMargins}
        onExportPdf={onExportPdf}
        onExportDocx={onExportDocx}
        onExportJson={onExportJson}
        onImportJson={onImportJson}
        onCloseStudio={onCloseStudio}
      />

      {/* Hidden image upload input */}
      <input
        ref={imageUploadRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void insertImageFile(f);
          e.target.value = '';
        }}
      />

      {/* Interactive multi-page A4 canvas area */}
      <div
        ref={scrollContainerRef}
        className="no-print relative flex-1 overflow-auto p-6 sm:p-8"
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
            imgFiles.forEach((f) => void insertImageFile(f));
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
                      {/* Optional margin guide overlay */}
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

                      {/* Mirror gutter subtle tint when enabled */}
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

                      <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                        {page.blocks.length === 0 ? (
                          <div className="col-span-2 rounded-lg border border-dashed border-slate-200 py-10 text-center font-sans text-xs text-slate-400">
                            Leere Seite — füge unten Bausteine hinzu oder ziehe einen Block hierher.
                          </div>
                        ) : (
                          page.blocks.map((block) => (
                            <SortableBlock
                              key={block.id}
                              block={block}
                              mode={viewMode}
                              zoom={zoom}
                              onChange={handleUpdateBlock}
                              onDuplicate={handleDuplicateBlock}
                              onDelete={handleDeleteBlock}
                              onToggleWidth={handleToggleWidth}
                              onReviseWithAI={onReviseBlockWithAI}
                            />
                          ))
                        )}
                      </div>

                      {/* Add block menu at bottom of final page */}
                      {isLast && (
                        <div className="relative mt-8 flex justify-center border-t border-dashed border-slate-200 pt-5 font-sans">
                          <button
                            type="button"
                            onClick={() => setAddMenuOpen((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-[#1D4E89] hover:text-[#1D4E89]"
                          >
                            <Plus className="h-4 w-4" />
                            <span>Baustein hinzufügen</span>
                          </button>

                          {addMenuOpen && (
                            <div className="absolute bottom-full z-30 mb-2 grid w-72 grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                              {BLOCK_MENU_ITEMS.map(({ type, label, icon: Icon }) => (
                                <button
                                  key={type}
                                  type="button"
                                  onClick={() => handleAddBlock(type)}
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

      {/* Dedicated clean multi-page A4 print container (matches editor pagination & mirror margins 1:1) */}
      <div
        className={`print-only-container hidden ${fontClass}`}
        style={{ fontSize: `${worksheet.fontSize ?? 11}pt` }}
      >
        {pages.map((page) => {
          const pad = getPagePadding(page.pageNumber, margins);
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
              <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                {page.blocks.map((block) => (
                  <div
                    key={block.id}
                    className={`worksheet-block ${
                      block.width === 'half' && block.type !== 'divider' ? 'col-span-1' : 'col-span-2'
                    }`}
                    style={
                      block.minHeightPx &&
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
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
