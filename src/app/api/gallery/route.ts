import { NextResponse } from 'next/server';
import { isPhotoList, readPhotos, shippedPhotos, writePhotos } from '@/lib/gallery-store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    return NextResponse.json(await readPhotos());
  } catch (error) {
    console.error('Gallery read error:', error);
    // The editor must not load an old list, because saving it would overwrite newer changes.
    if (new URL(req.url).searchParams.has('edit')) {
      return NextResponse.json({ error: 'Could not load the saved gallery' }, { status: 502 });
    }
    return NextResponse.json(shippedPhotos);
  }
}

export async function POST(req: Request) {
  const photos = await req.json().catch(() => null);
  if (!isPhotoList(photos)) {
    return NextResponse.json({ error: 'That is not a valid photo list' }, { status: 400 });
  }
  try {
    await writePhotos(photos);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Gallery save error:', error);
    return NextResponse.json({ error: 'Could not save the gallery' }, { status: 502 });
  }
}
