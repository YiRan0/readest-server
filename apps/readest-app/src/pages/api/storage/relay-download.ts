import type { NextApiRequest, NextApiResponse } from 'next';
import { Readable } from 'stream';
import { corsAllMethods, runMiddleware } from '@/utils/cors';
import { validateUserAndToken } from '@/utils/access';

export const config = {
  api: {
    responseLimit: false,
  },
};

const PASS_THROUGH_HEADERS = [
  'content-type',
  'content-length',
  'content-disposition',
  'etag',
  'last-modified',
  'accept-ranges',
];

const getS3EndpointHost = () => {
  try {
    const endpoint = process.env['S3_ENDPOINT'];
    if (!endpoint) return null;
    return new URL(endpoint).host;
  } catch {
    return null;
  }
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  await runMiddleware(req, res, corsAllMethods);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { user, token } = await validateUserAndToken(req.headers['authorization']);
  if (!user || !token) {
    return res.status(403).json({ error: 'Not authenticated' });
  }

  const rawDownloadUrl = req.query['downloadUrl'];
  const downloadUrl = Array.isArray(rawDownloadUrl) ? rawDownloadUrl[0] : rawDownloadUrl;
  if (!downloadUrl) {
    return res.status(400).json({ error: 'Missing downloadUrl' });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(downloadUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid downloadUrl' });
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return res.status(400).json({ error: 'Invalid downloadUrl protocol' });
  }

  const allowedHost = getS3EndpointHost();
  if (allowedHost && parsedUrl.host !== allowedHost) {
    return res.status(400).json({ error: 'downloadUrl host not allowed' });
  }

  try {
    const upstreamResp = await fetch(parsedUrl.toString(), { method: 'GET' });
    if (!upstreamResp.ok) {
      const errorText = await upstreamResp.text();
      return res.status(upstreamResp.status).json({
        error: errorText || 'Relay download failed',
      });
    }

    if (!upstreamResp.body) {
      return res.status(502).json({ error: 'Relay download body is empty' });
    }

    PASS_THROUGH_HEADERS.forEach((name) => {
      const value = upstreamResp.headers.get(name);
      if (value) {
        res.setHeader(name, value);
      }
    });
    res.setHeader('cache-control', 'no-store');
    res.status(200);

    const nodeReadable = Readable.fromWeb(
      upstreamResp.body as Parameters<typeof Readable.fromWeb>[0],
    );
    nodeReadable.on('error', (error) => {
      console.error('Relay download stream error:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Relay download failed' });
      } else {
        res.end();
      }
    });
    nodeReadable.pipe(res);
  } catch (error) {
    console.error('Relay download failed:', error);
    return res.status(500).json({ error: 'Relay download failed' });
  }
}
