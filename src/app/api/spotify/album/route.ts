import { NextRequest, NextResponse } from 'next/server';
import { spotifyGet, SPOTIFY_CACHE_HEADERS } from '@/lib/spotify-server';

// Cover image and Spotify link for an album, used by the Explore page.
export async function GET(req: NextRequest) {
  const album = req.nextUrl.searchParams.get('album')?.trim().slice(0, 200);
  const artist = req.nextUrl.searchParams.get('artist')?.trim().slice(0, 200);
  if (!album || !artist) {
    return NextResponse.json({ error: 'album and artist are required' }, { status: 400 });
  }

  try {
    const q = encodeURIComponent(`album:${album} artist:${artist}`);
    const match = (await spotifyGet(`search?q=${q}&type=album&limit=1`)).albums?.items?.[0];
    return NextResponse.json(
      { coverUrl: match?.images?.[0]?.url ?? null, spotifyUrl: match?.external_urls?.spotify ?? null },
      { headers: SPOTIFY_CACHE_HEADERS }
    );
  } catch (error) {
    console.error('Spotify album lookup failed:', error);
    return NextResponse.json({ error: 'Spotify lookup failed' }, { status: 502 });
  }
}
