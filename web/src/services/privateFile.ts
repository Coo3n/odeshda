// Downloads of files that the page needs as data, for example the pictures of uploaded clothes.

/**
 * Downloads a file and returns it as a Blob: its bytes together with its type, for example "image/png".
 * Works for a file on our server and for a blob: URL of this page.
 *
 * Pass null as idToken for a file that needs no sign-in.
 */
export async function fetchAsBlob(url: string, idToken: string | null): Promise<Blob> {
  const response = await fetch(url, { headers: idToken ? { Authorization: 'Bearer ' + idToken } : {} });
  if (!response.ok) throw new Error(`Failed to download ${url} (${response.status})`);
  return response.blob();
}

/**
 * Downloads a file from our server and returns a local blob: URL for it. The server wants the sign-in header,
 * which an <img> tag or the three.js loader cannot send. A blob: URL needs no header.
 *
 * Pass null as idToken for a file that needs no sign-in.
 * The browser keeps the file in memory until URL.revokeObjectURL is called with the blob: URL.
 */
export async function fetchAsBlobUrl(url: string, idToken: string | null): Promise<string> {
  return URL.createObjectURL(await fetchAsBlob(url, idToken));
}
