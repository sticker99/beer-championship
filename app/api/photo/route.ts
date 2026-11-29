import { NextResponse } from 'next/server';
import { withinDailyLimit } from '@/lib/dailyLimit';
import { isPhotoStorageAvailable, PHOTOS_NOT_SET_UP, savePhoto } from '@/lib/photos';
import { readJpegBody } from '@/lib/readImageUpload';

const DAILY_UPLOAD_LIMIT = 300;

export async function POST(request: Request) {
  try {
    if (!isPhotoStorageAvailable()) {
      console.error(
        '[photo] storage not set up: this deployment has neither BLOB_STORE_ID nor BLOB_READ_WRITE_TOKEN. ' +
        'Connect a Blob store to the Vercel project that serves this address, then redeploy.'
      );
      return NextResponse.json({ error: PHOTOS_NOT_SET_UP }, { status: 503 });
    }
    const image = await readJpegBody(request);
    if ('error' in image) {
      console.warn(`[photo] upload rejected (${image.status}): ${image.error}`);
      return NextResponse.json({ error: image.error }, { status: image.status });
    }

    if (!(await withinDailyLimit('photo-upload', DAILY_UPLOAD_LIMIT))) {
      console.warn(`[photo] daily upload limit of ${DAILY_UPLOAD_LIMIT} reached`);
      return NextResponse.json({ error: 'Daily photo upload limit reached. Try again tomorrow.' }, { status: 429 });
    }

    return NextResponse.json({ url: await savePhoto(image.bytes) });
  } catch (error) {
    console.error('[photo] upload failed', error);
    return NextResponse.json({ error: 'Failed to upload the photo' }, { status: 500 });
  }
}
