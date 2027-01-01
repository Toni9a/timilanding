import { NextRequest, NextResponse } from 'next/server';
import { spotifyGet, SPOTIFY_CACHE_HEADERS } from '@/lib/spotify-server';

// Track positions ({ trackId: 1, ... }) for the album that contains the given track.
export async function GET(req: NextRequest) {
  const trackId = req.nextUrl.searchParams.get('trackId') ?? '';
  if (!/^[A-Za-z0-9]{22}$/.test(trackId)) {
    return NextResponse.json({ error: 'A valid trackId is required' }, { status: 400 });
  }

  try {
    const albumId = (await spotifyGet(`tracks/${trackId}`)).album?.id;
    const tracks: { id: string }[] = albumId ? (await spotifyGet(`albums/${albumId}/tracks?limit=50`)).items ?? [] : [];
    return NextResponse.json(
      { order: Object.fromEntries(tracks.map((t, i) => [t.id, i + 1])) },
      { headers: SPOTIFY_CACHE_HEADERS }
    );
  } catch (error) {
    console.error('Spotify track order lookup failed:', error);
    return NextResponse.json({ error: 'Spotify lookup failed' }, { status: 502 });
  }
}
