import { NextResponse } from 'next/server';
import { readPhotos, storePicture, writePhotos, type GalleryPhoto } from '@/lib/gallery-store';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** One picture per request, already shrunk by the editor: Vercel refuses requests over 4.5 MB. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const w = Number(form?.get('w'));
  const h = Number(form?.get('h'));
  if (!(file instanceof File) || !TYPES.includes(file.type) || !(w > 0) || !(h > 0)) {
    return NextResponse.json({ error: 'That is not a picture the gallery can use' }, { status: 400 });
  }
  try {
    const photos = await readPhotos();
    const src = await storePicture(file.name, file.type, await file.arrayBuffer());
    const photo: GalleryPhoto = { src, caption: '', hidden: false, w: Math.round(w), h: Math.round(h), votes: 0 };
    await writePhotos([...photos, photo]);
    return NextResponse.json({ photo });
  } catch (error) {
    console.error('Gallery upload error:', error);
    return NextResponse.json({ error: 'Could not store the picture' }, { status: 502 });
  }
}
