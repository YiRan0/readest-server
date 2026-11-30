export const SERVER_CONNECTION_STORAGE_KEY = 'readest.serverConnection.v1';
export const READEST_SERVER_REQUIRED_MESSAGE =
  'Connect a Readest server to use sync and cloud features.';

export interface ServerConnectionConfig {
  mode: 'auto' | 'manual';
  serverUrl: string;
  apiBaseUrl: string;
  nodeBaseUrl?: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  updatedAt: number;
}

export interface ServerConnectionDraft {
  mode: 'auto' | 'manual';
  serverUrl: string;
  apiBaseUrl?: string;
  nodeBaseUrl?: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface ClientConfigDiscoveryResponse {
  apiBaseUrl: string;
  nodeBaseUrl?: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export type ReadestServerConnectionStatus =
  | { state: 'disconnected' }
  | { state: 'stored'; serverUrl: string }
  | { state: 'runtime'; serverUrl: string };

const isBrowser = () => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

const isLocalHostname = (hostname: string) => {
  const normalized = hostname.toLowerCase();
  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '[::1]'
  );
};

const isPrivateIPv4 = (hostname: string) => {
  const parts = hostname.split('.').map((part) => Number(part));
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return false;
  }
  const first = parts[0]!;
  const second = parts[1]!;
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
};

export const isInsecureLocalOrPrivateUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'http:' && (isLocalHostname(url.hostname) || isPrivateIPv4(url.hostname))
    );
  } catch {
    return false;
  }
};

export const normalizeServerConnectionUrl = (rawValue: string): string => {
  const trimmed = rawValue.trim();
  if (!trimmed) throw new Error('URL is required');

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    url = new URL(`https://${trimmed}`);
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Only HTTP and HTTPS URLs are supported');
  }

  if (url.protocol === 'http:' && !isLocalHostname(url.hostname) && !isPrivateIPv4(url.hostname)) {
    throw new Error('Public server URLs must use HTTPS');
  }

  url.hash = '';
  url.search = '';
  const pathname = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${pathname === '/' ? '' : pathname}`;
};

const isServerConnectionConfig = (value: unknown): value is ServerConnectionConfig => {
  if (!value || typeof value !== 'object') return false;
  const config = value as Partial<ServerConnectionConfig>;
  return (
    (config.mode === 'auto' || config.mode === 'manual') &&
    typeof config.serverUrl === 'string' &&
    typeof config.apiBaseUrl === 'string' &&
    typeof config.supabaseUrl === 'string' &&
    typeof config.supabaseAnonKey === 'string' &&
    typeof config.updatedAt === 'number'
  );
};

export const getStoredServerConnection = (): ServerConnectionConfig | null => {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(SERVER_CONNECTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isServerConnectionConfig(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const getStoredServerConnectionStatus = (): ReadestServerConnectionStatus => {
  const config = getStoredServerConnection();
  return config ? { state: 'stored', serverUrl: config.serverUrl } : { state: 'disconnected' };
};

export const saveStoredServerConnection = (config: ServerConnectionConfig): void => {
  if (!isBrowser()) return;
  window.localStorage.setItem(SERVER_CONNECTION_STORAGE_KEY, JSON.stringify(config));
};

export const clearStoredServerConnection = (): void => {
  if (!isBrowser()) return;
  window.localStorage.removeItem(SERVER_CONNECTION_STORAGE_KEY);
};

export const clearStoredAuthSession = (): void => {
  if (!isBrowser()) return;
  window.localStorage.removeItem('token');
  window.localStorage.removeItem('refresh_token');
  window.localStorage.removeItem('user');
};

export const requireReadestServerConnection = (connected: boolean): void => {
  if (!connected) {
    throw new Error(READEST_SERVER_REQUIRED_MESSAGE);
  }
};

export const buildServerConnectionConfig = (
  draft: ServerConnectionDraft,
): ServerConnectionConfig => {
  const serverUrl = normalizeServerConnectionUrl(draft.serverUrl);
  const apiBaseUrl = normalizeServerConnectionUrl(draft.apiBaseUrl || serverUrl);
  const supabaseUrl = normalizeServerConnectionUrl(draft.supabaseUrl);
  const nodeBaseUrl = draft.nodeBaseUrl?.trim()
    ? normalizeServerConnectionUrl(draft.nodeBaseUrl)
    : undefined;
  const supabaseAnonKey = draft.supabaseAnonKey.trim();

  if (!supabaseAnonKey) {
    throw new Error('Supabase anon key is required');
  }

  return {
    mode: draft.mode,
    serverUrl,
    apiBaseUrl,
    ...(nodeBaseUrl ? { nodeBaseUrl } : {}),
    supabaseUrl,
    supabaseAnonKey,
    updatedAt: Date.now(),
  };
};

export const discoverServerConnectionConfig = async (
  serverUrlInput: string,
): Promise<ServerConnectionConfig> => {
  const serverUrl = normalizeServerConnectionUrl(serverUrlInput);
  const response = await fetch(`${serverUrl}/api/public/client-config`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Discovery failed with status ${response.status}`);
  }

  const data = (await response.json()) as Partial<ClientConfigDiscoveryResponse>;
  if (!data.supabaseUrl || !data.supabaseAnonKey) {
    throw new Error('Server discovery response is missing Supabase configuration');
  }

  return buildServerConnectionConfig({
    mode: 'auto',
    serverUrl,
    apiBaseUrl: data.apiBaseUrl || serverUrl,
    nodeBaseUrl: data.nodeBaseUrl,
    supabaseUrl: data.supabaseUrl,
    supabaseAnonKey: data.supabaseAnonKey,
  });
};
