import 'server-only';
import { createClient } from '@supabase/supabase-js';

// Server-only client for the dashboard database (Supabase project `keysdashboard`).
// The key has full access, so it must never reach the browser: no NEXT_PUBLIC_ prefix, and only import
// this file from API routes that src/middleware.ts puts behind the admin login.
const supabaseUrl = process.env.SUPABASE_URL || 'https://vmtkanwpagfspssppltw.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!serviceRoleKey) {
  console.error('SUPABASE_SERVICE_ROLE_KEY is not set, so dashboard database requests will be refused.');
}

// The placeholder lets the site build without the key; the database then answers "Invalid API key".
export const supabase = createClient(supabaseUrl, serviceRoleKey || 'missing-service-role-key', {
  auth: { persistSession: false, autoRefreshToken: false },
});
