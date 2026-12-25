import React from 'react';
import { tokenizeInlineFormatting } from '../../utils/inlineFormat';

/** Safely renders bold, italic, underline, strike, sup, sub, highlight, and color using React nodes */
export const FormattedInline: React.FC<{ text: string }> = ({ text }) => {
  const tokens = tokenizeInlineFormatting(text);
  return (
    <>
      {tokens.map((token, idx) => {
        switch (token.type) {
          case 'bold':
            return (
              <strong key={idx} className="font-semibold">
                {token.value}
              </strong>
            );
          case 'italic':
            return (
              <em key={idx} className="italic">
                {token.value}
              </em>
            );
          case 'underline':
            return (
              <span key={idx} className="underline underline-offset-2">
                {token.value}
              </span>
            );
          case 'strike':
            return (
              <s key={idx} className="line-through opacity-80">
                {token.value}
              </s>
            );
          case 'sup':
            return (
              <sup key={idx} className="text-[0.74em] leading-none">
                {token.value}
              </sup>
            );
          case 'sub':
            return (
              <sub key={idx} className="text-[0.74em] leading-none">
                {token.value}
              </sub>
            );
          case 'highlight':
            return (
              <mark
                key={idx}
                className="rounded-[2px] px-0.5 text-inherit"
                style={{ backgroundColor: token.color ?? '#FEF08A' }}
              >
                {token.value}
              </mark>
            );
          case 'color':
            return (
              <span key={idx} style={{ color: token.color }}>
                {token.value}
              </span>
            );
          default:
            return <React.Fragment key={idx}>{token.value}</React.Fragment>;
        }
      })}
    </>
  );
};

interface FormattedMultilineProps {
  text: string;
  className?: string;
  onToggleChecklistLine?: (lineIdx: number) => void;
}

export const FormattedMultiline: React.FC<FormattedMultilineProps> = ({
  text,
  className = '',
  onToggleChecklistLine,
}) => {
  const lines = text.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Group bullet list lines
    if (/^\s*[-•]\s+/.test(line)) {
      const items: { idx: number; content: string }[] = [];
      while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) {
        items.push({ idx: i, content: lines[i].replace(/^\s*[-•]\s+/, '') });
        i++;
      }
      nodes.push(
        <ul key={`ul-${items[0].idx}`} className="my-1.5 list-disc space-y-1 pl-5 text-left">
          {items.map((item) => (
            <li key={item.idx}>
              <FormattedInline text={item.content} />
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Group numbered list lines
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: { idx: number; content: string }[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push({ idx: i, content: lines[i].replace(/^\s*\d+\.\s+/, '') });
        i++;
      }
      nodes.push(
        <ol key={`ol-${items[0].idx}`} className="my-1.5 list-decimal space-y-1 pl-5 text-left">
          {items.map((item) => (
            <li key={item.idx}>
              <FormattedInline text={item.content} />
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Group checklist lines
    if (/^\s*\[([ xX])\]\s+/.test(line)) {
      const items: { idx: number; checked: boolean; content: string }[] = [];
      while (i < lines.length && /^\s*\[([ xX])\]\s+/.test(lines[i])) {
        const m = lines[i].match(/^\s*\[([ xX])\]\s+(.*)$/);
        items.push({
          idx: i,
          checked: (m?.[1] ?? '').toLowerCase() === 'x',
          content: m?.[2] ?? '',
        });
        i++;
      }
      nodes.push(
        <ul key={`cl-${items[0].idx}`} className="my-1.5 space-y-1 pl-0.5 text-left">
          {items.map((item) => (
            <li key={item.idx} className="flex items-start gap-2">
              <button
                type="button"
                onClick={(e) => {
                  if (!onToggleChecklistLine) return;
                  e.stopPropagation();
                  onToggleChecklistLine(item.idx);
                }}
                className={`mt-[0.22em] inline-flex h-[0.95em] w-[0.95em] shrink-0 items-center justify-center rounded-[2px] border text-[0.7em] font-bold leading-none ${
                  item.checked
                    ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                    : 'border-slate-600 bg-white text-transparent'
                } ${onToggleChecklistLine ? 'cursor-pointer' : 'cursor-default'}`}
                aria-label={item.checked ? 'Abgehakt' : 'Nicht abgehakt'}
              >
                {item.checked ? '✓' : ''}
              </button>
              <span className={item.checked ? 'line-through opacity-65' : ''}>
                <FormattedInline text={item.content} />
              </span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Empty line preserves blank vertical spacing cleanly
    if (line.trim() === '') {
      nodes.push(<div key={`sp-${i}`} className="h-2.5" />);
    } else {
      nodes.push(
        <p key={`p-${i}`} className={i > 0 && lines[i - 1]?.trim() !== '' ? 'mt-1.5' : ''}>
          <FormattedInline text={line} />
        </p>
      );
    }
    i++;
  }

  return <div className={className}>{nodes}</div>;
};
