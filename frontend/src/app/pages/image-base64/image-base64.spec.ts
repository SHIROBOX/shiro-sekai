import { detectImageMime } from './image-base64';

describe('detectImageMime', () => {
  it('detects PNG magic bytes', () => {
    expect(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
  });

  it('detects JPEG magic bytes', () => {
    expect(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
  });

  it('returns null for unknown bytes', () => {
    expect(detectImageMime(new Uint8Array([0, 1, 2, 3]))).toBeNull();
  });
});
