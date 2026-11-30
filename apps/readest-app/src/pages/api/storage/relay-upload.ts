import type { NextApiRequest, NextApiResponse } from 'next';
import { corsAllMethods, runMiddleware } from '@/utils/cors';
import { validateUserAndToken } from '@/utils/access';

export const config = {
  api: {
    bodyParser: false,
    responseLimit: false,
  },
};

const getS3EndpointHost = () => {
  try {
    const endpoint = process.env['S3_ENDPOINT'];
    if (!endpoint) return null;
    return new URL(endpoint).host;
  } catch {
    return null;
  }
};

const firstHeader = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

const normalizePositiveInt = (value: string | undefined) => {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
    return null;
  }
  return String(parsed);
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  await runMiddleware(req, res, corsAllMethods);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { user, token } = await validateUserAndToken(req.headers['authorization']);
  if (!user || !token) {
    return res.status(403).json({ error: 'Not authenticated' });
  }

  const rawUploadUrl = req.query['uploadUrl'];
  const uploadUrl = Array.isArray(rawUploadUrl) ? rawUploadUrl[0] : rawUploadUrl;
  if (!uploadUrl) {
    return res.status(400).json({ error: 'Missing uploadUrl' });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(uploadUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid uploadUrl' });
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return res.status(400).json({ error: 'Invalid uploadUrl protocol' });
  }

  const allowedHost = getS3EndpointHost();
  if (allowedHost && parsedUrl.host !== allowedHost) {
    return res.status(400).json({ error: 'uploadUrl host not allowed' });
  }

  const contentLength =
    normalizePositiveInt(firstHeader(req.headers['content-length'])) ??
    normalizePositiveInt(firstHeader(req.headers['x-relay-content-length']));
  if (!contentLength) {
    return res.status(411).json({
      error: 'Missing content-length header (or X-Relay-Content-Length fallback)',
    });
  }

  try {
    const headers: Record<string, string> = {
      'content-length': contentLength,
    };
    const contentType = firstHeader(req.headers['content-type']);
    if (contentType) {
      headers['content-type'] = contentType;
    }

    const upstreamResp = await fetch(parsedUrl.toString(), {
      method: 'PUT',
      headers,
      body: req as unknown as BodyInit,
      // Required for streaming request bodies in Node.js fetch.
      duplex: 'half',
    } as RequestInit);

    if (!upstreamResp.ok) {
      const errorText = await upstreamResp.text();
      console.error('Relay upload upstream failed:', {
        status: upstreamResp.status,
        userId: user.id,
        uploadHost: parsedUrl.host,
        message: errorText.slice(0, 300),
      });
      return res.status(upstreamResp.status).json({
        error: errorText || 'Relay upload failed',
      });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Relay upload failed:', error);
    return res.status(500).json({ error: 'Relay upload failed' });
  }
}
