import { readLocalPhoto } from '@/lib/photos';

// Serves photos held in memory during local development only. Deployed photos
// are served directly by Vercel Blob.
export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  const bytes = readLocalPhoto((await params).name);
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(bytes), { headers: { 'Content-Type': 'image/jpeg' } });
}
