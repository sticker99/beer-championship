// The only server code that talks to photo storage, so it can be swapped later.
// Photos go to a public Vercel Blob store. Without Blob credentials, local
// development keeps them in memory; production reports an error instead.
import { del, put } from '@vercel/blob';

export const MAX_PHOTO_BYTES = 300 * 1024;
export const PHOTOS_NOT_SET_UP = 'Photo storage is not set up yet';

const isBlobConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const canUseMemory = () => !isBlobConfigured() && process.env.NODE_ENV !== 'production';

const LOCAL_URL = /^\/api\/photo\/local-[0-9a-f-]{36}$/;

const globalForPhotos = globalThis as unknown as { beerLocalPhotos?: Map<string, Uint8Array> };
const localPhotos = (globalForPhotos.beerLocalPhotos ??= new Map<string, Uint8Array>());

export function isPhotoStorageAvailable() {
  return isBlobConfigured() || canUseMemory();
}

export async function savePhoto(bytes: Uint8Array): Promise<string> {
  if (canUseMemory()) {
    const name = `local-${crypto.randomUUID()}`;
    localPhotos.set(name, bytes);
    return `/api/photo/${name}`;
  }
  const blob = await put('beers/photo.jpg', Buffer.from(bytes), {
    access: 'public',
    addRandomSuffix: true,
    contentType: 'image/jpeg',
  });
  return blob.url;
}

// The store's ID is also the first part of its public hostname.
function ownStoreHost(): string | null {
  const id = process.env.BLOB_STORE_ID?.replace(/^store_/, '')
    ?? process.env.BLOB_READ_WRITE_TOKEN?.split('_')[3];
  return id ? `${id.toLowerCase()}.public.blob.vercel-storage.com` : null;
}

// Beer lists come from the browser, so only accept photos this app stored.
export function isOwnPhotoUrl(value: string): boolean {
  if (canUseMemory()) return LOCAL_URL.test(value);
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === ownStoreHost() && url.pathname.startsWith('/beers/');
  } catch {
    return false;
  }
}

export async function deletePhoto(url: string): Promise<void> {
  if (!isOwnPhotoUrl(url)) return;
  if (canUseMemory()) {
    localPhotos.delete(url.split('/').pop()!);
    return;
  }
  await del(url);
}

export function readLocalPhoto(name: string): Uint8Array | null {
  return canUseMemory() ? localPhotos.get(name) ?? null : null;
}
