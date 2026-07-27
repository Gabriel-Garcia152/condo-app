const IMAGE_SIGNATURES: Array<{
  mime: string;
  bytes: number[];
  mask?: number[];
}> = [
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] },
  { mime: 'image/bmp', bytes: [0x42, 0x4d] },
  { mime: 'image/tiff', bytes: [0x49, 0x49, 0x2a, 0x00] },
  { mime: 'image/tiff', bytes: [0x4d, 0x4d, 0x00, 0x2a] },
  {
    mime: 'image/heic',
    bytes: [
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
    ],
  },
  {
    mime: 'image/heif',
    bytes: [
      0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
    ],
  },
];

const ALLOWED_MIMES = new Set(IMAGE_SIGNATURES.map((s) => s.mime));

export function isAllowedImage(buffer: Buffer): boolean {
  for (const sig of IMAGE_SIGNATURES) {
    if (buffer.length < sig.bytes.length) continue;
    const match = sig.bytes.every((byte, i) => buffer[i] === byte);
    if (match) return ALLOWED_MIMES.has(sig.mime);
  }
  return false;
}

export function detectImageMime(buffer: Buffer): string | null {
  for (const sig of IMAGE_SIGNATURES) {
    if (buffer.length < sig.bytes.length) continue;
    const match = sig.bytes.every((byte, i) => buffer[i] === byte);
    if (match) return sig.mime;
  }
  return null;
}
