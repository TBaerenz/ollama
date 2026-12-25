import type { WorksheetDocument } from './worksheet';

export interface SourceAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  extractedText: string;
  charCount: number;
  pageCount?: number;
}

export interface ImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  base64: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  sources?: SourceAttachment[];
  images?: ImageAttachment[];
  worksheetId?: string;
  worksheetError?: string;
  rawWorksheetJson?: string;
  isWorksheetGenerating?: boolean;
  isStreaming?: boolean;
  isError?: boolean;
  /** Snapshot before this AI update (for Undo & Diff View) */
  previousWorksheet?: WorksheetDocument;
  /** Snapshot produced by this AI update (for Diff View) */
  updatedWorksheetSnapshot?: WorksheetDocument;
  /** If set, this AI update targeted only this specific block */
  revisedBlockId?: string;
  /** True after user clicked Undo on this AI update */
  aiReverted?: boolean;
}

export interface FolderItem {
  id: string;
  name: string;
  scope: 'chats' | 'worksheets';
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  activeWorksheetId?: string;
  model?: string;
  folderId?: string | null;
}

export interface OllamaModelDetails {
  family?: string;
  parameter_size?: string;
  quantization_level?: string;
  families?: string[];
}

export interface OllamaModel {
  name: string;
  model?: string;
  size: number;
  modified_at?: string;
  details?: OllamaModelDetails;
}

export interface AppSettings {
  ollamaBaseUrl: string;
  useProxy: boolean;
  defaultModel: string;
  temperature: number;
  customSystemPrompt: string;
  worksheetZoom: number;
  showMargins: boolean;
}
