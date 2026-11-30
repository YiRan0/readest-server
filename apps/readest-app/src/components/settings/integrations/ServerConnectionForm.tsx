import clsx from 'clsx';
import React, { useEffect, useMemo, useState } from 'react';
import { MdExpandMore } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { cryptoSession } from '@/libs/crypto/session';
import { replicaSyncClient } from '@/libs/replicaSyncClient';
import {
  buildServerConnectionConfig,
  clearStoredAuthSession,
  clearStoredServerConnection,
  discoverServerConnectionConfig,
  getStoredServerConnectionStatus,
  getStoredServerConnection,
  isInsecureLocalOrPrivateUrl,
  saveStoredServerConnection,
  type ServerConnectionConfig,
} from '@/services/serverConnection';
import { isSupabaseConfigured, supabase } from '@/utils/supabase';
import { eventDispatcher } from '@/utils/event';
import { getReadestServerConnectionStatus } from '@/services/environment';
import SubPageHeader from '../SubPageHeader';
import { SectionTitle, SettingLabel, Tips } from '../primitives';

interface ServerConnectionFormProps {
  onBack: () => void;
}

const REMOTE_SIGN_OUT_TIMEOUT_MS = 3500;

const withTimeout = async <T,>(task: Promise<T>, timeoutMs: number): Promise<T> => {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error('timeout')), timeoutMs);
  });
  try {
    return await Promise.race([task, timeoutPromise]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
};

const ServerConnectionForm: React.FC<ServerConnectionFormProps> = ({ onBack }) => {
  const _ = useTranslation();
  const [currentConfig, setCurrentConfig] = useState<ServerConnectionConfig | null>(null);
  const [serverUrl, setServerUrl] = useState('');
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [nodeBaseUrl, setNodeBaseUrl] = useState('');
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  useEffect(() => {
    const config = getStoredServerConnection();
    setCurrentConfig(config);
    if (!config) return;
    setServerUrl(config.serverUrl);
    setApiBaseUrl(config.apiBaseUrl);
    setNodeBaseUrl(config.nodeBaseUrl ?? '');
    setSupabaseUrl(config.supabaseUrl);
    setSupabaseAnonKey(config.supabaseAnonKey);
    setShowAdvanced(config.mode === 'manual');
  }, []);

  const hasInsecureLocalUrl = useMemo(
    () =>
      [serverUrl, apiBaseUrl, nodeBaseUrl, supabaseUrl]
        .filter((value) => value.trim())
        .some(isInsecureLocalOrPrivateUrl),
    [serverUrl, apiBaseUrl, nodeBaseUrl, supabaseUrl],
  );

  const switchServerConnection = async (nextConfig: ServerConnectionConfig | null) => {
    try {
      clearStoredAuthSession();
      replicaSyncClient.invalidateReplicaKeysCache();
      cryptoSession.lock();

      try {
        if (isSupabaseConfigured()) {
          await withTimeout(
            supabase.auth.signOut({
              scope: 'local',
            }),
            REMOTE_SIGN_OUT_TIMEOUT_MS,
          );
        }
      } catch {
        // Best effort only. Local auth session was already cleared above.
      }

      if (nextConfig) {
        saveStoredServerConnection(nextConfig);
      } else {
        clearStoredServerConnection();
      }

      window.location.reload();
    } catch (error) {
      eventDispatcher.dispatch('toast', {
        message:
          error instanceof Error
            ? error.message
            : _('Unable to switch the server connection right now'),
        type: 'error',
      });
    }
  };

  const handleTestAndConnect = async () => {
    setIsConnecting(true);
    try {
      const config = await discoverServerConnectionConfig(serverUrl);
      await switchServerConnection(config);
    } catch (error) {
      setShowAdvanced(true);
      setApiBaseUrl((value) => value || serverUrl);
      eventDispatcher.dispatch('toast', {
        message: `${_('Automatic discovery failed')}: ${
          error instanceof Error ? error.message : _('Connection error')
        }`,
        type: 'error',
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleManualConnect = async () => {
    setIsConnecting(true);
    try {
      const config = buildServerConnectionConfig({
        mode: 'manual',
        serverUrl,
        apiBaseUrl,
        nodeBaseUrl,
        supabaseUrl,
        supabaseAnonKey,
      });
      await switchServerConnection(config);
    } catch (error) {
      eventDispatcher.dispatch('toast', {
        message: error instanceof Error ? error.message : _('Invalid server connection settings'),
        type: 'error',
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const handleReset = async () => {
    setIsConnecting(true);
    try {
      await switchServerConnection(null);
    } finally {
      setIsConnecting(false);
    }
  };

  const storedStatus = getStoredServerConnectionStatus();
  const connectionStatusDetails =
    storedStatus.state === 'stored' ? storedStatus : getReadestServerConnectionStatus();
  const connectionStatus =
    connectionStatusDetails.state === 'stored'
      ? _('Connected to {{server}}', { server: connectionStatusDetails.serverUrl })
      : connectionStatusDetails.state === 'runtime'
        ? _('Connected to this server')
        : _('Not connected');

  return (
    <div className='w-full'>
      <SubPageHeader
        parentLabel={_('Integrations')}
        currentLabel={_('Server Connection')}
        description={connectionStatus}
        onBack={onBack}
      />

      <div className='space-y-5'>
        <div className='card eink-bordered border-base-200 bg-base-100 overflow-hidden border'>
          <div className='divide-base-200 divide-y'>
            <div className='flex min-h-14 items-center justify-between gap-3 px-4'>
              <SettingLabel>{_('Current Server')}</SettingLabel>
              <span
                className='text-base-content/60 min-w-0 truncate text-end text-sm'
                title={currentConfig?.serverUrl ?? connectionStatus}
              >
                {currentConfig?.serverUrl ??
                  (connectionStatusDetails.state === 'runtime'
                    ? _('This server')
                    : _('Not connected'))}
              </span>
            </div>
            <div className='flex min-h-14 items-center justify-between gap-3 px-4'>
              <SettingLabel>{_('Mode')}</SettingLabel>
              <span className='text-base-content/60 text-end text-sm'>
                {currentConfig?.mode === 'manual'
                  ? _('Manual')
                  : currentConfig?.mode === 'auto'
                    ? _('Automatic')
                    : connectionStatusDetails.state === 'runtime'
                      ? _('Runtime')
                      : _('Offline')}
              </span>
            </div>
          </div>
        </div>

        <form
          className='space-y-4'
          onSubmit={(e) => {
            e.preventDefault();
            handleTestAndConnect();
          }}
        >
          <div className='space-y-1.5'>
            <SectionTitle as='label' htmlFor='server-connection-url' className='block'>
              {_('Server URL')}
            </SectionTitle>
            <input
              id='server-connection-url'
              type='url'
              inputMode='url'
              placeholder='https://readest.example.com'
              className='input input-bordered eink-bordered h-11 w-full text-sm focus:outline-none'
              spellCheck='false'
              autoCapitalize='off'
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
            />
          </div>

          {hasInsecureLocalUrl && (
            <Tips>
              <li>
                {_('HTTP server URLs are accepted only for localhost and private-network testing.')}
              </li>
            </Tips>
          )}

          <div className='flex flex-wrap justify-end gap-2'>
            {currentConfig && (
              <button
                type='button'
                onClick={handleReset}
                disabled={isConnecting}
                className={clsx(
                  'eink-bordered',
                  'h-10 rounded-lg px-4 text-sm font-medium',
                  'text-error hover:bg-error/10',
                  'transition-colors duration-150',
                  'focus-visible:ring-error/40 focus-visible:outline-none focus-visible:ring-2',
                )}
              >
                {_('Reset to Offline')}
              </button>
            )}
            <button
              type='submit'
              disabled={isConnecting || !serverUrl.trim()}
              className={clsx(
                'btn btn-primary',
                'h-10 min-h-10 rounded-lg border-0 px-5 text-sm font-medium',
                'focus-visible:ring-primary/40 focus-visible:outline-none focus-visible:ring-2',
                isConnecting && 'opacity-60',
              )}
            >
              {isConnecting ? (
                <span className='loading loading-spinner loading-sm' />
              ) : (
                _('Test & Connect')
              )}
            </button>
          </div>
        </form>

        <details
          className='group'
          open={showAdvanced}
          onToggle={(e) => setShowAdvanced(e.currentTarget.open)}
        >
          <summary
            className={clsx(
              'flex cursor-pointer list-none items-center gap-1',
              'text-base-content/70 hover:text-base-content text-sm font-medium',
              'transition-colors duration-150',
            )}
          >
            <MdExpandMore className='h-4 w-4 transition-transform duration-150 group-open:rotate-180' />
            {_('Advanced')}
          </summary>
          <div className='space-y-4 pt-3'>
            <div className='space-y-1.5'>
              <SectionTitle as='label' htmlFor='server-connection-api-base-url' className='block'>
                {_('API Base URL')}
              </SectionTitle>
              <input
                id='server-connection-api-base-url'
                type='url'
                inputMode='url'
                placeholder='https://readest.example.com'
                className='input input-bordered eink-bordered h-11 w-full text-sm focus:outline-none'
                spellCheck='false'
                autoCapitalize='off'
                value={apiBaseUrl}
                onChange={(e) => setApiBaseUrl(e.target.value)}
              />
            </div>

            <div className='space-y-1.5'>
              <SectionTitle as='label' htmlFor='server-connection-node-base-url' className='block'>
                {_('Node Base URL')}
              </SectionTitle>
              <input
                id='server-connection-node-base-url'
                type='url'
                inputMode='url'
                placeholder={_('Optional')}
                className='input input-bordered eink-bordered h-11 w-full text-sm focus:outline-none'
                spellCheck='false'
                autoCapitalize='off'
                value={nodeBaseUrl}
                onChange={(e) => setNodeBaseUrl(e.target.value)}
              />
            </div>

            <div className='space-y-1.5'>
              <SectionTitle as='label' htmlFor='server-connection-supabase-url' className='block'>
                {_('Supabase URL')}
              </SectionTitle>
              <input
                id='server-connection-supabase-url'
                type='url'
                inputMode='url'
                placeholder='https://project.supabase.co'
                className='input input-bordered eink-bordered h-11 w-full text-sm focus:outline-none'
                spellCheck='false'
                autoCapitalize='off'
                value={supabaseUrl}
                onChange={(e) => setSupabaseUrl(e.target.value)}
              />
            </div>

            <div className='space-y-1.5'>
              <SectionTitle
                as='label'
                htmlFor='server-connection-supabase-anon-key'
                className='block'
              >
                {_('Supabase Anon Key')}
              </SectionTitle>
              <input
                id='server-connection-supabase-anon-key'
                type='password'
                placeholder={_('Public anon key')}
                className='input input-bordered eink-bordered h-11 w-full text-sm focus:outline-none'
                spellCheck='false'
                autoCapitalize='off'
                value={supabaseAnonKey}
                onChange={(e) => setSupabaseAnonKey(e.target.value)}
              />
            </div>

            <div className='flex justify-end'>
              <button
                type='button'
                onClick={handleManualConnect}
                disabled={
                  isConnecting ||
                  !serverUrl.trim() ||
                  !supabaseUrl.trim() ||
                  !supabaseAnonKey.trim()
                }
                className={clsx(
                  'btn btn-primary',
                  'h-10 min-h-10 rounded-lg border-0 px-5 text-sm font-medium',
                  'focus-visible:ring-primary/40 focus-visible:outline-none focus-visible:ring-2',
                  isConnecting && 'opacity-60',
                )}
              >
                {isConnecting ? (
                  <span className='loading loading-spinner loading-sm' />
                ) : (
                  _('Save Manual Configuration')
                )}
              </button>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
};

export default ServerConnectionForm;
