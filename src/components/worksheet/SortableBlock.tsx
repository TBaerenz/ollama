import React from 'react';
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
import type { WorksheetBlock, WorksheetViewMode } from '../../types/worksheet';
import { BlockRenderer } from './BlockRenderer';

interface SortableBlockProps {
  block: WorksheetBlock;
  mode: WorksheetViewMode;
  onChange: (updated: WorksheetBlock) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleWidth: (id: string) => void;
  onReviseWithAI: (block: WorksheetBlock) => void;
}

export const SortableBlock: React.FC<SortableBlockProps> = ({
  block,
  mode,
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

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 40 : undefined,
  };

  const isHalf = block.width === 'half' && block.type !== 'divider';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`worksheet-block group relative rounded-lg transition-colors ${
        isHalf ? 'col-span-1' : 'col-span-2'
      } ${
        isDragging
          ? 'bg-white shadow-lg ring-2 ring-[#1D4E89]/40 opacity-95'
          : 'hover:ring-1 hover:ring-slate-300/80'
      }`}
    >
      {/* Drag handle on the left (hidden on print) */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        title="Baustein verschieben"
        className="no-print absolute -left-7 top-1 flex h-7 w-6 cursor-grab items-center justify-center rounded text-slate-300 opacity-0 transition-opacity hover:bg-slate-200/70 hover:text-slate-700 group-hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      {/* Action toolbar on the right (hidden on print) */}
      <div className="no-print absolute -top-3 right-1 z-10 flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1 py-0.5 opacity-0 shadow-xs transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        {block.type !== 'divider' && (
          <button
            type="button"
            onClick={() => onToggleWidth(block.id)}
            title={isHalf ? 'Volle Breite' : 'Halbe Breite (2-spaltig)'}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#1D4E89]"
          >
            {isHalf ? <Maximize2 className="h-3.5 w-3.5" /> : <Columns2 className="h-3.5 w-3.5" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => onReviseWithAI(block)}
          title="Mit KI überarbeiten"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#1D4E89]"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDuplicate(block.id)}
          title="Duplizieren"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[#18202C]"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(block.id)}
          title="Löschen"
          className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Block content */}
      <div className="p-1">
        <BlockRenderer block={block} mode={mode} editable onChange={onChange} />
      </div>
    </div>
  );
};
