// Server-only: import this from API routes, never from a client component, or the secret ships to visitors.
// The fallbacks keep the site working until the key is reset and set as env vars on Vercel.
const CLIENT_ID = process.env.SPOTIFY_EXPLORE_CLIENT_ID || '71aaa9d3176b4a9a9ce43d750b65a510';
const CLIENT_SECRET = process.env.SPOTIFY_EXPLORE_CLIENT_SECRET || 'e40a80fcb3fb4a0aa51801e5005d0f6f';

let cached: { token: string; expiresAt: number } | null = null;

async function getToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`,
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Spotify token request failed: ${res.status}`);
  const data = await res.json();
  cached = { token: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };
  return cached.token;
}

export async function spotifyGet(path: string) {
  const res = await fetch(`https://api.spotify.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${await getToken()}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Spotify request failed: ${res.status}`);
  return res.json();
}

// Album data barely changes, so let Vercel's CDN answer repeat searches.
export const SPOTIFY_CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' };
