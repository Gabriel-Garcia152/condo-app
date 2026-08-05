import { isAllowedImage, detectImageMime } from './file-type.util';

const CASES: Array<{ bytes: number[]; mime: string }> = [
  { bytes: [0xff, 0xd8, 0xff], mime: 'image/jpeg' },
  { bytes: [0x89, 0x50, 0x4e, 0x47], mime: 'image/png' },
  { bytes: [0x47, 0x49, 0x46, 0x38], mime: 'image/gif' },
  { bytes: [0x52, 0x49, 0x46, 0x46], mime: 'image/webp' },
  { bytes: [0x42, 0x4d], mime: 'image/bmp' },
  { bytes: [0x49, 0x49, 0x2a, 0x00], mime: 'image/tiff' },
  { bytes: [0x4d, 0x4d, 0x00, 0x2a], mime: 'image/tiff' },
  {
    bytes: [
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
    ],
    mime: 'image/heic',
  },
  {
    bytes: [
      0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
    ],
    mime: 'image/heif',
  },
];

describe('file-type util', () => {
  it.each(CASES)('detects $mime', ({ bytes, mime }) => {
    expect(detectImageMime(Buffer.from(bytes))).toBe(mime);
    expect(isAllowedImage(Buffer.from(bytes))).toBe(true);
  });

  it('returns null for an empty buffer', () => {
    expect(detectImageMime(Buffer.alloc(0))).toBeNull();
    expect(isAllowedImage(Buffer.alloc(0))).toBe(false);
  });

  it('returns null for a buffer shorter than a signature', () => {
    expect(detectImageMime(Buffer.from([0xff, 0xd8]))).toBeNull();
  });

  it('returns null for unrecognized content', () => {
    const text = Buffer.from('plain text content');
    expect(detectImageMime(text)).toBeNull();
    expect(isAllowedImage(text)).toBe(false);
  });

  it('detects a real PNG with a header/body', () => {
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00,
    ]);
    expect(detectImageMime(png)).toBe('image/png');
    expect(isAllowedImage(png)).toBe(true);
  });
});
