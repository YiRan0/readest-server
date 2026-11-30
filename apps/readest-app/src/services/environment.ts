import { AppService } from '@/types/system';
import { getRuntimeConfig } from './runtimeConfig';
import {
  getStoredServerConnection,
  READEST_SERVER_REQUIRED_MESSAGE,
  type ReadestServerConnectionStatus,
} from './serverConnection';

declare global {
  interface Window {
    __READEST_CLI_ACCESS?: boolean;
  }
}

export const isTauriAppPlatform = () => process.env['NEXT_PUBLIC_APP_PLATFORM'] === 'tauri';
export const isWebAppPlatform = () => process.env['NEXT_PUBLIC_APP_PLATFORM'] === 'web';
export const hasCli = () => window.__READEST_CLI_ACCESS === true;
export const isPWA = () => window.matchMedia('(display-mode: standalone)').matches;

const OFFLINE_API_BASE_URL = '/__readest_offline__/api';

const trimUrl = (value?: string | null) => value?.replace(/\/+$/, '') || null;

export const getBaseUrl = () =>
  trimUrl(
    getStoredServerConnection()?.apiBaseUrl ??
      getRuntimeConfig()?.apiBaseUrl ??
      process.env['API_BASE_URL'] ??
      process.env['NEXT_PUBLIC_API_BASE_URL'],
  );

export const getNodeBaseUrl = () =>
  trimUrl(
    getStoredServerConnection()?.nodeBaseUrl ??
      getRuntimeConfig()?.nodeBaseUrl ??
      process.env['NODE_BASE_URL'] ??
      process.env['NEXT_PUBLIC_NODE_BASE_URL'],
  ) ?? getBaseUrl();

export const isMacPlatform = () =>
  typeof window !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);

export const getCommandPaletteShortcut = () => (isMacPlatform() ? '⌘⇧P' : 'Ctrl+Shift+P');

const isWebDevMode = () => process.env['NODE_ENV'] === 'development' && isWebAppPlatform();

export const hasReadestServerConnection = () => isWebDevMode() || !!getBaseUrl();

export const isStandaloneClientDisconnected = () =>
  !isWebAppPlatform() && !hasReadestServerConnection();

export const requireReadestServerConnection = () => {
  if (!hasReadestServerConnection()) {
    throw new Error(READEST_SERVER_REQUIRED_MESSAGE);
  }
};

export const getReadestServerConnectionStatus = (): ReadestServerConnectionStatus => {
  const stored = getStoredServerConnection();
  if (stored) return { state: 'stored', serverUrl: stored.serverUrl };

  const baseUrl = getBaseUrl();
  if (baseUrl) return { state: 'runtime', serverUrl: baseUrl };

  return { state: 'disconnected' };
};

// Dev API only in development mode and web platform
// with command `pnpm dev-web`
// for production build or tauri app use the production Web API
export const getAPIBaseUrl = () => {
  if (isWebDevMode()) return '/api';
  const baseUrl = getBaseUrl();
  return baseUrl ? `${baseUrl}/api` : OFFLINE_API_BASE_URL;
};

// For Node.js API that currently not supported in some edge runtimes
export const getNodeAPIBaseUrl = () => {
  if (isWebDevMode()) return '/api';
  const baseUrl = getNodeBaseUrl();
  return baseUrl ? `${baseUrl}/api` : OFFLINE_API_BASE_URL;
};

export interface EnvConfigType {
  getAppService: () => Promise<AppService>;
}

let nativeAppService: AppService | null = null;
const getNativeAppService = async () => {
  if (!nativeAppService) {
    const { NativeAppService } = await import('@/services/nativeAppService');
    nativeAppService = new NativeAppService();
    await nativeAppService.init();
  }
  return nativeAppService;
};

let webAppService: AppService | null = null;
const getWebAppService = async () => {
  if (!webAppService) {
    const { WebAppService } = await import('@/services/webAppService');
    webAppService = new WebAppService();
    await webAppService.init();
  }
  return webAppService;
};

const environmentConfig: EnvConfigType = {
  getAppService: async () => {
    if (isTauriAppPlatform()) {
      return getNativeAppService();
    } else {
      return getWebAppService();
    }
  },
};

/**
 * Synchronously returns the app service if it has already been created by
 * {@link environmentConfig.getAppService}; null before first init. The async
 * getter is preferred everywhere — use this only from synchronous code paths
 * that run well after startup (e.g. capability checks during reader render),
 * where the singleton is guaranteed to exist.
 */
export const getInitializedAppService = (): AppService | null => nativeAppService ?? webAppService;

export default environmentConfig;
