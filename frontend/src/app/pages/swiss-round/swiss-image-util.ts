const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
]);

const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10 MB pre-compression limit

export async function readAndPrepareImageFile(
  file: File,
  maxDimension = 1200
): Promise<string> {
  if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
    throw new Error('INVALID_IMAGE_FORMAT');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('IMAGE_TOO_LARGE');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('IMAGE_READ_FAILED'));
      }
    };
    reader.onerror = () => reject(new Error('IMAGE_READ_FAILED'));
    reader.readAsDataURL(file);
  });

  if (file.type.toLowerCase() === 'image/gif') {
    return rawDataUrl;
  }

  return compressIfOversized(rawDataUrl, maxDimension, file.type.toLowerCase());
}

function compressIfOversized(
  dataUrl: string,
  maxDimension: number,
  mimeType: string
): Promise<string> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(dataUrl);
  }

  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const needsResize = img.width > maxDimension || img.height > maxDimension;
      const needsByteTrim = dataUrl.length > 900_000;
      if (!needsResize && !needsByteTrim) {
        resolve(dataUrl);
        return;
      }

      const scale = needsResize
        ? Math.min(maxDimension / img.width, maxDimension / img.height)
        : 1;
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputMime = mimeType === 'image/png' && dataUrl.length < 700_000
        ? 'image/png'
        : 'image/jpeg';
      resolve(canvas.toDataURL(outputMime, 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function downloadImageDataUrl(doc: Document, dataUrl: string, filename: string): void {
  if (!dataUrl) return;
  const link = doc.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.click();
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
