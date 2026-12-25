import React from 'react';

/** Safely renders **bold** and *italic* text using React nodes (no raw HTML injection) */
export const FormattedInline: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return <strong key={idx} className="font-semibold">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return <em key={idx} className="italic">{part.slice(1, -1)}</em>;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};

export const FormattedMultiline: React.FC<{ text: string; className?: string }> = ({
  text,
  className = '',
}) => {
  const lines = text.split('\n');
  return (
    <div className={className}>
      {lines.map((line, idx) => (
        <p key={idx} className={idx > 0 ? 'mt-1.5' : ''}>
          <FormattedInline text={line} />
        </p>
      ))}
    </div>
  );
};
