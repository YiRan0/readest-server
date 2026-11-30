import { NextRequest, NextResponse } from 'next/server';
import { getServerRuntimeConfig } from '@/services/runtimeConfig';

export const dynamic = 'force-dynamic';

const isLoopbackHost = (value: string) => {
  try {
    const hostname = new URL(value).hostname;
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
};

const preferRequestOrigin = (configured: string | undefined, requestOrigin: string) => {
  if (!configured) return requestOrigin;
  return isLoopbackHost(configured) && !isLoopbackHost(requestOrigin) ? requestOrigin : configured;
};

const rewriteLoopbackOrigin = (configured: string | undefined, requestOrigin: string) => {
  if (!configured) return undefined;
  if (!isLoopbackHost(configured) || isLoopbackHost(requestOrigin)) return configured;
  const configuredUrl = new URL(configured);
  return `${requestOrigin}${configuredUrl.pathname.replace(/\/+$/, '')}`;
};

const getRequestOrigin = (request: NextRequest) => {
  const forwardedProto = request.headers.get('x-forwarded-proto');
  const forwardedHost = request.headers.get('x-forwarded-host');
  const host = forwardedHost || request.headers.get('host');
  if (!host) return request.nextUrl.origin;
  const protocol = forwardedProto || request.nextUrl.protocol.replace(/:$/, '');
  return `${protocol}://${host}`;
};

export function GET(request: NextRequest) {
  const runtimeConfig = getServerRuntimeConfig();
  const requestOrigin = getRequestOrigin(request);
  const apiBaseUrl = preferRequestOrigin(runtimeConfig.apiBaseUrl, requestOrigin);
  const supabaseUrl =
    rewriteLoopbackOrigin(runtimeConfig.supabaseUrl, requestOrigin) ?? `${apiBaseUrl}/supabase`;

  if (!supabaseUrl || !runtimeConfig.supabaseAnonKey) {
    return NextResponse.json(
      { error: 'Server is missing public Supabase client configuration' },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      apiBaseUrl,
      supabaseUrl,
      supabaseAnonKey: runtimeConfig.supabaseAnonKey,
      ...(runtimeConfig.nodeBaseUrl
        ? { nodeBaseUrl: rewriteLoopbackOrigin(runtimeConfig.nodeBaseUrl, requestOrigin) }
        : {}),
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    },
  );
}
