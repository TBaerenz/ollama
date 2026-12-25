import type { AppSettings, OllamaModel } from '../types/chat';

export interface OllamaApiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  images?: string[];
}

export interface StreamChatOptions {
  settings: AppSettings;
  model: string;
  messages: OllamaApiMessage[];
  temperature: number;
  signal?: AbortSignal;
  onToken: (token: string, fullText: string) => void;
}

export function isLocalUrl(urlString: string): boolean {
  if (!urlString.trim()) return true;
  if (urlString.startsWith('/')) return true;
  try {
    const parsed = new URL(urlString);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]'
    );
  } catch {
    return false;
  }
}

export function resolveOllamaEndpoint(settings: AppSettings, path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (settings.useProxy) {
    return `/api/ollama${normalizedPath}`;
  }
  const base = settings.ollamaBaseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api(?:\/ollama)?$/i, '');
  return `${base}${normalizedPath}`;
}

export function supportsVision(model?: OllamaModel | null): boolean {
  if (!model) return false;
  const name = model.name.toLowerCase();
  const families = (model.details?.families ?? []).map((f) => f.toLowerCase());
  const visionKeywords = ['vision', 'llava', 'bakllava', 'minicpm', 'qwen2-vl', 'qwen2.5vl', 'gemma3', 'moondream', 'pixtral', 'llama3.2-vision', 'vl'];
  if (visionKeywords.some((k) => name.includes(k))) return true;
  if (families.some((f) => f.includes('clip') || f.includes('vision') || f.includes('mllama'))) return true;
  return false;
}

function formatFetchError(err: unknown, endpoint: string, settings: AppSettings): Error {
  if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const isHttps = origin.startsWith('https://');
    if (settings.useProxy) {
      return new Error(
        `Verbindung zu ${endpoint} fehlgeschlagen (Proxy nicht erreichbar). Prüfe, ob „npm run dev“ und Ollama (127.0.0.1:11434) laufen.`
      );
    }
    return new Error(
      `Browser blockierte den Zugriff auf ${endpoint} („Failed to fetch“). Mögliche Ursachen: ` +
        `1) CORS: Setze OLLAMA_ORIGINS="${origin}" und starte Ollama neu. ` +
        `2) ${
          isHttps
            ? 'Diese Seite läuft über HTTPS (oder in einer Vorschau/Iframe) — Browser blockieren oft Zugriffe von HTTPS auf lokales HTTP. Erlaube „Lokales Netzwerk“ im Browser oder starte die App lokal per „npm run dev“.'
            : 'Prüfe, ob Ollama wirklich unter dieser URL antwortet (z. B. http://localhost:11434 statt 127.0.0.1).'
        }`
    );
  }
  return err instanceof Error ? err : new Error(String(err));
}

export async function fetchOllamaModels(settings: AppSettings, signal?: AbortSignal): Promise<OllamaModel[]> {
  const endpoint = resolveOllamaEndpoint(settings, '/api/tags');
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw formatFetchError(err, endpoint, settings);
  }

  if (!response.ok) {
    if (response.status === 404 && settings.useProxy) {
      throw new Error(
        `HTTP 404 unter ${endpoint}: Auf dieser Umgebung ist kein Vite-Proxy aktiv (z. B. GitHub Pages oder npm run preview). Deaktiviere in den Einstellungen „Lokalen Vite-Proxy verwenden“ und verbinde dich direkt mit http://127.0.0.1:11434.`
      );
    }
    throw new Error(
      `Ollama antwortete mit HTTP ${response.status} unter ${endpoint}. Bitte prüfe URL (${settings.useProxy ? 'Vite-Proxy' : settings.ollamaBaseUrl}) und ob Ollama lokal unter 127.0.0.1:11434 läuft.`
    );
  }

  const data = (await response.json()) as { models?: OllamaModel[] };
  return Array.isArray(data.models) ? data.models : [];
}

export async function streamOllamaChat({
  settings,
  model,
  messages,
  temperature,
  signal,
  onToken,
}: StreamChatOptions): Promise<string> {
  if (!model) {
    throw new Error('Kein Ollama-Modell ausgewählt. Bitte wähle zuerst ein installiertes Modell in der Seitenleiste.');
  }

  const endpoint = resolveOllamaEndpoint(settings, '/api/chat');
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        options: {
          temperature,
        },
      }),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw formatFetchError(err, endpoint, settings);
  }

  if (!response.ok) {
    if (response.status === 404 && settings.useProxy) {
      throw new Error(
        `HTTP 404 unter ${endpoint}: Kein Vite-Proxy aktiv. Deaktiviere in den Einstellungen „Lokalen Vite-Proxy verwenden“.`
      );
    }
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Ollama-Fehler (HTTP ${response.status} unter ${endpoint}): ${errText || 'Das Modell konnte nicht antworten.'}`
    );
  }

  if (!response.body) {
    throw new Error('Ollama hat keinen Streaming-Body zurückgegeben.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        try {
          const parsed = JSON.parse(line) as {
            message?: { content?: string };
            response?: string;
            error?: string;
            done?: boolean;
          };
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          const chunk = parsed.message?.content ?? parsed.response ?? '';
          if (chunk) {
            fullText += chunk;
            onToken(chunk, fullText);
          }
        } catch (parseErr) {
          if (parseErr instanceof Error && !line.startsWith('{')) {
            continue;
          }
          if (parseErr instanceof Error && parseErr.message && line.includes('"error"')) {
            throw parseErr;
          }
        }
      }
    }

    const trailing = buffer.trim();
    if (trailing) {
      try {
        const parsed = JSON.parse(trailing) as { message?: { content?: string }; error?: string };
        if (parsed.error) throw new Error(parsed.error);
        const chunk = parsed.message?.content ?? '';
        if (chunk) {
          fullText += chunk;
          onToken(chunk, fullText);
        }
      } catch {
        // ignore partial trailing JSON
      }
    }
  } finally {
    reader.releaseLock();
  }

  return fullText;
}
