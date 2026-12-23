// Helpers for requests and answers that carry files (photos, 3D models) instead of JSON.

import { Readable, Transform } from 'node:stream';
import type { Request, Response } from 'express';

/** An upload the server refuses. `status` is the HTTP status for the answer, and the message is safe to show. */
export class UploadError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Reads the body of a "multipart/form-data" request: a form that can hold files next to text fields.
 * Throws an UploadError when the body is not such a form, cannot be read, or is larger than maxBytes.
 */
export async function readMultipartForm(request: Request, maxBytes: number): Promise<FormData> {
  const contentType = request.headers['content-type'] ?? '';
  if (!contentType.includes('multipart/form-data')) {
    throw new UploadError(400, 'Send the data as multipart/form-data.');
  }

  // A browser says how large the body is before it sends it. A body that is too large is refused before it is read.
  // (For a missing or broken number the comparison is false, and the counting below still protects the server.)
  if (Number(request.headers['content-length']) > maxBytes) {
    throw new UploadError(413, 'The upload is too large.');
  }

  // Count the bytes while they arrive and stop at the limit. Without this, one request could fill the memory.
  let receivedBytes = 0;
  let tooLarge = false;
  const stopAtLimit = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      receivedBytes += chunk.length;
      tooLarge = receivedBytes > maxBytes;
      done(tooLarge ? new Error('The upload is too large.') : null, chunk);
    },
  });

  // Node can read a form from a web-style Request. So the Express request is wrapped in one.
  const webRequest = new Request('http://127.0.0.1/upload', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: Readable.toWeb(request.pipe(stopAtLimit)) as ReadableStream,
    duplex: 'half',
  } as RequestInit);

  try {
    return await webRequest.formData();
  } catch {
    // Throw away the rest of the body. A browser only reads our answer after it has sent everything.
    request.unpipe(stopAtLimit);
    request.resume();
    throw tooLarge ? new UploadError(413, 'The upload is too large.') : new UploadError(400, 'The form could not be read.');
  }
}

/**
 * Sends bytes that the server holds in memory, for example a photo or a 3D model from the database.
 * "no-store" tells the browser to keep no copy, because the next save puts new bytes under the same address.
 * "nosniff" tells the browser to trust the content type and never to guess another one.
 */
export function sendBytes(response: Response, bytes: Uint8Array, contentType: string): void {
  response.status(200);
  response.setHeader('Content-Type', contentType);
  response.setHeader('Content-Length', String(bytes.byteLength));
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.end(bytes);
}
