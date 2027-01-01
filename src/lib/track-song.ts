declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

interface TrackedSong {
  songName: string;
  artistName: string;
  videoNo: number;
}

// song_play: audio started in the site's own player
// song_video_open: the song's TikTok was opened in a new tab
type SongEvent = 'song_play' | 'song_video_open';

// Sends the event to Google Analytics (the tag is in app/layout.tsx).
// To break it down by song in GA reports, register song_name and artist_name as
// event-scoped custom dimensions in GA Admin. GA only fills them in from then on.
export function trackSong(event: SongEvent, { songName, artistName, videoNo }: TrackedSong) {
  window.gtag?.('event', event, {
    song_name: songName,
    artist_name: artistName,
    video_no: videoNo,
  });
}
