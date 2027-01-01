// src/components/AdminDashboard.tsx
'use client';

import { useState, useEffect, useRef } from 'react';

interface AdminDashboardProps {
  onLogout: () => void;
}

interface Performance {
  id: string;
  videoNumber: number;
  songName: string;
  artistName: string;
  albumName: string;
  videoLength: string;
  createdAt: string;
  uploadDate?: string;
  yesOrNo: boolean;
}

interface SearchResult {
  id: string;
  name: string;
  artists: { name: string; id: string }[];
  album: { name: string };
  external_urls: { spotify: string };
}

interface RowData {
  id: string;
  videoNumber: string;
  tikTokVideoLink: string;
  songName: string;
  artistName: string;
  albumName: string;
  videoLength: string;
  yesOrNo: string;
  spotifyId: string;
  genres: string;
  genreSource?: string; // set when genres came from past entries instead of Spotify
  uuid: string;
  status: 'pending' | 'success' | 'error';
  matches?: SearchResult[]; // this row's Spotify results, so Next works per row
  matchIndex?: number;
  fetchNote?: string; // progress or problem shown under the song name
}

interface SongGroup {
  videoNumber: string;
  tikTokVideoLink: string;
  videoLength: string;
  yesOrNo: string;
  artist: string;
  songs: string;
}

interface PastPerformance {
  songName: string | null;
  artistName: string | null;
  mainGenre: string | null;
  subGenre: string | null;
  otherGenres: string[] | null;
}

const normalise = (s: string | null | undefined) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const splitArtists = (s: string | null | undefined) =>
  (s || '').split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i).map(normalise).filter(Boolean);

const artistNames = (track: SearchResult) => track.artists.map(a => a.name).join(', ');

// One song per line, or commas when everything is on a single line.
// Using lines leaves commas alone, for titles that contain one.
function parseSongList(text: string): string[] {
  const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
  return lines.length === 1 ? lines[0].split(',').map(s => s.trim()).filter(Boolean) : lines;
}

// Loose on purpose: "feather" matches "Feather (feat. ...)", but a different song doesn't.
function titleLooksRight(typed: string, found: string): boolean {
  const a = normalise(typed);
  const b = normalise(found);
  if (!a || !b) return typed.trim().toLowerCase() === found.trim().toLowerCase();
  return a.includes(b) || b.includes(a);
}

const groupFieldStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '8px',
  border: '1px solid #ddd',
  borderRadius: '4px',
  background: 'white',
  color: '#2c3e50'
} as const;
const groupLabelStyle = {
  display: 'block',
  fontSize: '13px',
  fontWeight: 600,
  color: '#2c3e50'
} as const;

// What Spotify actually matched, so a wrong song stands out while checking the rows
function MatchNote({ row }: { row: RowData }) {
  const base = { width: '150px', marginTop: '4px', fontSize: '11px', lineHeight: 1.35 };
  if (row.fetchNote) {
    return <div style={{ ...base, color: row.status === 'error' ? '#c0392b' : '#5a6473' }}>{row.fetchNote}</div>;
  }
  const index = row.matchIndex || 0;
  const track = row.matches?.[index];
  if (!track) return null;
  const ok = titleLooksRight(row.songName, track.name);
  return (
    <div style={{ ...base, color: ok ? '#1e7e34' : '#a35200', fontWeight: ok ? 400 : 600 }}>
      {ok ? '✓' : '⚠ Check:'} {track.name} ({index + 1} of {row.matches!.length})
    </div>
  );
}

export function AdminDashboard({ onLogout }: AdminDashboardProps) {
  const [recentEntries, setRecentEntries] = useState<Performance[]>([]);
  const [stats, setStats] = useState({ total: 0, today: 0 });
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<RowData[]>([createEmptyRow()]);
  const [processing, setProcessing] = useState(false);
  const [group, setGroup] = useState<SongGroup | null>(null); // null = panel closed
  const [groupProgress, setGroupProgress] = useState<{ done: number; total: number } | null>(null);
  const pastPerformances = useRef<Promise<PastPerformance[]> | null>(null);

  function createEmptyRow(): RowData {
    return {
      id: Math.random().toString(36).substr(2, 9),
      videoNumber: '',
      tikTokVideoLink: '',
      songName: '',
      artistName: '',
      albumName: '',
      videoLength: '',
      yesOrNo: 'no',
      spotifyId: '',
      genres: '',
      uuid: generateUniqueUUID(),
      status: 'pending'
    };
  }

  useEffect(() => {
    loadInitialData();
  }, []);

  async function loadInitialData() {
    try {
      await Promise.all([
        loadRecentEntries(),
        loadStats()
      ]);
    } catch (error) {
      console.error('Error loading initial data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function loadRecentEntries() {
    try {
      const response = await fetch('https://timikeys.up.railway.app/api/v1/performances?q=&page=1&limit=2000');
      if (!response.ok) {
        throw new Error('Failed to fetch recent entries');
      }
      
      const data = await response.json();
      const performances = data.data?.data || [];
      // DEBUG: Check what fields are actually returned
      console.log('🔍 First performance object:', performances[0]);
      console.log('🔍 Available fields:', performances[0] ? Object.keys(performances[0]) : 'No performances');
      
      // Sort by upload date (newest first), fallback to video number if no upload date
      const sortedPerformances = performances
        .sort((a: any, b: any) => {
          // Primary sort: upload date (newest first)
          if (a.uploadDate && b.uploadDate) {
            return new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime();
          }
          
          // If one has upload date and other doesn't, prioritize the one with upload date
          if (a.uploadDate && !b.uploadDate) return -1;
          if (!a.uploadDate && b.uploadDate) return 1;
          
          // Fallback sort: video number (highest first - assuming higher = newer)
          return (b.videoNumber || 0) - (a.videoNumber || 0);
        })
        .slice(0, 5);
      
      setRecentEntries(sortedPerformances);
      console.log('Recent entries loaded and sorted by upload date:', sortedPerformances);
    } catch (error) {
      console.error('Error loading recent entries:', error);
      setRecentEntries([]);
    }
  }

  async function loadStats() {
    try {
      const response = await fetch('/api/admin/stats');
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  }

  // UUID generation (matching CodePen exactly)
  function generateUniqueUUID(): string {
    let dt = new Date().getTime();
    const uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = (dt + Math.random() * 16) % 16 | 0;
      dt = Math.floor(dt / 16);
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
    return uuid.toUpperCase();
  }

  async function fetchVideoLength(tikTokUrl: string): Promise<string | null> {
    const response = await fetch('/api/admin/extract-upload-date', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tikTokUrl })
    });
    if (!response.ok) throw new Error('Failed to get video duration');
    const total = parseInt((await response.json()).duration);
    if (!total) return null;
    return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, '0')}`;
  }

  // Auto-populate video length from TikTok URL
  async function populateVideoLength(rowId: string, tikTokUrl: string) {
    if (!tikTokUrl.trim()) {
      alert('Please enter a TikTok URL first');
      return;
    }

    try {
      setProcessing(true);
      
      const length = await fetchVideoLength(tikTokUrl);
      if (length) updateRowField(rowId, 'videoLength', length);
    } catch (error) {
      console.error('Error getting video length:', error);
      alert('Error: ' + error.message);
    } finally {
      setProcessing(false);
    }
  }

  function patchRow(rowId: string, patch: Partial<RowData>) {
    setRows(prevRows => prevRows.map(row => (row.id === rowId ? { ...row, ...patch } : row)));
  }

  // Put one Spotify result into a row, then its genres
  async function applyTrack(rowId: string, songName: string, tracks: SearchResult[], index: number) {
    const track = tracks[index];
    const artistName = artistNames(track);
    patchRow(rowId, {
      artistName,
      albumName: track.album.name,
      spotifyId: track.id,
      genres: '',
      genreSource: undefined,
      matches: tracks,
      matchIndex: index,
      fetchNote: undefined,
      status: 'success'
    });

    const genres = await fetchArtistGenres(track.artists[0].id);
    const past = genres ? null : await findPastGenres(songName, artistName);
    setRows(prevRows =>
      prevRows.map(row =>
        // Skip if Next moved on to another result, or genres were typed in meanwhile
        row.id === rowId && row.spotifyId === track.id && !row.genres
          ? { ...row, genres: genres || past?.genres || '', genreSource: past?.source }
          : row
      )
    );
  }

  // Look one row up on Spotify. Problems show on the row itself, so a group fetch never stops for them.
  async function fetchRow(rowId: string, songName: string, artistHint = '') {
    patchRow(rowId, { status: 'pending', fetchNote: 'Fetching...' });
    try {
      const response = await fetch('/api/admin/spotify-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `${songName} ${artistHint}`.trim() })
      });
      if (!response.ok) throw new Error(`Search failed: ${response.status}`);

      const tracks: SearchResult[] = (await response.json()).results || [];
      if (tracks.length > 0) {
        await applyTrack(rowId, songName, tracks, 0);
        return;
      }

      // Clear any earlier match so its Spotify id isn't submitted with this song
      patchRow(rowId, {
        spotifyId: '',
        matches: undefined,
        matchIndex: undefined,
        status: 'error',
        fetchNote: 'Not found on Spotify. Fill this row in by hand.'
      });
      const artistName = artistHint || rows.find(r => r.id === rowId)?.artistName || '';
      const past = await findPastGenres(songName, artistName);
      if (past) {
        setRows(prevRows =>
          prevRows.map(row =>
            row.id === rowId && !row.genres ? { ...row, genres: past.genres, genreSource: past.source } : row
          )
        );
      }
    } catch (error) {
      console.error('Error fetching Spotify data:', error);
      patchRow(rowId, { status: 'error', fetchNote: 'Spotify search failed. Press Fetch to try again.' });
    }
  }

  async function fetchSpotifyData(rowId: string, songName: string) {
    if (!songName.trim()) {
      alert('Please enter a song name first');
      return;
    }
    await fetchRow(rowId, songName);
  }

  function toggleGroupPanel() {
    if (group) {
      setGroup(null);
      return;
    }
    // Carry the video over from the last row, so you can do one song and then the rest
    const last = rows[rows.length - 1];
    setGroup({
      videoNumber: last.videoNumber,
      tikTokVideoLink: last.tikTokVideoLink,
      videoLength: last.videoLength,
      yesOrNo: last.yesOrNo,
      artist: '',
      songs: ''
    });
  }

  function updateGroup(field: keyof SongGroup, value: string) {
    setGroup(prev => (prev ? { ...prev, [field]: value } : prev));
  }

  async function groupFetch() {
    if (!group || groupProgress) return;
    const songs = parseSongList(group.songs);
    if (songs.length === 0) return;

    const artist = group.artist.trim();
    const link = group.tikTokVideoLink.trim();
    const newRows: RowData[] = songs.map(songName => ({
      ...createEmptyRow(),
      videoNumber: group.videoNumber,
      tikTokVideoLink: link,
      videoLength: group.videoLength,
      yesOrNo: group.yesOrNo,
      songName,
      artistName: artist,
      fetchNote: 'Waiting...'
    }));

    // Rows go in straight away in the order typed, then fill in place.
    // A last row with no song in it is replaced rather than left behind blank.
    setRows(prevRows => {
      const last = prevRows[prevRows.length - 1];
      const lastIsSpare =
        last && !last.songName.trim() && !last.artistName.trim() && !last.spotifyId &&
        (!last.tikTokVideoLink.trim() || last.tikTokVideoLink.trim() === link);
      return [...(lastIsSpare ? prevRows.slice(0, -1) : prevRows), ...newRows];
    });
    setGroup(null);
    setGroupProgress({ done: 0, total: newRows.length });

    // Same video, so its length only needs reading once
    const lengthLookup =
      link && !group.videoLength.trim()
        ? fetchVideoLength(link)
            .then(length => {
              if (!length) return;
              const ids = new Set(newRows.map(r => r.id));
              setRows(prevRows =>
                prevRows.map(row => (ids.has(row.id) && !row.videoLength ? { ...row, videoLength: length } : row))
              );
            })
            .catch(error => console.error('Error getting video length:', error))
        : null;

    // Three at a time keeps it quick without hitting Spotify's rate limit
    const queue = [...newRows];
    await Promise.all(
      [1, 2, 3].map(async () => {
        for (let row = queue.shift(); row; row = queue.shift()) {
          await fetchRow(row.id, row.songName, artist);
          setGroupProgress(prev => (prev ? { ...prev, done: prev.done + 1 } : prev));
        }
      })
    );
    await lengthLookup;
    setGroupProgress(null);
  }

  async function fetchArtistGenres(artistId: string): Promise<string> {
    try {
      const artistResponse = await fetch('/api/admin/spotify-artist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artistId })
      });
      
      if (artistResponse.ok) {
        const artistData = await artistResponse.json();
        return artistData.genres?.join(', ') || '';
      }
    } catch (error) {
      console.error('Failed to fetch artist genres:', error);
    }
    return '';
  }

  // Fallback when Spotify has no genres: reuse what was typed in for this song,
  // or failing that the most common genres across past entries for the artist.
  async function findPastGenres(songName: string, artistName: string): Promise<{ genres: string; source: string } | null> {
    try {
      // Keep the promise, so a group fetch downloads the list once rather than once per song
      if (!pastPerformances.current) {
        pastPerformances.current = fetch('https://timikeys.up.railway.app/api/v1/performances?page=1&limit=10000')
          .then(async response => {
            if (!response.ok) throw new Error(`Past entries failed: ${response.status}`);
            return (await response.json()).data?.data || [];
          })
          .catch(error => {
            pastPerformances.current = null; // let the next fetch try again
            throw error;
          });
      }
      const past = await pastPerformances.current;
      const genresOf = (p: PastPerformance) =>
        [p.mainGenre, p.subGenre, ...(p.otherGenres || [])].map(g => (g || '').trim()).filter(Boolean);
      const artists = splitArtists(artistName);
      const sharesArtist = (p: PastPerformance) =>
        artists.length === 0 || splitArtists(p.artistName).some(a => artists.includes(a));

      const song = normalise(songName);
      // The same song can appear in several videos; use the entry with the most genres
      const sameSong = past
        .filter(p => normalise(p.songName) === song && sharesArtist(p) && genresOf(p).length)
        .sort((a, b) => genresOf(b).length - genresOf(a).length)[0];
      if (sameSong) {
        return { genres: genresOf(sameSong).join(', '), source: `From your past entry for "${sameSong.songName}"` };
      }

      if (artists.length === 0) return null;
      const counts = new Map<string, number>();
      let entries = 0;
      past.filter(p => splitArtists(p.artistName)[0] === artists[0]).forEach(p => {
        entries++;
        genresOf(p).forEach(g => counts.set(g.toLowerCase(), (counts.get(g.toLowerCase()) || 0) + 1));
      });
      if (!counts.size) return null;
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([g]) => g);
      return { genres: top.join(', '), source: `From ${entries} past ${artistName.split(',')[0].trim()} entr${entries === 1 ? 'y' : 'ies'}` };
    } catch (error) {
      console.error('Failed to look up past genres:', error);
      return null;
    }
  }

  function cycleSpotifyResults(rowId: string) {
    const row = rows.find(r => r.id === rowId);
    if (!row?.matches?.length) {
      alert('No search results for this row. Click "🎵 Fetch" first.');
      return;
    }
    applyTrack(rowId, row.songName, row.matches, ((row.matchIndex || 0) + 1) % row.matches.length);
  }

  function updateRowField(rowId: string, field: string, value: string) {
    setRows(prevRows =>
      prevRows.map(row =>
        row.id === rowId ? { ...row, [field]: value } : row
      )
    );
  }

  function addRow() {
    const lastVideoNumber = Math.max(...rows.map(r => parseInt(r.videoNumber) || 0));
    const newRow = createEmptyRow();
    newRow.videoNumber = (lastVideoNumber + 1).toString();
    setRows([...rows, newRow]);
  }

  function duplicateRow(rowId: string) {
    const sourceRow = rows.find(row => row.id === rowId);
    if (!sourceRow) return;

    const duplicatedRow: RowData = {
      ...sourceRow,
      id: Math.random().toString(36).substr(2, 9),
      uuid: generateUniqueUUID(),
      songName: '',
      artistName: '',
      albumName: '',
      spotifyId: '',
      genres: '',
      genreSource: undefined,
      matches: undefined,
      matchIndex: undefined,
      fetchNote: undefined,
      status: 'pending'
    };

    setRows(prevRows => [...prevRows, duplicatedRow]);
    console.log('Duplicated row with shared video data, new UUID:', duplicatedRow.uuid);
  }

  function deleteRow(rowId: string) {
    if (rows.length > 1) {
      setRows(rows.filter(row => row.id !== rowId));
    }
  }

  // Convert time format (0:30) to seconds
  function convertTimeToSeconds(timeString: string): number {
    if (!timeString) return 0;
    const parts = timeString.split(':');
    if (parts.length === 2) {
      return parseInt(parts[0]) * 60 + parseInt(parts[1]);
    }
    return parseInt(timeString) || 0;
  }

  // CORE SUBMIT FUNCTION - MATCHES CODEPEN STRUCTURE
  async function submitAllRows() {
    if (rows.length === 0) {
      alert('No songs to submit. Please add some songs first.');
      return;
    }

    if (!confirm(`Ready to submit ${rows.length} song(s) with full automation?\n\nThis will:\n• Extract upload dates from TikTok\n• Download and upload MP3s to R2\n• Submit to database\n\nProceed?`)) {
      return;
    }

    setProcessing(true);
    
    try {
      console.log('🚀 Starting automated submission for', rows.length, 'songs...');
      
      const results = {
        total: rows.length,
        successful: 0,
        failed: 0,
        errors: [],
        details: []
      };

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        console.log(`\n📝 Processing song ${i + 1}/${rows.length}: ${row.songName}`);
        
        try {
          // Step 1: Extract upload date from TikTok URL
          // ✅ STEP 1: Extract upload date from TikTok URL
          let uploadDate = null;
          if (row.tikTokVideoLink) {
            console.log('📅 Extracting upload date...');
            const dateResponse = await fetch('/api/admin/extract-upload-date', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tikTokUrl: row.tikTokVideoLink })
            });

            if (dateResponse.ok) {
              const dateResult = await dateResponse.json();
              uploadDate = new Date(dateResult.uploadDate + 'T00:00:00.000Z').toISOString();
              console.log('✅ Upload date extracted:', uploadDate);
            } else {
              // ❌ CRITICAL ERROR - Stop everything
              const errorMsg = `❌ CRITICAL: Failed to extract upload date for "${row.songName}"`;
              console.error(errorMsg);
              alert(`${errorMsg}\n\nSubmission STOPPED.\n\nPossible fixes:\n1. Restart dev server (npm run dev)\n2. Check yt-dlp works in terminal\n3. Verify TikTok URL is correct`);
              setProcessing(false);
              return; // STOP EVERYTHING
            }
          } else {
            alert(`❌ No TikTok URL for "${row.songName}". Submission stopped.`);
            setProcessing(false);
            return;
          }

          // ✅ STEP 2: Download MP3 and upload to R2
          let audioUrl = null;
          if (row.tikTokVideoLink) {
            console.log('🎵 Processing MP3 download/upload...');
            const mp3Response = await fetch('/api/admin/download-upload-mp3', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tikTokUrl: row.tikTokVideoLink })
            });

            if (mp3Response.ok) {
              const mp3Result = await mp3Response.json();
              audioUrl = mp3Result.audioUrl;
              console.log('✅ MP3 processed:', mp3Result.cached ? '(cached)' : '(new download)', audioUrl);
              
              // ❌ REMOVED CORS VERIFICATION SECTION - Backend already verifies the upload
              
            } else {
              const errorMsg = `❌ CRITICAL: Failed to process MP3 for "${row.songName}"`;
              alert(`${errorMsg}\n\nSubmission STOPPED.\n\nFixes:\n1. Restart dev server\n2. Check R2 credentials\n3. Test yt-dlp in terminal`);
              setProcessing(false);
              return; // STOP EVERYTHING
            }
          }

          // ✅ STEP 3: Final validation
          if (!uploadDate) {
            alert(`❌ Upload date is null for "${row.songName}". Submission STOPPED.`);
            setProcessing(false);
            return;
          }

          if (!audioUrl) {
            alert(`❌ Audio URL is null for "${row.songName}". Submission STOPPED.`);
            setProcessing(false);
            return;
          }

          // Step 3: Prepare data for submission (MATCHING CODEPEN STRUCTURE)
          const genresArray = row.genres ? row.genres.split(',').map(g => g.trim()) : [];
          
          const performanceData = {
            videoNumber: parseInt(row.videoNumber) || 0,
            videoURL: row.tikTokVideoLink, // Note: videoURL not tiktokVideoLink
            songName: row.songName,
            artistName: row.artistName,
            albumName: row.albumName,
            yesOrNo: row.yesOrNo === 'yes', // Note: yesOrNo not YesNo
            videoLength: row.videoLength || '',
            videoLengthInSeconds: convertTimeToSeconds(row.videoLength || '0'),
            mainGenre: genresArray[0] || '',
            subGenre: genresArray[1] || '',
            otherGenres: genresArray.slice(2) || [],
            uploadDate: uploadDate
          };

          const songData = {
            id: row.uuid, // UUID for songs
            videoNo: parseInt(row.videoNumber) || 0,
            tiktokVideoLink: row.tikTokVideoLink,
            songName: row.songName,
            artistName: row.artistName,
            albumName: row.albumName,
            videoLength: row.videoLength || '',
            YesNo: row.yesOrNo === 'yes', // Note: YesNo not yesOrNo
            spotifyId: row.spotifyId,
            audioUrl: audioUrl,
            genres: genresArray // links the song to genres so it shows up in genre search
          };

          // Step 4: Submit to backend (performances table)
          console.log('📤 Submitting to performances table...');
          const performanceResponse = await fetch('/api/admin/backend/performances/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(performanceData)
          });

          if (!performanceResponse.ok) {
            const errorText = await performanceResponse.text();
            throw new Error(`Performance submission failed: ${errorText}`);
          }

          // Step 5: Submit to backend (songs table)
          console.log('📤 Submitting to songs table...');
          const songResponse = await fetch('/api/admin/backend/songs/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(songData)
          });

          if (!songResponse.ok) {
            const errorText = await songResponse.text();
            throw new Error(`Song submission failed: ${errorText}`);
          }

          console.log('✅ Successfully submitted:', row.songName);
          results.successful++;
          results.details.push({
            song: row.songName,
            uploadDate,
            audioUrl,
            status: 'success'
          });

        } catch (error) {
          console.error(`❌ Failed to process ${row.songName}:`, error);
          results.failed++;
          results.errors.push(`${row.songName}: ${error.message}`);
          results.details.push({
            song: row.songName,
            status: 'failed',
            error: error.message
          });
        }
      }

      // Show comprehensive results
      const successRate = Math.round((results.successful / results.total) * 100);
      
      let alertMessage = `🎉 SUBMISSION COMPLETE!\n\n`;
      alertMessage += `📊 Results:\n`;
      alertMessage += `• Total songs: ${results.total}\n`;
      alertMessage += `• Successful: ${results.successful} (${successRate}%)\n`;
      alertMessage += `• Failed: ${results.failed}\n\n`;
      
      if (results.errors.length > 0) {
        alertMessage += `⚠️  Errors:\n${results.errors.slice(0, 3).join('\n')}`;
        if (results.errors.length > 3) {
          alertMessage += `\n... and ${results.errors.length - 3} more (check console)`;
        }
      }

      alert(alertMessage);

      console.log('🎯 Complete submission results:', results);

      // Clear the form if all submissions were successful
      if (results.failed === 0) {
        setRows([createEmptyRow()]);
        console.log('🧹 Form cleared after successful submission');
      }

      // Refresh recent entries to show new submissions
      await loadRecentEntries();

    } catch (error) {
      console.error('💥 Critical submission error:', error);
      alert(`Critical error during submission: ${error.message}\n\nCheck console for details.`);
    } finally {
      setProcessing(false);
    }
  }

  if (loading) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
      }}>
        <div style={{ color: 'white', fontSize: '1.5rem' }}>Loading dashboard...</div>
      </div>
    );
  }

  const groupSongs = group ? parseSongList(group.songs) : [];

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      padding: '20px'
    }}>
      <div style={{
        maxWidth: '1400px',
        margin: '0 auto',
        background: 'rgba(255, 255, 255, 0.95)',
        borderRadius: '16px',
        padding: '30px',
        boxShadow: '0 20px 40px rgba(0,0,0,0.1)'
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '30px',
          paddingBottom: '20px',
          borderBottom: '2px solid #f0f0f0'
        }}>
          <h1 style={{
            color: '#2c3e50',
            fontSize: '2rem',
            fontWeight: '700',
            margin: 0
          }}>
            🎵 Timi Admin Dashboard
          </h1>
          
          <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
            <div style={{
              display: 'flex',
              gap: '20px'
            }}>
              <div style={{
                textAlign: 'center',
                padding: '10px 20px',
                background: '#f8f9fa',
                borderRadius: '8px'
              }}>
                <div style={{
                  fontSize: '1.5rem',
                  fontWeight: 'bold',
                  color: '#667eea'
                }}>
                  {stats.total}
                </div>
                <div style={{
                  fontSize: '0.8rem',
                  color: '#666',
                  marginTop: '4px'
                }}>
                  Total Songs
                </div>
              </div>
              <div style={{
                textAlign: 'center',
                padding: '10px 20px',
                background: '#f8f9fa',
                borderRadius: '8px'
              }}>
                <div style={{
                  fontSize: '1.5rem',
                  fontWeight: 'bold',
                  color: '#667eea'
                }}>
                  {stats.today}
                </div>
                <div style={{
                  fontSize: '0.8rem',
                  color: '#666',
                  marginTop: '4px'
                }}>
                  Added Today
                </div>
              </div>
            </div>
            
            <button
              onClick={onLogout}
              style={{
                padding: '8px 16px',
                background: '#dc3545',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer'
              }}
            >
              Logout
            </button>
          </div>
        </div>

        {/* Recent Entries */}
        <div style={{
          background: '#f8f9fa',
          borderRadius: '8px',
          padding: '20px',
          marginBottom: '25px'
        }}>
          <h3 style={{
            fontSize: '1.2rem',
            fontWeight: '600',
            marginBottom: '15px',
            color: '#2c3e50'
          }}>
            📈 Recent Entries (by upload date)
          </h3>
          
          {recentEntries.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#666' }}>
              No recent entries found
            </div>
          ) : (
            recentEntries.map((entry, index) => (
              <div key={index} style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 0',
                borderBottom: index < recentEntries.length - 1 ? '1px solid #dee2e6' : 'none'
              }}>
                <div>
                  <div style={{
                    fontWeight: '600',
                    color: '#2c3e50'
                  }}>
                    {entry.songName}
                  </div>
                  <div style={{
                    fontSize: '0.9rem',
                    color: '#666',
                    marginTop: '2px'
                  }}>
                    {entry.artistName}
                  </div>
                </div>
                <div style={{
                  fontSize: '0.8rem',
                  color: '#888',
                  textAlign: 'right'
                }}>
                  Video #{entry.videoNumber}<br />
                  {entry.uploadDate ? (
                    <span style={{ color: '#28a745' }}>
                      {new Date(entry.uploadDate).toLocaleDateString()}
                    </span>
                  ) : (
                    <span style={{ color: '#dc3545' }}>No upload date</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* MAIN CONTROLS - CORE FUNCTIONALITY */}
        <div style={{
          display: 'flex',
          gap: '15px',
          marginBottom: '25px',
          flexWrap: 'wrap'
        }}>
          <button
            onClick={() => loadInitialData()}
            style={{
              padding: '12px 24px',
              background: '#17a2b8',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '600'
            }}
          >
            🔄 Refresh
          </button>
          <button
            onClick={addRow}
            style={{
              padding: '12px 24px',
              background: '#667eea',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '600'
            }}
          >
            ➕ Add Row
          </button>
          <button
            onClick={toggleGroupPanel}
            disabled={processing || !!groupProgress}
            aria-expanded={!!group}
            aria-controls="group-fetch-panel"
            style={{
              padding: '12px 24px',
              background: group ? '#e8ebfb' : 'white',
              color: '#4c5fc4',
              border: '1px solid #667eea',
              borderRadius: '8px',
              cursor: processing || groupProgress ? 'not-allowed' : 'pointer',
              fontWeight: '600'
            }}
          >
            {groupProgress
              ? `⏳ Fetching, ${groupProgress.done} of ${groupProgress.total} done`
              : `🎶 Insert Multiple Songs ${group ? '▴' : '▾'}`}
          </button>
          <button
            onClick={submitAllRows}
            disabled={processing || !!groupProgress}
            style={{
              padding: '12px 24px',
              background: processing || groupProgress ? '#6c757d' : '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: processing || groupProgress ? 'not-allowed' : 'pointer',
              fontWeight: '600',
              fontSize: '16px'
            }}
          >
            {processing ? '⏳ Processing...' : '🚀 Submit All Songs'}
          </button>
        </div>

        {/* Insert multiple songs from one video */}
        {group && (
          <form
            id="group-fetch-panel"
            onSubmit={(e) => { e.preventDefault(); groupFetch(); }}
            style={{
              marginBottom: '25px',
              padding: '20px',
              background: '#f4f5fd',
              border: '1px solid #cfd6f6',
              borderRadius: '8px'
            }}
          >
            <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', marginBottom: '15px' }}>
              <label style={{ ...groupLabelStyle, flex: '0 1 90px' }}>
                Video #
                <input
                  type="number"
                  value={group.videoNumber}
                  onChange={(e) => updateGroup('videoNumber', e.target.value)}
                  style={{ ...groupFieldStyle, marginTop: '6px' }}
                />
              </label>
              <label style={{ ...groupLabelStyle, flex: '3 1 240px' }}>
                TikTok link
                <input
                  type="text"
                  value={group.tikTokVideoLink}
                  onChange={(e) => updateGroup('tikTokVideoLink', e.target.value)}
                  placeholder="https://tiktok.com/..."
                  style={{ ...groupFieldStyle, marginTop: '6px' }}
                />
              </label>
              <label style={{ ...groupLabelStyle, flex: '2 1 200px' }}>
                Artist, if they&apos;re all by the same one
                <input
                  type="text"
                  value={group.artist}
                  onChange={(e) => updateGroup('artist', e.target.value)}
                  placeholder="Optional, e.g. MF DOOM"
                  style={{ ...groupFieldStyle, marginTop: '6px' }}
                />
              </label>
              <label style={{ ...groupLabelStyle, flex: '0 1 100px' }}>
                Length
                <input
                  type="text"
                  value={group.videoLength}
                  onChange={(e) => updateGroup('videoLength', e.target.value)}
                  placeholder="From link"
                  style={{ ...groupFieldStyle, marginTop: '6px' }}
                />
              </label>
              <label style={{ ...groupLabelStyle, flex: '0 1 90px' }}>
                Mashup?
                <select
                  value={group.yesOrNo}
                  onChange={(e) => updateGroup('yesOrNo', e.target.value)}
                  style={{ ...groupFieldStyle, marginTop: '6px' }}
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </label>
            </div>

            <label style={groupLabelStyle}>
              Songs, in order
              <textarea
                value={group.songs}
                onChange={(e) => updateGroup('songs', e.target.value)}
                placeholder="Doomsday, Rhymes Like Dimes, Accordion"
                rows={4}
                autoFocus
                style={{ ...groupFieldStyle, marginTop: '6px', resize: 'vertical', fontFamily: 'inherit', fontSize: '15px', lineHeight: 1.5 }}
              />
            </label>
            <div style={{ fontSize: '13px', color: '#5a6473', marginTop: '6px' }}>
              Separate songs with commas, or put one on each line if a title has a comma in it.
            </div>

            {groupSongs.length > 0 && (
              <ol style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
                {groupSongs.map((song, i) => (
                  <li key={i} style={{ padding: '4px 10px', background: 'white', border: '1px solid #cfd6f6', borderRadius: '4px', fontSize: '13px', color: '#2c3e50' }}>
                    <span style={{ color: '#5a6473', marginRight: '6px' }}>{i + 1}</span>{song}
                  </li>
                ))}
              </ol>
            )}

            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button
                type="submit"
                disabled={groupSongs.length === 0}
                style={{
                  padding: '10px 20px',
                  background: groupSongs.length ? '#4c5fc4' : '#6c757d',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '600',
                  cursor: groupSongs.length ? 'pointer' : 'not-allowed'
                }}
              >
                🎵 Group Fetch{groupSongs.length ? ` ${groupSongs.length} ${groupSongs.length === 1 ? 'song' : 'songs'}` : ''}
              </button>
              <button
                type="button"
                onClick={() => setGroup(null)}
                style={{ padding: '10px 20px', background: 'transparent', color: '#4c5fc4', border: 'none', fontWeight: '600', cursor: 'pointer' }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* COMMENTED OUT TESTING BUTTONS */}
        {/*
        <div style={{ 
          display: 'flex', 
          gap: '8px', 
          flexWrap: 'wrap',
          marginBottom: '20px',
          padding: '15px',
          background: 'rgba(255, 255, 255, 0.03)',
          borderRadius: '8px',
          border: '1px solid rgba(255, 255, 255, 0.05)'
        }}>
          <button onClick={testSingleUploadDate}>🧪 Test Single URL</button>
          <button onClick={batchUpdateAllDates}>🚀 UPDATE ALL UPLOAD DATES</button>
          <button onClick={testDatabaseUpdate}>🗄️ Test DB Update</button>
          <button onClick={fetchAllUploadDates}>📅 Extract Upload Dates</button>
          <button onClick={batchUpdateAudioUrls}>🎧 Update All Audio URLs</button>
          <button onClick={testAudioUrlUpdate}>🎧 Test Audio URL Update</button>
        </div>
        */}

        {/* Song Entry Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            background: 'white',
            borderRadius: '8px',
            overflow: 'hidden',
            boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
          }}>
            <thead>
              <tr style={{ background: '#667eea' }}>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>Video #</th>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>TikTok Link</th>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>Song Name</th>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>Artist</th>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>Album</th>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>Length</th>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>Mashup?</th>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>Genres</th>
                <th style={{ padding: '15px 12px', color: 'white', textAlign: 'left' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '12px' }}>
                    <input
                      type="number"
                      value={row.videoNumber}
                      onChange={(e) => updateRowField(row.id, 'videoNumber', e.target.value)}
                      style={{
                        width: '80px',
                        padding: '8px',
                        border: '1px solid #ddd',
                        borderRadius: '4px'
                      }}
                    />
                  </td>
                  <td style={{ padding: '12px' }}>
                    <input
                      type="text"
                      value={row.tikTokVideoLink}
                      onChange={(e) => updateRowField(row.id, 'tikTokVideoLink', e.target.value)}
                      placeholder="https://tiktok.com/..."
                      style={{
                        width: '200px',
                        padding: '8px',
                        border: '1px solid #ddd',
                        borderRadius: '4px'
                      }}
                    />
                  </td>
                  <td style={{ padding: '12px' }}>
                    <input
                      type="text"
                      value={row.songName}
                      onChange={(e) => updateRowField(row.id, 'songName', e.target.value)}
                      placeholder="Song name"
                      style={{
                        width: '150px',
                        padding: '8px',
                        border: '1px solid #ddd',
                        borderRadius: '4px'
                      }}
                    />
                    <MatchNote row={row} />
                  </td>
                  <td style={{ padding: '12px' }}>
                    <input
                      type="text"
                      value={row.artistName}
                      onChange={(e) => updateRowField(row.id, 'artistName', e.target.value)}
                      placeholder="Auto-filled"
                      style={{
                        width: '150px',
                        padding: '8px',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        background: row.artistName ? '#f8f9fa' : 'white'
                      }}
                    />
                  </td>
                  <td style={{ padding: '12px' }}>
                    <input
                      type="text"
                      value={row.albumName}
                      onChange={(e) => updateRowField(row.id, 'albumName', e.target.value)}
                      placeholder="Auto-filled"
                      style={{
                        width: '150px',
                        padding: '8px',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        background: row.albumName ? '#f8f9fa' : 'white'
                      }}
                    />
                  </td>
                  <td style={{ padding: '12px' }}>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <input
                        type="text"
                        value={row.videoLength}
                        onChange={(e) => updateRowField(row.id, 'videoLength', e.target.value)}
                        placeholder="0:30"
                        style={{
                          width: '60px',
                          padding: '8px',
                          border: '1px solid #ddd',
                          borderRadius: '4px'
                        }}
                      />
                      <button
                        onClick={() => populateVideoLength(row.id, row.tikTokVideoLink)}
                        disabled={processing || !row.tikTokVideoLink}
                        style={{
                          padding: '4px 8px',
                          background: '#ffc107',
                          color: 'black',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                        title="Auto-populate from video"
                      >
                        ⏱️
                      </button>
                    </div>
                  </td>
                  <td style={{ padding: '12px' }}>
                    <select
                      value={row.yesOrNo}
                      onChange={(e) => updateRowField(row.id, 'yesOrNo', e.target.value)}
                      style={{
                        width: '80px',
                        padding: '8px',
                        border: '1px solid #ddd',
                        borderRadius: '4px'
                      }}
                    >
                      <option value="no">No</option>
                      <option value="yes">Yes</option>
                    </select>
                  </td>
                  <td style={{ padding: '12px' }}>
                    <input
                      type="text"
                      value={row.genres}
                      onChange={(e) => updateRowField(row.id, 'genres', e.target.value)}
                      placeholder="Auto-filled"
                      style={{
                        width: '120px',
                        padding: '8px',
                        border: '1px solid #ddd',
                        borderRadius: '4px',
                        background: row.genres ? '#f8f9fa' : 'white',
                        fontSize: '12px'
                      }}
                    />
                    {row.genreSource && (
                      <div style={{ width: '120px', marginTop: '4px', fontSize: '10px', color: '#b26a00' }}>
                        {row.genreSource}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '12px' }}>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => fetchSpotifyData(row.id, row.songName)}
                        style={{
                          padding: '4px 8px',
                          background: '#007bff',
                          color: 'white',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        🎵 Fetch
                      </button>
                      <button
                        onClick={() => cycleSpotifyResults(row.id)}
                        style={{
                          padding: '4px 8px',
                          background: '#20c997',
                          color: 'white',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        ⏭️ Next
                      </button>
                      <button
                        onClick={() => duplicateRow(row.id)}
                        style={{
                          padding: '4px 8px',
                          background: '#17a2b8',
                          color: 'white',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        📄 Duplicate
                      </button>
                      <button
                        onClick={addRow}
                        title="Add a new row at the bottom"
                        style={{
                          padding: '4px 8px',
                          background: '#667eea',
                          color: 'white',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        ➕ Row
                      </button>
                      <button
                        onClick={() => deleteRow(row.id)}
                        style={{
                          padding: '4px 8px',
                          background: '#dc3545',
                          color: 'white',
                          border: 'none',
                          borderRadius: '4px',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}