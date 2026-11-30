import { createClient } from '@supabase/supabase-js';
import { getRuntimeConfig } from '@/services/runtimeConfig';
import { getStoredServerConnection } from '@/services/serverConnection';

const resolveBrowserSupabaseUrl = () => {
  if (typeof window === 'undefined') return '';

  const configuredUrl = process.env['NEXT_PUBLIC_SUPABASE_URL'];
  if (!configuredUrl) return '';

  try {
    const configured = new URL(configuredUrl);
    const browserHost = window.location.hostname;
    const isLocalConfigured = ['localhost', '127.0.0.1', '::1'].includes(configured.hostname);
    const isLocalBrowser = ['localhost', '127.0.0.1', '::1'].includes(browserHost);

    // If browser is opened via LAN IP but build-time URL points to localhost,
    // switch host to current browser host while keeping protocol and port.
    if (isLocalConfigured && !isLocalBrowser) {
      const rewrittenUrl = new URL(configured.toString());
      rewrittenUrl.hostname = browserHost;
      return `${rewrittenUrl.origin}${rewrittenUrl.pathname}`;
    }
  } catch {
    // Ignore malformed NEXT_PUBLIC_SUPABASE_URL and fallback to existing values.
  }

  return '';
};

const browserSupabaseUrl = resolveBrowserSupabaseUrl();
const supabaseUrl =
  getStoredServerConnection()?.supabaseUrl ||
  getRuntimeConfig()?.supabaseUrl ||
  process.env['SUPABASE_URL'] ||
  browserSupabaseUrl ||
  process.env['NEXT_PUBLIC_SUPABASE_URL'] ||
  '';
const supabaseAnonKey =
  getStoredServerConnection()?.supabaseAnonKey ||
  getRuntimeConfig()?.supabaseAnonKey ||
  process.env['SUPABASE_ANON_KEY'] ||
  process.env['NEXT_PUBLIC_SUPABASE_ANON_KEY'] ||
  '';

export const isSupabaseConfigured = () => !!supabaseUrl && !!supabaseAnonKey;

const OFFLINE_SUPABASE_URL = 'http://readest-offline.invalid';
const OFFLINE_SUPABASE_ANON_KEY = 'readest-offline-anon-key';

export const supabase = createClient(
  supabaseUrl || OFFLINE_SUPABASE_URL,
  supabaseAnonKey || OFFLINE_SUPABASE_ANON_KEY,
);

export const createSupabaseClient = (accessToken?: string) => {
  if (!isSupabaseConfigured()) {
    throw new Error('Readest server is not configured');
  }
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: accessToken
        ? {
            Authorization: `Bearer ${accessToken}`,
          }
        : {},
    },
  });
};

export const createSupabaseAdminClient = () => {
  if (!isSupabaseConfigured()) {
    throw new Error('Readest server is not configured');
  }
  const supabaseAdminKey = process.env['SUPABASE_ADMIN_KEY'] || '';
  return createClient(supabaseUrl, supabaseAdminKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
};
