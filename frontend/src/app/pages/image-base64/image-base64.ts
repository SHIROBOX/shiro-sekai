import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../core/translate.pipe';
import { CopyButton } from '../../shared/copy-button/copy-button';
import { LanguageSelector } from '../../shared/language-selector/language-selector';

export type ImageBase64Mode = 'toBase64' | 'toImage';

export interface ToolError {
  key: string;
  params?: Record<string, string | number>;
}

export interface DecodedImageInfo {
  name: string;
  size: string;
  format: string;
  mime: string;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp']);
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const DATA_URL_RE = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is;

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Detects a supported raster image MIME type from its leading magic bytes. */
export function detectImageMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.length >= 6 && (bytes[0] === 0x47 || bytes[0] === 0x67) && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'image/bmp';
  }
  return null;
}

@Component({
  selector: 'app-image-base64',
  imports: [FormsModule, RouterLink, TranslatePipe, CopyButton, LanguageSelector],
  templateUrl: './image-base64.html',
  styleUrl: './image-base64.scss'
})
export class ImageBase64Tool {
  protected readonly mode = signal<ImageBase64Mode>('toBase64');
  protected readonly dragging = signal(false);
  protected readonly encodedUrl = signal('');
  protected readonly encodedMeta = signal('');
  protected readonly base64Input = signal('');
  protected readonly decodedUrl = signal('');
  protected readonly decodedInfo = signal<DecodedImageInfo | null>(null);
  protected readonly error = signal<ToolError | null>(null);

  protected setMode(mode: ImageBase64Mode): void {
    if (this.mode() === mode) return;
    this.mode.set(mode);
    this.clear();
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.readFile(file);
  }

  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.readFile(file);
    input.value = '';
  }

  protected convert(): void {
    const raw = this.base64Input().trim();
    if (!raw) {
      this.error.set({ key: 'tools.imageBase64.invalid' });
      return;
    }

    try {
      let base64: string;
      let mime: string | null = null;

      const dataUrlMatch = DATA_URL_RE.exec(raw);
      if (dataUrlMatch) {
        mime = dataUrlMatch[1].toLowerCase();
        base64 = dataUrlMatch[2].replace(/\s+/g, '');
      } else {
        base64 = raw.replace(/\s+/g, '');
      }

      if (!base64 || !BASE64_RE.test(base64) || base64.length % 4 === 1) {
        this.error.set({ key: 'tools.imageBase64.invalid' });
        return;
      }

      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

      const detected = detectImageMime(bytes);
      const finalMime = mime ?? detected;
      if (!finalMime || !ALLOWED_MIMES.has(finalMime) || (detected && mime && detected !== mime)) {
        this.error.set({ key: 'tools.imageBase64.unsupported' });
        return;
      }

      const ext = EXTENSIONS[finalMime] ?? 'png';
      this.decodedUrl.set(`data:${finalMime};base64,${base64}`);
      this.decodedInfo.set({
        name: `image-base64.${ext}`,
        size: formatBytes(bytes.length),
        format: ext.toUpperCase(),
        mime: finalMime
      });
      this.error.set(null);
    } catch {
      this.error.set({ key: 'tools.imageBase64.invalid' });
    }
  }

  protected download(): void {
    const url = this.decodedUrl();
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = this.decodedInfo()?.name ?? 'image-base64.png';
    link.click();
  }

  protected clear(): void {
    this.encodedUrl.set('');
    this.encodedMeta.set('');
    this.base64Input.set('');
    this.decodedUrl.set('');
    this.decodedInfo.set(null);
    this.dragging.set(false);
    this.error.set(null);
  }

  private readFile(file: File): void {
    if (file.size > MAX_FILE_BYTES) {
      this.error.set({ key: 'tools.imageBase64.tooLarge', params: { size: 5 } });
      return;
    }
    if (!ALLOWED_MIMES.has(file.type)) {
      this.error.set({ key: 'tools.imageBase64.unsupported' });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        this.error.set({ key: 'tools.imageBase64.invalid' });
        return;
      }
      this.encodedUrl.set(reader.result);
      this.encodedMeta.set(`${file.name} · ${file.type} · ${Math.max(1, Math.round(file.size / 1024))} KB`);
      this.error.set(null);
    };
    reader.onerror = () => this.error.set({ key: 'tools.imageBase64.invalid' });
    reader.readAsDataURL(file);
  }
}
