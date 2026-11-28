// Shrinks a photo in the browser before upload. Re-encoding through a canvas
// also drops the original file's metadata, including any location.

const TARGET_BYTES = 200 * 1024;
const LIMIT_BYTES = 300 * 1024;
const ATTEMPTS = [
  { side: 1024, quality: 0.8 },
  { side: 1024, quality: 0.65 },
  { side: 800, quality: 0.65 },
  { side: 640, quality: 0.6 },
];

const UNREADABLE = 'Couldn’t read that image. Try taking the photo again, or choose a JPEG or PNG.';

async function decode(file: File): Promise<ImageBitmap> {
  try {
    // Applies the camera's rotation flag, so portrait photos stay upright.
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(UNREADABLE);
  }
}

function encode(source: ImageBitmap, maxSide: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error(UNREADABLE));
  context.fillStyle = '#fff'; // JPEG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error(UNREADABLE))), 'image/jpeg', quality)
  );
}

export async function compressImage(file: File): Promise<Blob> {
  const source = await decode(file);
  try {
    let result: Blob | null = null;
    for (const { side, quality } of ATTEMPTS) {
      result = await encode(source, side, quality);
      if (result.size <= TARGET_BYTES) return result;
    }
    if (result && result.size <= LIMIT_BYTES) return result;
    throw new Error('That photo is too detailed to shrink. Try retaking it a bit closer.');
  } finally {
    source.close();
  }
}
