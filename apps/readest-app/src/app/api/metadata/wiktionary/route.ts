import { NextRequest, NextResponse } from 'next/server';

const WIKTIONARY_DEFINITION_API = 'https://en.wiktionary.org/api/rest_v1/page/definition';
const WIKTIONARY_API_USER_AGENT = 'Readest/1.0 (https://readest.com)';

export async function GET(request: NextRequest) {
  const word = request.nextUrl.searchParams.get('word')?.trim();

  if (!word) {
    return NextResponse.json({ error: 'Missing word parameter' }, { status: 400 });
  }

  const encodedWord = encodeURIComponent(word);
  const upstreamUrl = `${WIKTIONARY_DEFINITION_API}/${encodedWord}`;

  try {
    const upstreamResp = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Api-User-Agent': WIKTIONARY_API_USER_AGENT,
      },
      cache: 'no-store',
    });

    const text = await upstreamResp.text();
    const responseHeaders = {
      'Content-Type': upstreamResp.headers.get('content-type') || 'application/json',
    };

    if (!upstreamResp.ok) {
      return new NextResponse(text || '{"error":"Failed to fetch definitions"}', {
        status: upstreamResp.status,
        headers: responseHeaders,
      });
    }

    return new NextResponse(text, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error('Wiktionary proxy error:', error);
    return NextResponse.json({ error: 'Unable to fetch definitions' }, { status: 502 });
  }
}
