import { UpperCasePipe } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, computed, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import QRCode from 'qrcode';
import { TranslatePipe } from '../../core/translate.pipe';
import { LanguageSelector } from '../../shared/language-selector/language-selector';

export type ContentType =
  | 'url' | 'text' | 'pdf' | 'image' | 'app' | 'whatsapp' | 'youtube' | 'instagram'
  | 'vcard' | 'map' | 'wifi' | 'audio' | 'facebook' | 'telegram' | 'email'
  | 'booking' | 'phone' | 'pptx' | 'smart';

export type CustomTab = 'frames' | 'shapes' | 'logo' | 'level';
export type FrameId = 'none' | 'rounded' | 'circle' | 'ticket' | 'sticker' | 'polaroid' | 'custom';
export type ShapeId = 'square' | 'rounded' | 'dots' | 'circles' | 'diamond' | 'star' | 'triangle' | 'hex' | 'classy' | 'fluid';
export type EcLevel = 'L' | 'M' | 'Q' | 'H';
export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'svg';

interface FieldDef {
  key: string;
  labelKey: string;
  kind: 'text' | 'textarea' | 'url' | 'password' | 'select' | 'file';
  options?: readonly string[];
}

interface TypeDef {
  id: ContentType;
  icon: string;
  labelKey: string;
  fields: readonly FieldDef[];
}

const F = {
  url: { key: 'url', labelKey: 'tools.qrCode.field.url', kind: 'url' },
  text: { key: 'text', labelKey: 'tools.qrCode.field.text', kind: 'textarea' },
  file: { key: 'file', labelKey: 'tools.qrCode.field.file', kind: 'file' },
  name: { key: 'name', labelKey: 'tools.qrCode.field.name', kind: 'text' },
  phone: { key: 'phone', labelKey: 'tools.qrCode.field.phone', kind: 'text' },
  email: { key: 'email', labelKey: 'tools.qrCode.field.email', kind: 'text' },
  subject: { key: 'subject', labelKey: 'tools.qrCode.field.subject', kind: 'text' },
  message: { key: 'message', labelKey: 'tools.qrCode.field.message', kind: 'textarea' },
  ssid: { key: 'ssid', labelKey: 'tools.qrCode.field.ssid', kind: 'text' },
  password: { key: 'password', labelKey: 'tools.qrCode.field.password', kind: 'password' },
  username: { key: 'username', labelKey: 'tools.qrCode.field.username', kind: 'text' },
  org: { key: 'org', labelKey: 'tools.qrCode.field.org', kind: 'text' },
  lat: { key: 'lat', labelKey: 'tools.qrCode.field.lat', kind: 'text' },
  lng: { key: 'lng', labelKey: 'tools.qrCode.field.lng', kind: 'text' },
  encryption: {
    key: 'encryption', labelKey: 'tools.qrCode.field.encryption', kind: 'select',
    options: ['WPA', 'WEP', 'nopass']
  },
  hidden: {
    key: 'hidden', labelKey: 'tools.qrCode.field.hidden', kind: 'select',
    options: ['false', 'true']
  }
} as const satisfies Record<string, FieldDef>;

const CONTENT_TYPES: readonly TypeDef[] = [
  { id: 'url', icon: '🔗', labelKey: 'tools.qrCode.type.url', fields: [F.url] },
  { id: 'text', icon: '≡', labelKey: 'tools.qrCode.type.text', fields: [F.text] },
  { id: 'pdf', icon: '📄', labelKey: 'tools.qrCode.type.pdf', fields: [F.url, F.file] },
  { id: 'image', icon: '🖼', labelKey: 'tools.qrCode.type.image', fields: [F.url, F.file] },
  { id: 'app', icon: '📱', labelKey: 'tools.qrCode.type.app', fields: [F.url] },
  { id: 'whatsapp', icon: '💬', labelKey: 'tools.qrCode.type.whatsapp', fields: [F.phone, F.message] },
  { id: 'youtube', icon: '▶', labelKey: 'tools.qrCode.type.youtube', fields: [F.url] },
  { id: 'instagram', icon: '◎', labelKey: 'tools.qrCode.type.instagram', fields: [F.username] },
  { id: 'vcard', icon: '👤', labelKey: 'tools.qrCode.type.vcard', fields: [F.name, F.phone, F.email, F.org] },
  { id: 'map', icon: '📍', labelKey: 'tools.qrCode.type.map', fields: [F.lat, F.lng] },
  { id: 'wifi', icon: '📶', labelKey: 'tools.qrCode.type.wifi', fields: [F.ssid, F.password, F.encryption, F.hidden] },
  { id: 'audio', icon: '🎵', labelKey: 'tools.qrCode.type.audio', fields: [F.url, F.file] },
  { id: 'facebook', icon: 'f', labelKey: 'tools.qrCode.type.facebook', fields: [F.url] },
  { id: 'telegram', icon: '✈', labelKey: 'tools.qrCode.type.telegram', fields: [F.username] },
  { id: 'email', icon: '@', labelKey: 'tools.qrCode.type.email', fields: [F.email, F.subject, F.message] },
  { id: 'booking', icon: '📅', labelKey: 'tools.qrCode.type.booking', fields: [F.url] },
  { id: 'phone', icon: '📞', labelKey: 'tools.qrCode.type.phone', fields: [F.phone] },
  { id: 'pptx', icon: '📊', labelKey: 'tools.qrCode.type.pptx', fields: [F.url, F.file] },
  { id: 'smart', icon: '✨', labelKey: 'tools.qrCode.type.smart', fields: [F.url] },
];

const FRAMES: readonly FrameId[] = ['none', 'rounded', 'circle', 'ticket', 'sticker', 'polaroid', 'custom'];
const SHAPES: readonly ShapeId[] = ['square', 'rounded', 'dots', 'circles', 'diamond', 'star', 'triangle', 'hex', 'classy', 'fluid'];
const LEVELS: readonly { id: EcLevel; titleKey: string; descKey: string }[] = [
  { id: 'H', titleKey: 'tools.qrCode.level.best', descKey: 'tools.qrCode.level.bestDesc' },
  { id: 'Q', titleKey: 'tools.qrCode.level.high', descKey: 'tools.qrCode.level.highDesc' },
  { id: 'M', titleKey: 'tools.qrCode.level.medium', descKey: 'tools.qrCode.level.mediumDesc' },
  { id: 'L', titleKey: 'tools.qrCode.level.smallest', descKey: 'tools.qrCode.level.smallestDesc' },
];
const FORMATS: readonly ExportFormat[] = ['png', 'jpeg', 'webp', 'svg'];
const SIZES = [256, 512, 768, 1024];

const imageCache = new Map<string, HTMLImageElement>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached) return Promise.resolve(cached);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
  ctx.fill();
}

function drawModule(ctx: CanvasRenderingContext2D, shape: ShapeId, x: number, y: number, size: number): void {
  const cx = x + size / 2;
  const cy = y + size / 2;
  switch (shape) {
    case 'rounded':
      roundRect(ctx, x + size * 0.05, y + size * 0.05, size * 0.9, size * 0.9, size * 0.3);
      break;
    case 'dots':
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.32, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'circles':
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'diamond':
      ctx.beginPath();
      ctx.moveTo(cx, y + size * 0.04);
      ctx.lineTo(x + size * 0.96, cy);
      ctx.lineTo(cx, y + size * 0.96);
      ctx.lineTo(x + size * 0.04, cy);
      ctx.closePath();
      ctx.fill();
      break;
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? size * 0.52 : size * 0.22;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'triangle':
      ctx.beginPath();
      ctx.moveTo(cx, y + size * 0.05);
      ctx.lineTo(x + size * 0.95, y + size * 0.92);
      ctx.lineTo(x + size * 0.05, y + size * 0.92);
      ctx.closePath();
      ctx.fill();
      break;
    case 'hex':
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const px = cx + Math.cos(a) * size * 0.5;
        const py = cy + Math.sin(a) * size * 0.5;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      break;
    case 'classy':
      roundRect(ctx, x + size * 0.08, y + size * 0.08, size * 0.84, size * 0.84, size * 0.18);
      break;
    case 'fluid':
      roundRect(ctx, x + size * 0.02, y + size * 0.02, size * 0.96, size * 0.96, size * 0.42);
      break;
    default:
      ctx.fillRect(x, y, size, size);
  }
}

@Component({
  selector: 'app-qr-code',
  imports: [FormsModule, UpperCasePipe, RouterLink, TranslatePipe, LanguageSelector],
  templateUrl: './qr-code.html',
  styleUrl: './qr-code.scss'
})
export class QrCodeGenerator {
  protected readonly types = CONTENT_TYPES;
  protected readonly frames = FRAMES;
  protected readonly shapes = SHAPES;
  protected readonly levels = LEVELS;
  protected readonly formats = FORMATS;
  protected readonly sizes = SIZES;

  protected readonly contentType = signal<ContentType>('url');
  protected readonly values = signal<Record<string, string>>({});
  protected readonly fileData = signal<string>('');
  protected readonly activeTab = signal<CustomTab>('frames');
  protected readonly frame = signal<FrameId>('none');
  protected readonly frameColor = signal('#2E8B57');
  protected readonly frameImage = signal<string | null>(null);
  protected readonly shape = signal<ShapeId>('square');
  protected readonly bodyColor = signal('#1E2229');
  protected readonly bgColor = signal('#FFFFFF');
  protected readonly logoImage = signal<string | null>(null);
  protected readonly logoSize = signal(20);
  protected readonly level = signal<EcLevel>('M');
  protected readonly size = signal(512);
  protected readonly format = signal<ExportFormat>('png');
  protected readonly error = signal<string>('');

  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('qrCanvas');
  private renderToken = 0;

  protected readonly currentType = computed(() => CONTENT_TYPES.find(t => t.id === this.contentType())!);

  protected readonly payload = computed(() => buildQrPayload(this.contentType(), this.values(), this.fileData()));

  constructor() {
    afterRenderEffect(() => {
      // Track all inputs that affect the rendered QR code.
      const payload = this.payload();
      const size = this.size();
      const frame = this.frame();
      const frameColor = this.frameColor();
      const frameImage = this.frameImage();
      const shape = this.shape();
      const bodyColor = this.bodyColor();
      const bgColor = this.bgColor();
      const logoImage = this.logoImage();
      const logoSize = this.logoSize();
      const level = this.level();
      const canvas = this.canvasRef()?.nativeElement;
      if (canvas) {
        void this.render(canvas, payload, {
          size, frame, frameColor, frameImage, shape, bodyColor, bgColor, logoImage, logoSize, level
        });
      }
    });
  }

  protected selectType(id: ContentType): void {
    this.contentType.set(id);
    this.values.set({});
    this.fileData.set('');
    this.error.set('');
  }

  protected setField(key: string, value: string): void {
    this.values.update(v => ({ ...v, [key]: value }));
    this.error.set('');
  }

  protected onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      this.error.set('tools.qrCode.fileTooLarge');
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.fileData.set(reader.result);
        this.error.set('');
      }
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  protected onImageUpload(event: Event, target: 'frame' | 'logo'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'frame') this.frameImage.set(reader.result);
        else this.logoImage.set(reader.result);
      }
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  protected removeImage(target: 'frame' | 'logo'): void {
    if (target === 'frame') {
      this.frameImage.set(null);
      if (this.frame() === 'custom') this.frame.set('none');
    } else {
      this.logoImage.set(null);
    }
  }

  protected download(): void {
    const payload = this.payload();
    const canvas = this.canvasRef()?.nativeElement;
    if (!payload || !canvas) return;

    const fmt = this.format();
    let href: string;
    if (fmt === 'svg') {
      const svg = this.buildSvg(payload, canvas.width);
      href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    } else {
      href = canvas.toDataURL(`image/${fmt}`, 0.95);
    }

    const link = document.createElement('a');
    link.href = href;
    link.download = `shiro-qrcode.${fmt}`;
    link.click();
    if (fmt === 'svg') URL.revokeObjectURL(href);
  }

private async render(
    canvas: HTMLCanvasElement,
    payload: string,
    cfg: {
      size: number; frame: FrameId; frameColor: string; frameImage: string | null;
      shape: ShapeId; bodyColor: string; bgColor: string; logoImage: string | null;
      logoSize: number; level: EcLevel;
    }
  ): Promise<void> {
    const token = ++this.renderToken;
    canvas.width = cfg.size;
    canvas.height = cfg.size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cfg.size, cfg.size);

    if (!payload) return;

    let matrix: { size: number; data: Uint8Array };
    try {
      const qr = QRCode.create(payload, { errorCorrectionLevel: cfg.level });
      matrix = qr.modules;
    } catch {
      return;
    }

    const quiet = 4;
    const total = matrix.size + quiet * 2;
    const cell = cfg.size / total;
    const origin = quiet * cell;

    ctx.fillStyle = cfg.bgColor;
    ctx.fillRect(0, 0, cfg.size, cfg.size);

    // Custom uploaded frame image sits behind the QR code.
    if (cfg.frame === 'custom' && cfg.frameImage) {
      try {
        const img = await loadImage(cfg.frameImage);
        if (token !== this.renderToken) return;
        ctx.drawImage(img, 0, 0, cfg.size, cfg.size);
      } catch { /* ignore broken frame */ }
    } else if (cfg.frame !== 'none') {
      this.drawPresetFrame(ctx, cfg.size, cfg.frame, cfg.frameColor);
    }

    ctx.fillStyle = cfg.bodyColor;
    const finder = (fx: number, fy: number) => {
      const x = origin + fx * cell;
      const y = origin + fy * cell;
      ctx.fillRect(x, y, 7 * cell, 7 * cell);
      ctx.fillStyle = cfg.bgColor;
      ctx.fillRect(x + cell, y + cell, 5 * cell, 5 * cell);
      ctx.fillStyle = cfg.bodyColor;
      ctx.fillRect(x + 2 * cell, y + 2 * cell, 3 * cell, 3 * cell);
    };

    const isFinder = (r: number, c: number) =>
      (r < 8 && c < 8) || (r < 8 && c >= matrix.size - 8) || (r >= matrix.size - 8 && c < 8);

    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        if (isFinder(r, c) || !matrix.data[r * matrix.size + c]) continue;
        drawModule(ctx, cfg.shape, origin + c * cell, origin + r * cell, cell);
      }
    }
    finder(0, 0);
    finder(0, matrix.size - 7);
    finder(matrix.size - 7, 0);

    if (cfg.logoImage) {
      try {
        const img = await loadImage(cfg.logoImage);
        if (token !== this.renderToken) return;
        const box = (cfg.size * cfg.logoSize) / 100;
        const x = (cfg.size - box) / 2;
        const y = (cfg.size - box) / 2;
        ctx.fillStyle = cfg.bgColor;
        roundRect(ctx, x - box * 0.08, y - box * 0.08, box * 1.16, box * 1.16, box * 0.2);
        ctx.drawImage(img, x, y, box, box);
      } catch { /* ignore broken logo */ }
    }
  }

  private drawPresetFrame(ctx: CanvasRenderingContext2D, size: number, frame: FrameId, color: string): void {
    const pad = size * 0.035;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4, size * 0.02);
    switch (frame) {
      case 'rounded':
        ctx.beginPath();
        ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, size * 0.08);
        ctx.stroke();
        break;
      case 'circle':
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - pad, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'ticket':
        ctx.setLineDash([size * 0.03, size * 0.02]);
        ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);
        break;
      case 'sticker': {
        ctx.fillStyle = color;
        const spikes = 20;
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const r = i % 2 === 0 ? size * 0.49 : size * 0.455;
          const a = (i * Math.PI) / spikes;
          const x = size / 2 + Math.cos(a) * r;
          const y = size / 2 + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'polaroid':
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(3, size * 0.012);
        ctx.strokeRect(pad, pad, size - pad * 2, size * 0.88);
        break;
    }
    ctx.restore();
  }

  private buildSvg(payload: string, size: number): string {
    const qr = QRCode.create(payload, { errorCorrectionLevel: this.level() });
    const matrix = qr.modules;
    const quiet = 4;
    const total = matrix.size + quiet * 2;
    const cell = size / total;
    const origin = quiet * cell;
    const parts: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
      `<rect width="${size}" height="${size}" fill="${this.bgColor()}"/>`
    ];
    const isFinder = (r: number, c: number) =>
      (r < 8 && c < 8) || (r < 8 && c >= matrix.size - 8) || (r >= matrix.size - 8 && c < 8);
    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        if (isFinder(r, c) || !matrix.data[r * matrix.size + c]) continue;
        const x = origin + c * cell;
        const y = origin + r * cell;
        if (this.shape() === 'dots' || this.shape() === 'circles') {
          parts.push(`<circle cx="${x + cell / 2}" cy="${y + cell / 2}" r="${cell * (this.shape() === 'dots' ? 0.32 : 0.48)}" fill="${this.bodyColor()}"/>`);
        } else {
          const rad = ['rounded', 'classy', 'fluid'].includes(this.shape()) ? cell * 0.25 : 0;
          parts.push(`<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="${rad}" fill="${this.bodyColor()}"/>`);
        }
      }
    }
    const finder = (fx: number, fy: number) => {
      const x = origin + fx * cell;
      const y = origin + fy * cell;
      parts.push(`<rect x="${x}" y="${y}" width="${7 * cell}" height="${7 * cell}" fill="${this.bodyColor()}"/>`);
      parts.push(`<rect x="${x + cell}" y="${y + cell}" width="${5 * cell}" height="${5 * cell}" fill="${this.bgColor()}"/>`);
      parts.push(`<rect x="${x + 2 * cell}" y="${y + 2 * cell}" width="${3 * cell}" height="${3 * cell}" fill="${this.bodyColor()}"/>`);
    };
    finder(0, 0);
    finder(0, matrix.size - 7);
    finder(matrix.size - 7, 0);
    const logo = this.logoImage();
    if (logo) {
      const box = (size * this.logoSize()) / 100;
      const x = (size - box) / 2;
      const y = (size - box) / 2;
      parts.push(`<rect x="${x - box * 0.08}" y="${y - box * 0.08}" width="${box * 1.16}" height="${box * 1.16}" rx="${box * 0.2}" fill="${this.bgColor()}"/>`);
      parts.push(`<image href="${logo}" x="${x}" y="${y}" width="${box}" height="${box}"/>`);
    }
    parts.push('</svg>');
    return parts.join('');
  }
}

export function buildQrPayload(type: ContentType, v: Record<string, string>, fileData: string): string {
    const get = (key: string) => (v[key] ?? '').trim();
    switch (type) {
      case 'url': case 'app': case 'youtube': case 'facebook': case 'booking': case 'smart':
        return get('url');
      case 'text':
        return get('text');
      case 'pdf': case 'image': case 'audio': case 'pptx':
        return fileData || get('url');
      case 'whatsapp': {
        const digits = get('phone').replace(/\D/g, '');
        if (!digits) return '';
        const msg = get('message');
        return `https://wa.me/${digits}${msg ? `?text=${encodeURIComponent(msg)}` : ''}`;
      }
      case 'instagram': {
        const user = get('username').replace(/^@/, '');
        return user ? `https://instagram.com/${encodeURIComponent(user)}` : '';
      }
      case 'telegram': {
        const user = get('username').replace(/^@/, '');
        return user ? `https://t.me/${encodeURIComponent(user)}` : '';
      }
      case 'vcard': {
        const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
        if (get('name')) lines.push(`FN:${get('name')}`);
        if (get('phone')) lines.push(`TEL:${get('phone')}`);
        if (get('email')) lines.push(`EMAIL:${get('email')}`);
        if (get('org')) lines.push(`ORG:${get('org')}`);
        lines.push('END:VCARD');
        return lines.join('\n');
      }
      case 'map': {
        const lat = get('lat');
        const lng = get('lng');
        return lat && lng ? `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}` : '';
      }
      case 'wifi': {
        const ssid = get('ssid');
        if (!ssid) return '';
        const enc = get('encryption') || 'WPA';
        const pass = enc === 'nopass' ? '' : get('password');
        return `WIFI:T:${enc};S:${ssid};P:${pass};H:${get('hidden') || 'false'};;`;
      }
      case 'email': {
        const email = get('email');
        if (!email) return '';
        const params = new URLSearchParams();
        if (get('subject')) params.set('subject', get('subject'));
        if (get('message')) params.set('body', get('message'));
        const q = params.toString();
        return `mailto:${email}${q ? `?${q}` : ''}`;
      }
      case 'phone': {
        const phone = get('phone');
        return phone ? `tel:${phone}` : '';
      }
      default:
        return '';
    }
  }
