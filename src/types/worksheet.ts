export type BlockWidth = 'full' | 'half';

export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export type VerticalAlign = 'top' | 'middle' | 'bottom';

export type LineSpacing = 1 | 1.25 | 1.5 | 2;

export type InfoBoxVariant = 'hinweis' | 'regel' | 'wortschatz' | 'warnung';

export type WritingStyle = 'lines' | 'grid' | 'blank';

export type ImageAlignment = 'left' | 'center' | 'right';

export type ImageWrapMode = 'block' | 'float-left' | 'float-right';

export type ImageSize = number;

export type WorksheetFont = 'sans' | 'serif' | 'primary';

export type WorksheetViewMode = 'student' | 'solution';

export interface PageMargins {
  /** Wechselnder Bundsteg: ungerade Seite links groß, gerade Seite rechts groß */
  mirrorMargins: boolean;
  topMm: number;
  bottomMm: number;
  /** Großer Innen-/Lochrand (bei mirrorMargins wechselnd links/rechts) */
  innerMm: number;
  /** Schmaler Außenrand */
  outerMm: number;
}

export const DEFAULT_PAGE_MARGINS: PageMargins = {
  mirrorMargins: false,
  topMm: 14,
  bottomMm: 14,
  innerMm: 16,
  outerMm: 16,
};

export interface BaseBlock {
  id: string;
  width?: BlockWidth;
  /** Optional drag-resized minimum height in pixels */
  minHeightPx?: number;
  /** Horizontal text alignment for the block */
  textAlign?: TextAlign;
  /** Vertical alignment (applies when minHeightPx or inside boxes) */
  verticalAlign?: VerticalAlign;
  /** Line height multiplier */
  lineSpacing?: LineSpacing;
  /** Optional block-level font size override in px */
  fontSizePx?: number;
  /** Optional block-level text color (hex) */
  textColor?: string;
  /** Optional block-level background highlight (hex) */
  bgColor?: string;
}

export interface HeadingBlock extends BaseBlock {
  type: 'heading';
  level: 1 | 2 | 3;
  text: string;
  badge?: string;
}

export interface InfoBoxBlock extends BaseBlock {
  type: 'info_box';
  variant: InfoBoxVariant;
  title: string;
  content: string;
}

export interface TextBlock extends BaseBlock {
  type: 'text';
  content: string;
}

export interface FillInTheBlankBlock extends BaseBlock {
  type: 'fill_in_the_blank';
  instruction?: string;
  /** Uses [[Antwort]] syntax for blanks */
  text: string;
  showWordBank: boolean;
}

export interface MultipleChoiceOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface MultipleChoiceBlock extends BaseBlock {
  type: 'multiple_choice';
  question: string;
  options: MultipleChoiceOption[];
  multiSelect?: boolean;
}

export interface MatchingPair {
  id: string;
  left: string;
  right: string;
}

export interface MatchingBlock extends BaseBlock {
  type: 'matching';
  instruction?: string;
  pairs: MatchingPair[];
}

export interface WritingLinesBlock extends BaseBlock {
  type: 'writing_lines';
  instruction: string;
  style: WritingStyle;
  lineCount: number;
  sampleSolution?: string;
}

export interface TableCellStyle {
  align?: TextAlign;
  verticalAlign?: VerticalAlign;
  bgColor?: string;
  textColor?: string;
  bold?: boolean;
}

export interface TableBlock extends BaseBlock {
  type: 'table';
  hasHeaderRow: boolean;
  rows: string[][];
  /** Vertical padding inside each table cell in px (drag-resizable) */
  cellPaddingY?: number;
  /** Optional per-cell styling keyed by "rowIndex:colIndex" */
  cellStyles?: Record<string, TableCellStyle>;
}

export interface ImageBlock extends BaseBlock {
  type: 'image';
  src: string;
  alt: string;
  caption?: string;
  size: ImageSize;
  alignment: ImageAlignment;
  border: boolean;
  /** Standard block layout or text wrapping around image */
  wrapMode?: ImageWrapMode;
  /** Storage path in private Supabase bucket `ollama_images` */
  cloudImagePath?: string;
}

export interface DividerBlock extends BaseBlock {
  type: 'divider';
  pageBreak: boolean;
  label?: string;
}

export type WorksheetBlock =
  | HeadingBlock
  | InfoBoxBlock
  | TextBlock
  | FillInTheBlankBlock
  | MultipleChoiceBlock
  | MatchingBlock
  | WritingLinesBlock
  | TableBlock
  | ImageBlock
  | DividerBlock;

export interface HeaderStyle {
  showName: boolean;
  showDate: boolean;
  showClass: boolean;
  showScore: boolean;
  maxScore?: number;
}

export interface WorksheetDocument {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string;
  dateUpdated: string;
  headerStyle: HeaderStyle;
  font?: WorksheetFont;
  fontSize?: number;
  pageMargins?: PageMargins;
  folderId?: string | null;
  blocks: WorksheetBlock[];
}
