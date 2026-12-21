/* Direct-to-disk saves via the File System Access API with a seamless
 * download fallback (0523). The picker and downloader are injectable so the
 * fallback matrix is testable in Node.
 */

export interface WritableFileLike {
  write(data: string | Uint8Array | Blob): Promise<void>;
  close(): Promise<void>;
}

export interface FileHandleLike {
  name?: string;
  createWritable(): Promise<WritableFileLike>;
}

export interface SaveFilePickerOptionsLike {
  suggestedName?: string;
  types?: Array<{ description: string; accept: Record<string, string[]> }>;
}

export type ShowSaveFilePickerLike = (options?: SaveFilePickerOptionsLike) => Promise<FileHandleLike>;

export interface SaveBytesOptions {
  fileName: string;
  bytes: Uint8Array;
  mime?: string;
  /** `globalThis.showSaveFilePicker` in the browser; null/undefined falls back to download. */
  showSaveFilePicker?: ShowSaveFilePickerLike | null | undefined;
  /** Download fallback (e.g. zip.ts downloadBytes); omitted means "no way to save". */
  download?: (name: string, bytes: Uint8Array, mime: string) => void;
}

export interface SaveBytesResult {
  method: 'fs-access' | 'download' | 'none';
  fileName: string;
  bytes: number;
  cancelled?: boolean;
  error?: string;
}

function mimeFor(fileName: string, fallback: string): string {
  if (/\.json$/i.test(fileName)) return 'application/json';
  if (/\.zip$/i.test(fileName)) return 'application/zip';
  if (/\.csv$/i.test(fileName)) return 'text/csv';
  if (/\.(png|jpg|jpeg|webp)$/i.test(fileName)) return 'image/' + (fileName.split('.').pop() ?? '').toLowerCase().replace('jpg', 'jpeg');
  return fallback;
}

/**
 * Save bytes to disk. Order: File System Access picker (when available) →
 * download fallback. A user-cancelled picker is respected (no surprise
 * download); every other picker failure falls back silently.
 */
export async function saveBytesWithFallback(options: SaveBytesOptions): Promise<SaveBytesResult> {
  const fileName = String(options.fileName || 'download.bin');
  const mime = options.mime ?? mimeFor(fileName, 'application/octet-stream');
  const bytes = options.bytes;
  const picker = options.showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      const handle = await picker({ suggestedName: fileName, types: [{ description: 'Schemarick backup', accept: { [mime]: ['.' + (fileName.split('.').pop() || 'bin')] } }] });
      const writable = await handle.createWritable();
      await writable.write(bytes);
      await writable.close();
      return { method: 'fs-access', fileName: handle.name || fileName, bytes: bytes.byteLength };
    } catch (error) {
      const name = error && typeof error === 'object' && 'name' in error ? String((error as { name: unknown }).name) : '';
      if (name === 'AbortError') return { method: 'none', fileName, bytes: bytes.byteLength, cancelled: true, error: 'Save cancelled.' };
      // NotAllowedError / SecurityError / missing user gesture → download fallback.
    }
  }
  if (typeof options.download === 'function') {
    try {
      options.download(fileName, bytes, mime);
      return { method: 'download', fileName, bytes: bytes.byteLength };
    } catch (error) {
      return { method: 'none', fileName, bytes: bytes.byteLength, error: error instanceof Error ? error.message : String(error) };
    }
  }
  return { method: 'none', fileName, bytes: bytes.byteLength, error: 'No file save mechanism is available.' };
}
