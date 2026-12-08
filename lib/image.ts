/** True only if the bytes really are a JPEG, PNG or WebP image (checks the file signature, not the claimed type). */
export function isImage(b: Buffer): boolean {
  const jpeg = b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = b.length >= 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP";
  return jpeg || png || webp;
}

export function imageMime(b: Buffer): string {
  if (b[0] === 0xff) return "image/jpeg";
  if (b[0] === 0x89) return "image/png";
  return "image/webp";
}
