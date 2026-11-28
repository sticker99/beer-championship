// Photos stay in the browser until the host saves the lineup, so an abandoned
// setup leaves nothing in storage.

export interface PendingPhoto {
  blob: Blob;
  previewUrl: string;
}

// Uploads one at a time to keep each request small. `onUploaded` records each
// success straight away, so retrying after a failure skips finished photos.
export async function uploadPendingPhotos<T extends { id: string; photoUrl?: string; pendingPhoto?: PendingPhoto }>(
  beers: T[],
  onUploaded: (beerId: string, photoUrl: string) => void,
): Promise<Omit<T, 'pendingPhoto'>[]> {
  const result: Omit<T, 'pendingPhoto'>[] = [];
  for (const { pendingPhoto, ...beer } of beers) {
    if (!pendingPhoto) {
      result.push(beer);
      continue;
    }
    const res = await fetch('/api/photo', {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: pendingPhoto.blob,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) throw new Error(data.error || 'A photo failed to upload');
    onUploaded(beer.id, data.url);
    result.push({ ...beer, photoUrl: data.url });
  }
  return result;
}
