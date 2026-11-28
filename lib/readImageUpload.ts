// Reads a raw JPEG request body, checking its size and file signature.
import { MAX_PHOTO_BYTES } from './photos';

export async function readJpegBody(request: Request): Promise<{ bytes: Uint8Array } | { error: string; status: number }> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_PHOTO_BYTES) {
    return { error: 'That photo is too large', status: 413 };
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_PHOTO_BYTES) return { error: 'That photo is too large', status: 413 };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return { error: 'The photo must be a JPEG', status: 415 };
  }
  return { bytes };
}
