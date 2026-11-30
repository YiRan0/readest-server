import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  buildServerConnectionConfig,
  clearStoredAuthSession,
  clearStoredServerConnection,
  discoverServerConnectionConfig,
  getStoredServerConnection,
  isInsecureLocalOrPrivateUrl,
  normalizeServerConnectionUrl,
  saveStoredServerConnection,
  SERVER_CONNECTION_STORAGE_KEY,
} from '@/services/serverConnection';

beforeEach(() => {
  const store = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
  });
  vi.unstubAllGlobals();
});

describe('serverConnection', () => {
  test('normalizes HTTPS URLs and removes trailing slashes', () => {
    expect(normalizeServerConnectionUrl(' readest.example.com/ ')).toBe(
      'https://readest.example.com',
    );
    expect(normalizeServerConnectionUrl('https://readest.example.com/api/')).toBe(
      'https://readest.example.com/api',
    );
  });

  test('rejects public HTTP URLs but allows local and private HTTP URLs', () => {
    expect(() => normalizeServerConnectionUrl('http://readest.example.com')).toThrow(
      'Public server URLs must use HTTPS',
    );
    expect(normalizeServerConnectionUrl('http://localhost:3000/')).toBe('http://localhost:3000');
    expect(normalizeServerConnectionUrl('http://192.168.1.10:3000/')).toBe(
      'http://192.168.1.10:3000',
    );
    expect(isInsecureLocalOrPrivateUrl('http://10.0.0.2:3000')).toBe(true);
  });

  test('builds and stores a manual connection config without touching SystemSettings', () => {
    const config = buildServerConnectionConfig({
      mode: 'manual',
      serverUrl: 'https://readest.example.com/',
      apiBaseUrl: 'https://api.readest.example.com/',
      nodeBaseUrl: '',
      supabaseUrl: 'https://supabase.readest.example.com/',
      supabaseAnonKey: 'anon-key',
    });

    expect(config).toMatchObject({
      mode: 'manual',
      serverUrl: 'https://readest.example.com',
      apiBaseUrl: 'https://api.readest.example.com',
      supabaseUrl: 'https://supabase.readest.example.com',
      supabaseAnonKey: 'anon-key',
    });

    saveStoredServerConnection(config);
    expect(getStoredServerConnection()).toEqual(config);
    clearStoredServerConnection();
    expect(window.localStorage.getItem(SERVER_CONNECTION_STORAGE_KEY)).toBeNull();
  });

  test('clears local auth session keys used by the current client', () => {
    window.localStorage.setItem('token', 'access');
    window.localStorage.setItem('refresh_token', 'refresh');
    window.localStorage.setItem('user', '{"id":"user-id"}');

    clearStoredAuthSession();

    expect(window.localStorage.getItem('token')).toBeNull();
    expect(window.localStorage.getItem('refresh_token')).toBeNull();
    expect(window.localStorage.getItem('user')).toBeNull();
  });

  test('discovers server config from the public client-config endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        apiBaseUrl: 'https://readest.example.com',
        supabaseUrl: 'https://supabase.readest.example.com',
        supabaseAnonKey: 'anon-key',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const config = await discoverServerConnectionConfig('https://readest.example.com/');

    expect(fetchMock).toHaveBeenCalledWith('https://readest.example.com/api/public/client-config', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    expect(config).toMatchObject({
      mode: 'auto',
      serverUrl: 'https://readest.example.com',
      apiBaseUrl: 'https://readest.example.com',
      supabaseUrl: 'https://supabase.readest.example.com',
      supabaseAnonKey: 'anon-key',
    });
  });
});
