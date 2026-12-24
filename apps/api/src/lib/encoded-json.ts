import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { Request, Response } from 'express';

const compress = promisify(gzip);

/** An answer that is ready to go out, so a crowd asking for it together costs one encode. */
export interface EncodedJson {
  etag: string;
  plain: Buffer;
  gzipped: Buffer;
}

export async function encode(value: unknown): Promise<EncodedJson> {
  const plain = Buffer.from(JSON.stringify(value));
  // Made from the content, so it is the same on every server and changes with the smallest detail.
  const etag = `"${createHash('sha1').update(plain).digest('base64url')}"`;
  return { etag, plain, gzipped: await compress(plain, { level: 5 }) };
}

export function sendEncoded(
  req: Request,
  res: Response,
  body: EncodedJson,
  cacheControl = 'no-cache',
): void {
  res.set({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl,
    Vary: 'Accept-Encoding',
    ETag: body.etag,
  });
  if (req.fresh) {
    res.status(304).end();
  } else if (req.acceptsEncodings('gzip')) {
    res.set('Content-Encoding', 'gzip').end(body.gzipped);
  } else {
    res.end(body.plain);
  }
}
