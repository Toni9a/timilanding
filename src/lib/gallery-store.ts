import { AwsClient } from 'aws4fetch';
import bundledPhotos from '@/data/gallery-config.json';

// The gallery's photos and its photo list both live in the Cloudflare R2 bucket.
// Vercel's disk is read-only, so nothing here may write to the project folder.

export interface GalleryPhoto {
  src: string;
  caption: string;
  hidden: boolean;
  w: number;
  h: number;
  votes?: number;
}

const BUCKET = 'timi-gallery';
const PUBLIC_URL = 'https://pub-327f4433aa4146c4852ab84c5b89ec45.r2.dev';

// Previews and local runs keep their own list and photos, so testing never changes the live gallery.
const FOLDER = process.env.VERCEL_ENV === 'production' ? 'gallery' : 'gallery-preview';
const LIST_KEY = `${FOLDER}/_photos.json`;

function request(key: string, init?: RequestInit): Promise<Response> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('Gallery storage is not set up: CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY is missing');
  }
  const r2 = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' });
  return r2.fetch(`https://${accountId}.r2.cloudflarestorage.com/${BUCKET}/${key}`, { ...init, cache: 'no-store' });
}

async function put(key: string, body: BodyInit, contentType: string) {
  const res = await request(key, { method: 'PUT', body, headers: { 'content-type': contentType } });
  if (!res.ok) throw new Error(`Gallery storage refused to save ${key} (${res.status})`);
}

/** The saved list, or the one shipped with the site if nothing has been saved yet. Throws if storage can't be read. */
export async function readPhotos(): Promise<GalleryPhoto[]> {
  const res = await request(LIST_KEY);
  if (res.status === 404) return bundledPhotos;
  if (!res.ok) throw new Error(`Gallery storage could not be read (${res.status})`);
  return res.json();
}

export const shippedPhotos: GalleryPhoto[] = bundledPhotos;

export async function writePhotos(photos: GalleryPhoto[]) {
  await put(LIST_KEY, JSON.stringify(photos, null, 2), 'application/json');
}

/** Stores one picture under a name nothing else uses, and returns its public address. */
export async function storePicture(name: string, type: string, bytes: ArrayBuffer): Promise<string> {
  const safe = name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
  const key = `${FOLDER}/${Date.now().toString(36)}-${safe}`;
  await put(key, bytes, type);
  return `${PUBLIC_URL}/${key}`;
}

export function isPhotoList(value: unknown): value is GalleryPhoto[] {
  return Array.isArray(value) && value.length > 0 && value.every(
    (p) => p && typeof p.src === 'string' && p.src.startsWith(`${PUBLIC_URL}/`) && typeof p.caption === 'string'
      && typeof p.hidden === 'boolean' && Number.isFinite(p.w) && Number.isFinite(p.h)
      && (p.votes === undefined || Number.isFinite(p.votes)),
  );
}
