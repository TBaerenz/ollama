import React, { useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Columns2,
  Copy,
  GripVertical,
  Maximize2,
  MessageSquarePlus,
  Trash2,
} from 'lucide-react';
import type { ImageBlock, WorksheetBlock, WorksheetViewMode } from '../../types/worksheet';
import { BlockRenderer, type ActiveInputSetter } from './BlockRenderer';

interface SortableBlockProps {
  block: WorksheetBlock;
  mode: WorksheetViewMode;
  zoom: number;
  isSelected: boolean;
  onSelectBlock: (id: string) => void;
  onRegisterInput: (
    el: HTMLInputElement | HTMLTextAreaElement | null,
    setter: ActiveInputSetter | null
  ) => void;
  onChange: (updated: WorksheetBlock) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleWidth: (id: string) => void;
  onReviseWithAI: (block: WorksheetBlock) => void;
}

export const SortableBlock: React.FC<SortableBlockProps> = ({
  block,
  mode,
  zoom,
  isSelected,
  onSelectBlock,
  onRegisterInput,
  onChange,
  onDuplicate,
  onDelete,
  onToggleWidth,
  onReviseWithAI,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id });

  const [resizeHint, setResizeHint] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const isImage = block.type === 'image';
  const wrapMode = isImage ? ((block as ImageBlock).wrapMode ?? 'block') : 'block';
  const isFloated = isImage && (wrapMode === 'float-left' || wrapMode === 'float-right');
  const isHalf = !isFloated && block.width === 'half' && block.type !== 'divider';
  const isResizable = block.type !== 'divider' && block.type !== 'heading' && !isImage;

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 40 : undefined,
    ...(isFloated
      ? {
          float: wrapMode === 'float-left' ? 'left' : 'right',
          width: `${Math.max(15, Math.min(75, (block as ImageBlock).size))}%`,
        }
      : undefined),
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const startY = e.clientY;
    const scale = Math.max(0.5, zoom / 100);
    const startHeight = contentRef.current?.getBoundingClientRect().height
      ? contentRef.current.getBoundingClientRect().height / scale
      : 80;

    const initialLineCount = block.type === 'writing_lines' ? block.lineCount : 0;
    const initialCellPadY = block.type === 'table' ? (block.cellPaddingY ?? 6) : 0;
    const initialMinHeight = block.minHeightPx ?? Math.round(startHeight);

    const onMove = (moveEvent: PointerEvent) => {
      const deltaY = (moveEvent.clientY - startY) / scale;

      if (block.type === 'writing_lines') {
        const pxPerUnit = block.style === 'blank' ? 30 : block.style === 'grid' ? 21 : 28;
        const nextLines = Math.max(1, Math.min(28, Math.round(initialLineCount + deltaY / pxPerUnit)));
        if (nextLines !== block.lineCount) {
          onChange({ ...block, lineCount: nextLines });
        }
        setResizeHint(
          block.style === 'lines'
            ? `${nextLines} Zeilen`
            : block.style === 'grid'
            ? `${nextLines} Karo-Reihen`
            : `Höhe ${Math.round(nextLines * 8)} mm`
        );
      } else if (block.type === 'table') {
        const dataRowCount = Math.max(1, block.rows.length - (block.hasHeaderRow ? 1 : 0));
        const deltaPad = deltaY / (dataRowCount * 2);
        const nextPadY = Math.max(4, Math.min(44, Math.round(initialCellPadY + deltaPad)));
        onChange({ ...block, cellPaddingY: nextPadY });
        setResizeHint(`Zellenabstand ${nextPadY} px`);
      } else {
        const nextMinH = Math.max(36, Math.min(650, Math.round(initialMinHeight + deltaY)));
        onChange({ ...block, minHeightPx: nextMinH });
        setResizeHint(`Höhe ${nextMinH} px`);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setResizeHint(null);
      document.body.style.cursor = '';
    };

    document.body.style.cursor = 'ns-resize';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-block-id={block.id}
      onClick={() => onSelectBlock(block.id)}
      className={`worksheet-block group relative rounded-lg transition-colors ${
        isFloated
          ? wrapMode === 'float-left'
            ? 'mr-4 mb-2'
            : 'ml-4 mb-2'
          : isHalf
          ? 'w-[calc(50%-0.625rem)]'
          : 'w-full'
      } ${
        isDragging
          ? 'bg-white shadow-lg ring-2 ring-[#1D4E89]/40 opacity-95'
          : isSelected
          ? 'ring-1 ring-[#1D4E89]/45'
          : 'hover:ring-1 hover:ring-slate-300/80'
      }`}
    >
      {/* Drag handle on the left (always outside the content so it never covers images/text) */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        title="Baustein verschieben"
        className="no-print absolute -left-7 top-1 z-20 flex h-7 w-6 cursor-grab items-center justify-center rounded text-slate-300 opacity-0 transition-opacity hover:bg-slate-200/70 hover:text-slate-700 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      {/* Action bar cleanly positioned above the block (never blocking image corners or text) */}
      <div
        className={`no-print absolute right-0 z-20 flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1 py-0.5 shadow-sm transition-opacity ${
          isImage ? '-top-8' : '-top-7'
        } ${
          isSelected
            ? 'opacity-100'
            : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100'
        }`}
      >
        {block.type !== 'divider' && !isFloated && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWidth(block.id);
            }}
            title={isHalf ? 'Volle Breite' : 'Halbe Breite (2-spaltig)'}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#1D4E89]"
          >
            {isHalf ? <Maximize2 className="h-3.5 w-3.5" /> : <Columns2 className="h-3.5 w-3.5" />}
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onReviseWithAI(block);
          }}
          title="Nur dieses Element mit KI überarbeiten"
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-medium text-slate-600 hover:bg-[#1D4E89]/10 hover:text-[#1D4E89]"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">KI</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDuplicate(block.id);
          }}
          title="Duplizieren"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#18202C]"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(block.id);
          }}
          title="Löschen"
          className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Block content */}
      <div
        ref={contentRef}
        className="p-1"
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
          mode={mode}
          editable
          isSelected={isSelected}
          zoom={zoom}
          onSelectBlock={onSelectBlock}
          onRegisterInput={onRegisterInput}
          onChange={onChange}
        />
      </div>

      {/* Bottom drag-to-resize handle for non-image blocks */}
      {isResizable && (
        <div
          role="separator"
          aria-orientation="horizontal"
          title={
            block.type === 'writing_lines'
              ? 'Ziehen, um Zeilenanzahl / Höhe anzupassen'
              : block.type === 'table'
              ? 'Ziehen, um Zellenhöhe anzupassen'
              : 'Ziehen, um Höhe anzupassen'
          }
          onPointerDown={handleResizePointerDown}
          className="no-print absolute inset-x-4 -bottom-1.5 z-10 flex h-3 cursor-ns-resize items-center justify-center opacity-0 transition-opacity group-hover:opacity-100"
        >
          <span className="h-1 w-12 rounded-full bg-[#1D4E89]/45 transition-colors hover:bg-[#1D4E89]" />
          {resizeHint && (
            <span className="pointer-events-none absolute -top-6 rounded bg-[#18202C] px-2 py-0.5 font-sans text-[10px] font-medium text-white shadow-sm tabular-nums whitespace-nowrap">
              {resizeHint}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
