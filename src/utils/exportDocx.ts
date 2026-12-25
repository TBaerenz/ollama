import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  MultiplePagesType,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  TextWrappingSide,
  TextWrappingType,
  UnderlineType,
  VerticalAlign as DocxVerticalAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import type {
  FillInTheBlankBlock,
  InfoBoxBlock,
  MatchingBlock,
  MultipleChoiceBlock,
  TableBlock,
  TextAlign,
  WorksheetBlock,
  WorksheetDocument,
  WorksheetViewMode,
  WritingLinesBlock,
} from '../types/worksheet';
import { seededShuffle } from './id';
import { extractBlanks } from './worksheetParser';
import { tokenizeInlineFormatting } from './inlineFormat';

const FONT_MAP = {
  sans: 'Calibri',
  serif: 'Georgia',
  primary: 'Verdana',
} as const;

const VARIANT_COLORS: Record<InfoBoxBlock['variant'], { fill: string; border: string; titleColor: string; label: string }> = {
  hinweis: { fill: 'EFF6FF', border: '1D4E89', titleColor: '1D4E89', label: 'Hinweis' },
  regel: { fill: 'ECFDF5', border: '0F766E', titleColor: '0F766E', label: 'Merksatz' },
  wortschatz: { fill: 'F5F3FF', border: '5B21B6', titleColor: '5B21B6', label: 'Wortschatz' },
  warnung: { fill: 'FFFBEB', border: 'B45309', titleColor: 'B45309', label: 'Wichtig' },
};

function mapTextAlign(align?: TextAlign) {
  switch (align) {
    case 'center':
      return AlignmentType.CENTER;
    case 'right':
      return AlignmentType.RIGHT;
    case 'justify':
      return AlignmentType.JUSTIFIED;
    default:
      return AlignmentType.LEFT;
  }
}

/** Parses safe inline formatting markers into Word TextRuns */
function parseInlineFormatting(
  text: string,
  font: string,
  sizeHalfPt: number,
  baseColor = '18202C',
  baseBold = false
): TextRun[] {
  const tokens = tokenizeInlineFormatting(text);
  if (tokens.length === 0) {
    return [new TextRun({ text: '', font, size: sizeHalfPt, color: baseColor, bold: baseBold })];
  }

  return tokens.map((token) => {
    switch (token.type) {
      case 'bold':
        return new TextRun({ text: token.value, bold: true, font, size: sizeHalfPt, color: baseColor });
      case 'italic':
        return new TextRun({
          text: token.value,
          italics: true,
          bold: baseBold,
          font,
          size: sizeHalfPt,
          color: baseColor,
        });
      case 'underline':
        return new TextRun({
          text: token.value,
          underline: { type: UnderlineType.SINGLE },
          bold: baseBold,
          font,
          size: sizeHalfPt,
          color: baseColor,
        });
      case 'strike':
        return new TextRun({
          text: token.value,
          strike: true,
          bold: baseBold,
          font,
          size: sizeHalfPt,
          color: baseColor,
        });
      case 'sup':
        return new TextRun({
          text: token.value,
          superScript: true,
          bold: baseBold,
          font,
          size: sizeHalfPt,
          color: baseColor,
        });
      case 'sub':
        return new TextRun({
          text: token.value,
          subScript: true,
          bold: baseBold,
          font,
          size: sizeHalfPt,
          color: baseColor,
        });
      case 'highlight':
        return new TextRun({
          text: token.value,
          bold: baseBold,
          font,
          size: sizeHalfPt,
          color: baseColor,
          shading: {
            fill: (token.color ?? '#FEF08A').replace('#', ''),
            type: ShadingType.CLEAR,
            color: 'auto',
          },
        });
      case 'color':
        return new TextRun({
          text: token.value,
          bold: baseBold,
          font,
          size: sizeHalfPt,
          color: token.color.replace('#', ''),
        });
      default:
        return new TextRun({
          text: token.value,
          bold: baseBold,
          font,
          size: sizeHalfPt,
          color: baseColor,
        });
    }
  });
}

function buildHeaderParagraphs(doc: WorksheetDocument, mode: WorksheetViewMode, font: string, baseSize: number): (Paragraph | Table)[] {
  const items: (Paragraph | Table)[] = [];
  const hs = doc.headerStyle;

  const metaParts: string[] = [];
  if (doc.subject) metaParts.push(doc.subject);
  if (doc.gradeLevel) metaParts.push(doc.gradeLevel);
  if (mode === 'solution') metaParts.push('LÖSUNGSBLATT');

  if (metaParts.length > 0) {
    items.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: metaParts.join('  ·  '),
            size: Math.max(16, baseSize - 4),
            bold: true,
            color: mode === 'solution' ? '0F766E' : '475569',
            font,
          }),
        ],
      })
    );
  }

  items.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 140 },
      border: {
        bottom: { color: '18202C', size: 12, space: 6, style: BorderStyle.SINGLE },
      },
      children: [
        new TextRun({
          text: doc.title || 'Arbeitsblatt',
          bold: true,
          size: baseSize + 14,
          color: '18202C',
          font,
        }),
      ],
    })
  );

  const cells: TableCell[] = [];
  if (hs.showName) {
    cells.push(
      new TableCell({
        width: { size: 42, type: WidthType.PERCENTAGE },
        borders: noBorders(),
        children: [
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: 'Name: ', bold: true, size: baseSize - 2, font, color: '334155' }),
              new TextRun({ text: '_______________________', size: baseSize - 2, font, color: '64748B' }),
            ],
          }),
        ],
      })
    );
  }
  if (hs.showClass) {
    cells.push(
      new TableCell({
        width: { size: 19, type: WidthType.PERCENTAGE },
        borders: noBorders(),
        children: [
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: 'Klasse: ', bold: true, size: baseSize - 2, font, color: '334155' }),
              new TextRun({ text: '_______', size: baseSize - 2, font, color: '64748B' }),
            ],
          }),
        ],
      })
    );
  }
  if (hs.showDate) {
    cells.push(
      new TableCell({
        width: { size: 22, type: WidthType.PERCENTAGE },
        borders: noBorders(),
        children: [
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new TextRun({ text: 'Datum: ', bold: true, size: baseSize - 2, font, color: '334155' }),
              new TextRun({ text: '___________', size: baseSize - 2, font, color: '64748B' }),
            ],
          }),
        ],
      })
    );
  }
  if (hs.showScore) {
    const scoreSuffix = hs.maxScore ? `___ / ${hs.maxScore}` : '___ / ___';
    cells.push(
      new TableCell({
        width: { size: 17, type: WidthType.PERCENTAGE },
        borders: noBorders(),
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 40 },
            children: [
              new TextRun({ text: 'Punkte: ', bold: true, size: baseSize - 2, font, color: '334155' }),
              new TextRun({ text: scoreSuffix, size: baseSize - 2, font, color: '18202C' }),
            ],
          }),
        ],
      })
    );
  }

  if (cells.length > 0) {
    items.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: noBorders(),
        rows: [new TableRow({ children: cells })],
      })
    );
    items.push(new Paragraph({ spacing: { after: 120 } }));
  }

  return items;
}

function noBorders() {
  return {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  };
}

function buildInfoBox(block: InfoBoxBlock, font: string, baseSize: number): (Paragraph | Table)[] {
  const style = VARIANT_COLORS[block.variant] ?? VARIANT_COLORS.hinweis;
  const paragraphs: Paragraph[] = [
    new Paragraph({
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: block.title || style.label,
          bold: true,
          size: baseSize,
          color: style.titleColor,
          font,
        }),
      ],
    }),
  ];

  const lines = block.content.split('\n');
  lines.forEach((line, idx) => {
    paragraphs.push(
      new Paragraph({
        spacing: { after: idx === lines.length - 1 ? 0 : 40 },
        children: parseInlineFormatting(line, font, baseSize - 1, '1E293B'),
      })
    );
  });

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              shading: { fill: style.fill, type: ShadingType.CLEAR, color: 'auto' },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 6, color: style.border },
                bottom: { style: BorderStyle.SINGLE, size: 6, color: style.border },
                left: { style: BorderStyle.SINGLE, size: 18, color: style.border },
                right: { style: BorderStyle.SINGLE, size: 6, color: style.border },
              },
              margins: { top: 140, bottom: 140, left: 200, right: 200 },
              children: paragraphs,
            }),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { after: 140 } }),
  ];
}

function buildFillInTheBlank(
  block: FillInTheBlankBlock,
  mode: WorksheetViewMode,
  font: string,
  baseSize: number
): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  if (block.instruction) {
    out.push(
      new Paragraph({
        spacing: { after: 80 },
        children: parseInlineFormatting(block.instruction, font, baseSize, '18202C'),
      })
    );
  }

  const blanks = extractBlanks(block.text);
  if (block.showWordBank && blanks.length > 0 && mode === 'student') {
    const shuffled = seededShuffle(blanks, block.id);
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                shading: { fill: 'F1F5F9', type: ShadingType.CLEAR, color: 'auto' },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                },
                margins: { top: 80, bottom: 80, left: 140, right: 140 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({ text: 'Wortspeicher:  ', bold: true, size: baseSize - 2, font, color: '334155' }),
                      new TextRun({ text: shuffled.join('   ·   '), size: baseSize - 2, font, color: '18202C' }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
    out.push(new Paragraph({ spacing: { after: 80 } }));
  }

  const lines = block.text.split('\n');
  for (const line of lines) {
    const runs: TextRun[] = [];
    const regex = /\[\[([^\]]+)\]\]/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIdx) {
        runs.push(...parseInlineFormatting(line.slice(lastIdx, match.index), font, baseSize));
      }
      const answer = match[1].trim();
      if (mode === 'solution') {
        runs.push(
          new TextRun({
            text: ` ${answer} `,
            bold: true,
            underline: { color: 'B91C1C' },
            color: 'B91C1C',
            font,
            size: baseSize,
          })
        );
      } else {
        const underscores = '_'.repeat(Math.max(10, Math.min(24, answer.length + 4)));
        runs.push(
          new TextRun({
            text: underscores,
            color: '334155',
            font,
            size: baseSize,
          })
        );
      }
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx < line.length) {
      runs.push(...parseInlineFormatting(line.slice(lastIdx), font, baseSize));
    }

    out.push(
      new Paragraph({
        spacing: { after: 100, line: 340 },
        children: runs,
      })
    );
  }

  return out;
}

function buildMultipleChoice(
  block: MultipleChoiceBlock,
  mode: WorksheetViewMode,
  font: string,
  baseSize: number
): Paragraph[] {
  const out: Paragraph[] = [
    new Paragraph({
      spacing: { after: 80 },
      keepNext: true,
      children: [
        new TextRun({
          text: block.question,
          bold: true,
          font,
          size: baseSize,
          color: '18202C',
        }),
      ],
    }),
  ];

  for (const opt of block.options) {
    const checked = mode === 'solution' && opt.isCorrect;
    const symbol = checked ? '☑' : '☐';
    out.push(
      new Paragraph({
        indent: { left: 260 },
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `${symbol}   `,
            font,
            size: baseSize + 2,
            bold: checked,
            color: checked ? '0F766E' : '334155',
          }),
          new TextRun({
            text: opt.text,
            font,
            size: baseSize,
            bold: checked,
            color: checked ? '0F766E' : '18202C',
          }),
        ],
      })
    );
  }

  out.push(new Paragraph({ spacing: { after: 80 } }));
  return out;
}

function buildMatching(
  block: MatchingBlock,
  mode: WorksheetViewMode,
  font: string,
  baseSize: number
): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  if (block.instruction) {
    out.push(
      new Paragraph({
        spacing: { after: 80 },
        keepNext: true,
        children: parseInlineFormatting(block.instruction, font, baseSize, '18202C'),
      })
    );
  }

  const rightItems = mode === 'solution'
    ? block.pairs.map((p, idx) => ({ letter: String.fromCharCode(65 + idx), text: p.right }))
    : seededShuffle(
        block.pairs.map((p, idx) => ({ letter: String.fromCharCode(65 + idx), text: p.right })),
        block.id
      );

  const cellBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  };

  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        new TableCell({
          width: { size: 42, type: WidthType.PERCENTAGE },
          shading: { fill: 'F1F5F9', type: ShadingType.CLEAR, color: 'auto' },
          borders: cellBorder,
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: [new Paragraph({ children: [new TextRun({ text: 'Begriff', bold: true, font, size: baseSize - 1 })] })],
        }),
        new TableCell({
          width: { size: 16, type: WidthType.PERCENTAGE },
          shading: { fill: 'F1F5F9', type: ShadingType.CLEAR, color: 'auto' },
          borders: cellBorder,
          margins: { top: 80, bottom: 80, left: 80, right: 80 },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: mode === 'solution' ? 'Lösung' : 'Zuordnung', bold: true, font, size: baseSize - 2 })],
            }),
          ],
        }),
        new TableCell({
          width: { size: 42, type: WidthType.PERCENTAGE },
          shading: { fill: 'F1F5F9', type: ShadingType.CLEAR, color: 'auto' },
          borders: cellBorder,
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: [new Paragraph({ children: [new TextRun({ text: 'Passende Erklärung', bold: true, font, size: baseSize - 1 })] })],
        }),
      ],
    }),
  ];

  block.pairs.forEach((pair, idx) => {
    const num = idx + 1;
    const rightEntry = rightItems[idx];
    const solutionLetter = String.fromCharCode(65 + idx);
    rows.push(
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            borders: cellBorder,
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: `${num}. ${pair.left}`, font, size: baseSize - 1 })],
              }),
            ],
          }),
          new TableCell({
            borders: cellBorder,
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: mode === 'solution' ? `${num} → ${solutionLetter}` : `${num} → ___`,
                    bold: mode === 'solution',
                    color: mode === 'solution' ? '0F766E' : '475569',
                    font,
                    size: baseSize - 1,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            borders: cellBorder,
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [
              new Paragraph({
                children: [new TextRun({ text: `${rightEntry.letter}) ${rightEntry.text}`, font, size: baseSize - 1 })],
              }),
            ],
          }),
        ],
      })
    );
  });

  out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
  out.push(new Paragraph({ spacing: { after: 120 } }));
  return out;
}

function buildWritingLines(
  block: WritingLinesBlock,
  mode: WorksheetViewMode,
  font: string,
  baseSize: number
): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [
    new Paragraph({
      spacing: { after: 80 },
      keepNext: true,
      children: parseInlineFormatting(block.instruction, font, baseSize, '18202C'),
    }),
  ];

  if (mode === 'solution' && block.sampleSolution) {
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                shading: { fill: 'ECFDF5', type: ShadingType.CLEAR, color: 'auto' },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 6, color: '0F766E' },
                  bottom: { style: BorderStyle.SINGLE, size: 6, color: '0F766E' },
                  left: { style: BorderStyle.SINGLE, size: 14, color: '0F766E' },
                  right: { style: BorderStyle.SINGLE, size: 6, color: '0F766E' },
                },
                margins: { top: 100, bottom: 100, left: 140, right: 140 },
                children: [
                  new Paragraph({
                    spacing: { after: 40 },
                    children: [
                      new TextRun({ text: 'Musterlösung:', bold: true, color: '0F766E', font, size: baseSize - 1 }),
                    ],
                  }),
                  new Paragraph({
                    children: parseInlineFormatting(block.sampleSolution, font, baseSize - 1, '064E3B'),
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
    out.push(new Paragraph({ spacing: { after: 120 } }));
    return out;
  }

  const lineCount = Math.max(1, Math.min(20, block.lineCount || 4));
  if (block.style === 'blank') {
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
                  left: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
                  right: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
                },
                margins: { top: lineCount * 110, bottom: lineCount * 110, left: 140, right: 140 },
                children: [new Paragraph({ text: '' })],
              }),
            ],
          }),
        ],
      })
    );
  } else if (block.style === 'grid') {
    const gridCols = 24;
    const gridRows = Math.max(3, lineCount);
    const gridBorder = {
      top: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1' },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1' },
      left: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1' },
      right: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1' },
    };
    out.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: Array.from({ length: gridRows }).map(
          () =>
            new TableRow({
              cantSplit: true,
              children: Array.from({ length: gridCols }).map(
                () =>
                  new TableCell({
                    borders: gridBorder,
                    margins: { top: 80, bottom: 80, left: 20, right: 20 },
                    children: [new Paragraph({ children: [new TextRun({ text: ' ', size: 12 })] })],
                  })
              ),
            })
        ),
      })
    );
  } else {
    const lineRows = Array.from({ length: lineCount }).map(
      () =>
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              borders: {
                top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
              },
              margins: { top: 140, bottom: 40, left: 20, right: 20 },
              children: [new Paragraph({ children: [new TextRun({ text: ' ', size: 16 })] })],
            }),
          ],
        })
    );
    out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: lineRows }));
  }

  out.push(new Paragraph({ spacing: { after: 120 } }));
  return out;
}

function buildTable(block: TableBlock, font: string, baseSize: number): (Paragraph | Table)[] {
  const cellBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
    left: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
    right: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
  };

  const dataPadTwips = Math.round((block.cellPaddingY ?? 6) * 14);
  const rows = block.rows.map((row, rowIdx) => {
    const isHeader = block.hasHeaderRow && rowIdx === 0;
    const vMargin = isHeader ? Math.min(dataPadTwips, 120) : dataPadTwips;
    return new TableRow({
      tableHeader: isHeader,
      cantSplit: true,
      children: row.map((cellText, colIdx) => {
        const cStyle = block.cellStyles?.[`${rowIdx}:${colIdx}`];
        const fill = cStyle?.bgColor
          ? cStyle.bgColor.replace('#', '')
          : isHeader
          ? 'F1F5F9'
          : undefined;
        const vAlign =
          cStyle?.verticalAlign === 'middle'
            ? DocxVerticalAlign.CENTER
            : cStyle?.verticalAlign === 'bottom'
            ? DocxVerticalAlign.BOTTOM
            : DocxVerticalAlign.TOP;
        const color = (cStyle?.textColor ?? block.textColor ?? '18202C').replace('#', '');
        const bold = cStyle?.bold ?? isHeader;
        return new TableCell({
          verticalAlign: vAlign,
          shading: fill ? { fill, type: ShadingType.CLEAR, color: 'auto' } : undefined,
          borders: cellBorder,
          margins: { top: vMargin, bottom: vMargin, left: 110, right: 110 },
          children: [
            new Paragraph({
              alignment: mapTextAlign(cStyle?.align ?? block.textAlign),
              children: parseInlineFormatting(cellText, font, baseSize - 1, color, bold),
            }),
          ],
        });
      }),
    });
  });

  return [
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
    new Paragraph({ spacing: { after: 120 } }),
  ];
}

async function prepareImageForDocx(src: string, sizePercent: number): Promise<{
  data: Uint8Array;
  type: 'png' | 'jpg' | 'gif' | 'bmp';
  width: number;
  height: number;
} | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth || 600;
      const natH = img.naturalHeight || 400;
      const maxDocWidthPx = Math.round((600 * sizePercent) / 100);
      const scale = maxDocWidthPx / natW;
      const targetW = Math.max(60, Math.round(natW * scale));
      const targetH = Math.max(40, Math.round(natH * scale));

      const mimeMatch = src.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,/);
      const subtype = mimeMatch?.[1]?.toLowerCase() ?? '';

      // Convert webp/svg or anything non-png/jpg/gif/bmp to PNG via canvas for full Word compatibility
      if (subtype === 'png' || subtype === 'jpeg' || subtype === 'jpg' || subtype === 'gif' || subtype === 'bmp') {
        try {
          const base64 = src.slice(src.indexOf(',') + 1);
          const binary = atob(base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          const docxType = subtype === 'jpeg' ? 'jpg' : (subtype as 'png' | 'jpg' | 'gif' | 'bmp');
          resolve({ data: bytes, type: docxType, width: targetW, height: targetH });
          return;
        } catch {
          // fallback to canvas
        }
      }

      try {
        const canvas = document.createElement('canvas');
        canvas.width = natW;
        canvas.height = natH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const pngDataUrl = canvas.toDataURL('image/png');
        const base64 = pngDataUrl.slice(pngDataUrl.indexOf(',') + 1);
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve({ data: bytes, type: 'png', width: targetW, height: targetH });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function buildBlockElements(
  block: WorksheetBlock,
  mode: WorksheetViewMode,
  font: string,
  baseSize: number
): Promise<(Paragraph | Table)[]> {
  switch (block.type) {
    case 'heading': {
      const headingLevel =
        block.level === 1
          ? HeadingLevel.HEADING_1
          : block.level === 3
          ? HeadingLevel.HEADING_3
          : HeadingLevel.HEADING_2;
      const sizeDelta = block.level === 1 ? 8 : block.level === 3 ? 2 : 5;
      const children: TextRun[] = [];
      if (block.badge) {
        children.push(
          new TextRun({
            text: `Aufgabe ${block.badge}:  `,
            bold: true,
            color: '1D4E89',
            font,
            size: baseSize + sizeDelta,
          })
        );
      }
      children.push(
        ...parseInlineFormatting(
          block.text,
          font,
          baseSize + sizeDelta,
          (block.textColor ?? '18202C').replace('#', ''),
          true
        )
      );
      return [
        new Paragraph({
          heading: headingLevel,
          alignment: mapTextAlign(block.textAlign),
          keepNext: true,
          spacing: { before: 180, after: 80 },
          children,
        }),
      ];
    }

    case 'info_box':
      return buildInfoBox(block, font, baseSize);

    case 'text': {
      const lines = block.content.split('\n');
      const lineTwips = Math.round((block.lineSpacing ?? 1.25) * 240);
      const baseColor = (block.textColor ?? '18202C').replace('#', '');
      return lines.map(
        (line) =>
          new Paragraph({
            alignment: mapTextAlign(block.textAlign),
            shading: block.bgColor
              ? { fill: block.bgColor.replace('#', ''), type: ShadingType.CLEAR, color: 'auto' }
              : undefined,
            spacing: { after: 90, line: lineTwips },
            children: parseInlineFormatting(line, font, baseSize, baseColor),
          })
      );
    }

    case 'fill_in_the_blank':
      return buildFillInTheBlank(block, mode, font, baseSize);

    case 'multiple_choice':
      return buildMultipleChoice(block, mode, font, baseSize);

    case 'matching':
      return buildMatching(block, mode, font, baseSize);

    case 'writing_lines':
      return buildWritingLines(block, mode, font, baseSize);

    case 'table':
      return buildTable(block, font, baseSize);

    case 'image': {
      const prepared = await prepareImageForDocx(block.src, block.size);
      if (!prepared) return [];
      const wrapMode = block.wrapMode ?? 'block';
      const align =
        block.alignment === 'left'
          ? AlignmentType.LEFT
          : block.alignment === 'right'
          ? AlignmentType.RIGHT
          : AlignmentType.CENTER;
      const isFloating = wrapMode === 'float-left' || wrapMode === 'float-right';
      const items: Paragraph[] = [
        new Paragraph({
          alignment: isFloating ? AlignmentType.LEFT : align,
          spacing: { before: 80, after: block.caption ? 40 : 120 },
          children: [
            new ImageRun({
              data: prepared.data,
              type: prepared.type,
              transformation: {
                width: prepared.width,
                height: prepared.height,
              },
              ...(isFloating
                ? {
                    floating: {
                      horizontalPosition: {
                        relative: HorizontalPositionRelativeFrom.MARGIN,
                        align:
                          wrapMode === 'float-left'
                            ? HorizontalPositionAlign.LEFT
                            : HorizontalPositionAlign.RIGHT,
                      },
                      verticalPosition: {
                        relative: VerticalPositionRelativeFrom.PARAGRAPH,
                        offset: 0,
                      },
                      wrap: {
                        type: TextWrappingType.SQUARE,
                        side:
                          wrapMode === 'float-left'
                            ? TextWrappingSide.RIGHT
                            : TextWrappingSide.LEFT,
                      },
                      margins: {
                        left: wrapMode === 'float-right' ? 140000 : 0,
                        right: wrapMode === 'float-left' ? 140000 : 0,
                        bottom: 80000,
                      },
                    },
                  }
                : {}),
              altText: {
                title: block.alt || 'Abbildung',
                description: block.caption || block.alt || 'Abbildung',
                name: block.alt || 'Abbildung',
              },
            }),
          ],
        }),
      ];
      if (block.caption) {
        items.push(
          new Paragraph({
            alignment: isFloating
              ? wrapMode === 'float-left'
                ? AlignmentType.LEFT
                : AlignmentType.RIGHT
              : align,
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: block.caption,
                italics: true,
                size: Math.max(16, baseSize - 4),
                color: '475569',
                font,
              }),
            ],
          })
        );
      }
      return items;
    }

    case 'divider': {
      if (block.pageBreak) {
        return [new Paragraph({ children: [new PageBreak()] })];
      }
      return [
        new Paragraph({
          spacing: { before: 100, after: 120 },
          border: {
            bottom: { color: 'CBD5E1', size: 6, space: 4, style: BorderStyle.SINGLE },
          },
          children: block.label
            ? [new TextRun({ text: block.label, size: baseSize - 3, color: '64748B', font })]
            : [],
        }),
      ];
    }

    default:
      return [];
  }
}

export async function exportWorksheetToDocx(
  worksheet: WorksheetDocument,
  mode: WorksheetViewMode
): Promise<void> {
  const font = FONT_MAP[worksheet.font ?? 'sans'] ?? 'Calibri';
  // Word sizes are in half-points (e.g. 22 = 11pt)
  const baseSize = Math.round((worksheet.fontSize ?? 11) * 2);

  const children: (Paragraph | Table)[] = [
    ...buildHeaderParagraphs(worksheet, mode, font, baseSize),
  ];

  for (const block of worksheet.blocks) {
    const blockElements = await buildBlockElements(block, mode, font, baseSize);
    children.push(...blockElements);
  }

  const pm = worksheet.pageMargins ?? {
    mirrorMargins: false,
    topMm: 14,
    bottomMm: 14,
    innerMm: 16,
    outerMm: 16,
  };
  const mmToTwip = (mm: number) => Math.round(mm * 56.6929);

  const docxDocument = new Document({
    creator: 'LernStudio Lokal',
    title: worksheet.title || 'Arbeitsblatt',
    description: `${worksheet.subject} ${worksheet.gradeLevel}`.trim(),
    multiplePages: pm.mirrorMargins ? { type: MultiplePagesType.MIRROR_MARGINS } : undefined,
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4 in twips
            margin: {
              top: mmToTwip(pm.topMm),
              bottom: mmToTwip(pm.bottomMm),
              left: mmToTwip(pm.innerMm),
              right: mmToTwip(pm.outerMm),
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(docxDocument);
  const safeTitle = (worksheet.title || 'Arbeitsblatt')
    .replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const suffix = mode === 'solution' ? '_Loesungsblatt' : '_Schuelerblatt';
  saveAs(blob, `${safeTitle || 'Arbeitsblatt'}${suffix}.docx`);
}
