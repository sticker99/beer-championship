import { NextResponse } from 'next/server';
import { withinDailyLimit } from '@/lib/dailyLimit';
import { isPhotoStorageAvailable, PHOTOS_NOT_SET_UP, savePhoto } from '@/lib/photos';
import { readJpegBody } from '@/lib/readImageUpload';

const DAILY_UPLOAD_LIMIT = 300;

export async function POST(request: Request) {
  try {
    if (!isPhotoStorageAvailable()) {
      return NextResponse.json({ error: PHOTOS_NOT_SET_UP }, { status: 503 });
    }
    const image = await readJpegBody(request);
    if ('error' in image) return NextResponse.json({ error: image.error }, { status: image.status });

    if (!(await withinDailyLimit('photo-upload', DAILY_UPLOAD_LIMIT))) {
      return NextResponse.json({ error: 'Daily photo upload limit reached. Try again tomorrow.' }, { status: 429 });
    }

    return NextResponse.json({ url: await savePhoto(image.bytes) });
  } catch (error) {
    console.error('[photo] upload failed', error);
    return NextResponse.json({ error: 'Failed to upload the photo' }, { status: 500 });
  }
}
