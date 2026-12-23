// Loads and builds the user's 3D head via the local Supergeil server.
// A saved head belongs to an account (/api/avatar). A visitor in the demo studio is not signed in: they can build a head
// for the current visit (/api/demo/avatar). The worker removes these temporary heads after a day.

import type { AvatarFiles, FaceAngle } from '../types';
import { pollBuild } from './pollBuild';
import { fetchAsBlobUrl } from './privateFile';

export interface LoadedAvatarHead {
  /** Local blob: URL of the binary .glb model so Three.js GLTFLoader can load it without auth headers. */
  blobUrl: string;
  /** Sampled lit neck skin hex colour (e.g. "#bb866b") used to match the smooth mannequin body seamlessly. */
  neckSkinHex: string;
}

/** How far a head build is. buildAvatarHead reports this every time it has asked the server. */
export interface HeadBuildProgress {
  /** Index of the build step in progress, as the head worker counts them (head_worker/service.py). */
  step: number;
  /**
   * Local blob: URLs of the normalized face photos, in the order front, left, right.
   * Empty while the worker still normalizes them, and when they could not be downloaded.
   */
  normalizedFaceUrls: string[];
}

const FACE_ANGLES: FaceAngle[] = ['front', 'left', 'right'];

interface AvatarMetadataResponse {
  pending?: { jobId: string };
  avatar: {
    headUrl: string;
    neckSkinHex: string;
  } | null;
}

interface JobPollResponse {
  jobId: string;
  status: 'queued' | 'running' | 'ready' | 'failed';
  step: number;
  message?: string;
  error?: string | null;
  /** Where to download the normalized face photos. Null while the worker still normalizes them. */
  normalizedFaceUrls?: Record<FaceAngle, string> | null;
  preview?: { headUrl: string; neckSkinHex: string };
  avatar?: {
    headUrl: string;
    neckSkinHex: string;
  };
}

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

function authHeaders(idToken: string | null): HeadersInit {
  return idToken ? { Authorization: 'Bearer ' + idToken } : {};
}

// The normalized photos of the last build. A bubble on the mirror may still show them after the build has ended,
// so they are only freed when the next build brings new ones.
let lastNormalizedFaceUrls: string[] = [];

/**
 * Downloads the three normalized face photos as blob: URLs, in the order front, left, right.
 * The photos are only a preview. So when a download fails, the answer is an empty list and the build goes on.
 */
async function downloadNormalizedFaces(urls: Record<FaceAngle, string>, idToken: string | null): Promise<string[]> {
  try {
    const blobUrls = await Promise.all(FACE_ANGLES.map(angle => fetchAsBlobUrl(urls[angle], idToken)));
    lastNormalizedFaceUrls.forEach(url => URL.revokeObjectURL(url));
    lastNormalizedFaceUrls = blobUrls;
    return blobUrls;
  } catch (error) {
    console.warn('Could not load the normalized face photos', error);
    return [];
  }
}

/**
 * Loads the saved 3D head of the signed-in user. Returns null if the user has no head yet or the server is unreachable.
 * PRIVACY: there is no version of this for visitors who are not signed in, on purpose. A face must only show to its own user.
 */
export async function loadSavedAvatarHead(
  idToken: string,
  onResume: (step: number) => void,
  stopped: () => boolean,
  onPreview?: (head: LoadedAvatarHead) => void,
): Promise<LoadedAvatarHead | null> {
  try {
    const response = await fetch('/api/avatar', { headers: authHeaders(idToken) });
    if (!response.ok) return null;
    const data = (await response.json()) as AvatarMetadataResponse;
    const pending = data.pending;
    if (pending && !stopped()) {
      try {
        return await waitForHead(pending.jobId, idToken, progress => onResume(progress.step), {
          stopped, showPreviews: false, onPreview,
        });
      } catch {
        // A failed or expired build must not hide the previously saved portrait.
        if (stopped()) return null;
      }
    }
    if (!data.avatar) return null;
    const blobUrl = await fetchAsBlobUrl(data.avatar.headUrl, idToken);
    return { blobUrl, neckSkinHex: data.avatar.neckSkinHex };
  } catch {
    return null;
  }
}

/** Check before collecting portraits. Signed-in users can also use the mirror through a tunnel. */
export async function headAvailable(signal: AbortSignal, getIdToken?: () => Promise<string>): Promise<boolean> {
  const token = getIdToken ? await getIdToken() : null;
  const path = token ? '/api/avatar/availability' : '/api/demo/avatar/availability';
  const response = await fetch(path, { signal, headers: authHeaders(token) });
  return response.ok && (await response.json()).available === true;
}

/** Upload the three portraits, poll progress and download the finished .glb. */
export async function buildAvatarHead(
  face: NonNullable<AvatarFiles['face']>,
  idToken: string | null,
  onProgress: (progress: HeadBuildProgress) => void,
  onPreview?: (head: LoadedAvatarHead) => void,
): Promise<LoadedAvatarHead> {
  const form = new FormData();
  for (const angle of FACE_ANGLES) form.append(angle, face[angle]);

  const startUrl = idToken ? '/api/avatar/face' : '/api/demo/avatar/face';
  const startRes = await fetch(startUrl, {
    method: 'POST',
    headers: authHeaders(idToken),
    body: form,
  });
  if (!startRes.ok) {
    const errBody = await startRes.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error ?? `Avatar build start failed (${startRes.status})`);
  }

  const started = (await startRes.json()) as JobPollResponse;
  onProgress({ step: started.step ?? 0, normalizedFaceUrls: [] });
  return waitForHead(started.jobId, idToken, onProgress, { showPreviews: true, onPreview });
}

async function waitForHead(
  jobId: string,
  idToken: string | null,
  onProgress: (progress: HeadBuildProgress) => void,
  { stopped, showPreviews, onPreview }: {
    stopped?: () => boolean; showPreviews: boolean; onPreview?: (head: LoadedAvatarHead) => void;
  },
): Promise<LoadedAvatarHead> {
  let normalizedFaceUrls: string[] = [];
  let interval = 400;
  // The photos are asked for only once, also when that download fails.
  let askedForNormalizedFaces = false;
  let askedForHead = false;
  const pollUrl = idToken
    ? `/api/avatar/jobs/${encodeURIComponent(jobId)}`
    : `/api/demo/avatar/jobs/${encodeURIComponent(jobId)}`;

  for (;;) {
    await wait(interval);
    const pollRes = await pollBuild(pollUrl, authHeaders(idToken), stopped);
    if (!pollRes.ok) throw new Error(`Lost connection to avatar build job (${pollRes.status})`);
    const job = (await pollRes.json()) as JobPollResponse;
    if (job.step >= 2) interval = 2500;
    if (showPreviews && job.status === 'running' && job.normalizedFaceUrls && !askedForNormalizedFaces) {
      askedForNormalizedFaces = true;
      normalizedFaceUrls = await downloadNormalizedFaces(job.normalizedFaceUrls, idToken);
    }
    if (stopped?.()) throw new DOMException('Stopped polling', 'AbortError');
    onProgress({ step: job.step ?? 0, normalizedFaceUrls });

    // The preview is optional and may disappear as the final model replaces it.
    // Never let a failed preview interrupt polling or replace the saved head.
    if (job.status === 'running' && job.preview && onPreview && !askedForHead) {
      askedForHead = true;
      const blobUrl = await fetchAsBlobUrl(job.preview.headUrl, idToken).catch(() => null);
      if (blobUrl) {
        if (stopped?.()) URL.revokeObjectURL(blobUrl);
        else onPreview({ blobUrl, neckSkinHex: job.preview.neckSkinHex });
      }
    }

    if (job.status === 'failed') {
      throw new Error(job.error ?? 'Avatar 3D head generation failed.');
    }
    if (job.status === 'ready' && job.avatar) {
      const blobUrl = await fetchAsBlobUrl(job.avatar.headUrl, idToken);
      return { blobUrl, neckSkinHex: job.avatar.neckSkinHex };
    }
  }
}
