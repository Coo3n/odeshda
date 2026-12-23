import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Express, Request, Response } from 'express';
import type { ForSignedInUser } from './auth.ts';
import { readMultipartForm, sendBytes, UploadError } from './binaryHttp.ts';
import { AVATARS_DIR, HEAD_WORKER_URL } from './config.ts';
import type { UsersDb } from './usersDb.ts';

const FACE_ANGLES = ['front', 'left', 'right'] as const;
type FaceAngle = (typeof FACE_ANGLES)[number];

interface WorkerJobResponse {
  jobId: string;
  kind: string;
  previewSkinHex?: string;
  errorCode?: string;
  status: 'queued' | 'running' | 'ready' | 'failed';
  step: number;
  message: string;
  result: {
    neckSkinHex: string;
    timings: Record<string, number>;
  } | null;
}

export interface AvatarRouteOptions {
  avatarsDir?: string;
  workerUrl?: string;
}

function userFolderName(userId: string): string {
  return createHash('sha256').update(userId).digest('hex').slice(0, 24);
}

/**
 * Where the head worker saves the normalized photo of one face angle: in the owner's folder, under this name
 * (head_worker/flux_head.py). The worker writes all three photos during its first step.
 */
function normalizedFaceFile(workDir: string, angle: FaceAngle): string {
  return join(workDir, `selfie_${angle}_normalized.png`);
}

// Only these messages can reach the browser. Exceptions can contain private paths.
const BUILD_ERRORS = new Map([
  ['no_face', 'No face found. Try a clear photo in good light.'],
  ['multiple_faces', 'Use a photo with only your face in it.'],
  ['invalid_photo', 'This photo could not be read. Try a JPEG or PNG.'],
  ['face_too_small', 'Move closer so your face fills more of the photo.'],
  ['need_front', 'Include a clear photo looking toward the camera.'],
  ['missing_models', 'The local face models are missing. See the worker setup guide.'],
  ['flux_views', 'Choose one front photo and both three-quarter views for FLAME + FLUX.'],
  ['flux_missing', 'FLAME + FLUX is unavailable. Check the local worker and models, then try again.'],
  ['flux_failed', 'FLAME + FLUX could not finish. Use three clear views with the whole head and neck visible.'],
  ['interrupted', 'The worker restarted during your build. Please upload your photos again.'],
]);
const JOB_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

/** The worker counts its steps from 0. Step 0 normalizes the photos, so from step 1 on the three files exist. */
const FIRST_STEP_WITH_NORMALIZED_FACES = 1;

/** The addresses of the three normalized photos of one job, for the website. The routes are at the end of this file. */
function normalizedFaceUrls(ownerKey: string | null, jobId: string): Record<FaceAngle, string> {
  const jobUrl = `${ownerKey === null ? '/api/demo/avatar' : '/api/avatar'}/jobs/${encodeURIComponent(jobId)}`;
  return { front: `${jobUrl}/faces/front`, left: `${jobUrl}/faces/left`, right: `${jobUrl}/faces/right` };
}

const GLB_CONTENT_TYPE = 'model/gltf-binary';

/**
 * Sends one file from the disk, or status 404 when it does not exist.
 * "no-store" prevents reuse of an old preview after a different user signs in.
 */
function streamFile(filePath: string, contentType: string, response: Response): void {
  const stat = statSync(filePath, { throwIfNoEntry: false });
  if (!stat?.isFile()) {
    response.status(404).json({ error: 'File not found.' });
    return;
  }
  response.status(200);
  response.setHeader('Content-Type', contentType);
  response.setHeader('Content-Length', String(stat.size));
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  createReadStream(filePath).on('error', () => response.destroy()).pipe(response);
}

const MAX_FACE_UPLOAD_BYTES = 40 * 1024 * 1024;

type FaceSet<T> = Record<FaceAngle, T>;

/** Validate the whole form before touching disk. Older FLUX clients also send flux=true. */
async function readFacePhotos(request: Request): Promise<FaceSet<File>> {
  const form = await readMultipartForm(request, MAX_FACE_UPLOAD_BYTES);
  const invalid = () => new UploadError(400, BUILD_ERRORS.get('flux_views')!);
  if (form.has('flux')) {
    if (form.getAll('flux').length !== 1 || form.get('flux') !== 'true') throw invalid();
    form.delete('flux');
  }
  if ([...form.keys()].length !== FACE_ANGLES.length) throw invalid();
  const photo = (angle: FaceAngle) => {
    const file = form.get(angle);
    if (!(file instanceof File) || !file.size) throw invalid();
    return file;
  };
  return { front: photo('front'), left: photo('left'), right: photo('right') };
}

async function saveFacePhotos(photos: FaceSet<File>, uploadDir: string): Promise<FaceSet<string>> {
  mkdirSync(uploadDir, { recursive: true, mode: 0o700 });
  const paths = {} as FaceSet<string>;
  for (const angle of FACE_ANGLES) {
    const file = photos[angle];
    const ext = file.type === 'image/png' ? '.png' : '.jpg';
    paths[angle] = join(uploadDir, `raw_${angle}${ext}`);
    writeFileSync(paths[angle], Buffer.from(await file.arrayBuffer()), { mode: 0o600 });
  }
  return paths;
}

export function registerAvatarRoutes(
  app: Express,
  users: UsersDb,
  forSignedInUser: ForSignedInUser,
  options: AvatarRouteOptions = {},
): void {
  const avatarsDir = options.avatarsDir ?? AVATARS_DIR;
  const workerUrl = options.workerUrl ?? HEAD_WORKER_URL;
  async function headAvailable() {
    const health = await fetch(`${workerUrl}/health`, { signal: AbortSignal.timeout(1500), redirect: 'error' })
      .then(reply => reply.ok ? reply.json() as Promise<{ flux?: boolean }> : null)
      .catch(() => null);
    return health?.flux === true;
  }

  async function sendAvailability(response: Response) {
    response.set('Cache-Control', 'no-store').json({ available: await headAvailable() });
  }

  // Every job gets an isolated folder. Only the authenticated user's hash or the demo
  // namespace can select it, so ownership checks survive a restart without storing a user id.
  const ownerDir = (ownerKey: string | null) => join(avatarsDir, ownerKey === null ? 'demo' : userFolderName(ownerKey));
  const jobWorkDir = (ownerKey: string | null, jobId: string) => join(ownerDir(ownerKey), jobId);
  const ownsJob = (ownerKey: string | null, jobId: string) => JOB_ID.test(jobId) && existsSync(join(jobWorkDir(ownerKey, jobId), 'submitted'));
  const currentBuild = (ownerKey: string | null) => join(ownerDir(ownerKey), 'current-build');

  function previewFile(ownerKey: string | null, jobId: string) {
    if (!ownsJob(ownerKey, jobId)) return;
    if (ownerKey !== null && (!existsSync(currentBuild(ownerKey)) ||
        readFileSync(currentBuild(ownerKey), 'utf8') !== jobId)) return;
    const work = jobWorkDir(ownerKey, jobId);
    if (readFileSync(join(work, 'submitted'), 'utf8') !== 'flux') return;
    return join(work, 'uploads', 'flux-head', 'preview.glb');
  }

  function sendPreview(ownerKey: string | null, request: Request, response: Response) {
    const file = previewFile(ownerKey, String(request.params.jobId));
    if (!file) {
      response.status(404).json({ error: 'Preview not available.' });
      return;
    }
    streamFile(file, GLB_CONTENT_TYPE, response);
  }

  async function startJobForOwner(ownerKey: string | null, request: Request, response: Response): Promise<void> {
    const jobId = randomUUID();
    const workDir = jobWorkDir(ownerKey, jobId);
    const uploadDir = join(workDir, 'uploads');
    let faces: FaceSet<string>;
    try {
      const photos = await readFacePhotos(request);
      if (!await headAvailable()) throw new UploadError(503, BUILD_ERRORS.get('flux_missing')!);
      faces = await saveFacePhotos(photos, uploadDir);
    } catch (error: unknown) {
      rmSync(workDir, { recursive: true, force: true });
      const status = error instanceof UploadError ? error.status : 400;
      response.status(status).json({ error: error instanceof UploadError ? error.message : 'Invalid upload.' });
      return;
    }

    let workerResponse: globalThis.Response;
    try {
      workerResponse = await fetch(`${workerUrl}/jobs/head`, {
        method: 'POST', signal: AbortSignal.timeout(10_000), redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        // Protocol 2 workers need this explicit flag to select FLAME + FLUX.
        body: JSON.stringify({ jobId, userDir: workDir, faces, flux: true }),
      });
    } catch {
      rmSync(uploadDir, { recursive: true, force: true });
      response.status(503).json({ error: `The local 3D head worker does not answer at ${workerUrl}.` });
      return;
    }

    if (!workerResponse.ok) {
      rmSync(uploadDir, { recursive: true, force: true });
      response.status(502).json({ error: 'The local 3D head worker rejected the job.' });
      return;
    }

    const payload = (await workerResponse.json()) as WorkerJobResponse;
    writeFileSync(join(workDir, 'submitted'), 'flux');
    if (ownerKey !== null) writeFileSync(currentBuild(ownerKey), jobId);
    response.status(202).json({
      jobId,
      status: payload.status,
      step: payload.step,
      message: payload.message,
    });
  }

  async function pollJobForOwner(ownerKey: string | null, jobId: string, response: Response): Promise<void> {
    if (!ownsJob(ownerKey, jobId)) {
      response.status(404).json({ error: 'Job not found.' });
      return;
    }

    let workerResponse: globalThis.Response;
    try {
      workerResponse = await fetch(`${workerUrl}/jobs/${jobId}`, { signal: AbortSignal.timeout(5000), redirect: 'error' });
    } catch {
      response.status(503).json({ error: 'Could not reach the local 3D head worker.' });
      return;
    }

    if (!workerResponse.ok) {
      response.status(workerResponse.status).json({ error: 'Job not found on worker.' });
      return;
    }

    const job = (await workerResponse.json()) as WorkerJobResponse;
    if (job.jobId !== jobId || job.kind !== 'head') {
      response.status(404).json({ error: 'Job not found.' });
      return;
    }
    if (job.status === 'ready' && job.result) {
      // Only read our own fixed path. Never follow a path supplied in a status response.
      const headFile = join(jobWorkDir(ownerKey, jobId), 'head.glb');
      if (ownerKey === null) {
        if (!existsSync(headFile)) {
          response.status(404).json({ error: 'The build file is no longer available.' });
          return;
        }
        writeFileSync(join(jobWorkDir(null, jobId), 'submitted'), 'ready');
        response.json({
          jobId: job.jobId,
          status: 'ready',
          step: 3,
          message: job.message,
          avatar: {
            headUrl: `/api/demo/avatar/jobs/${encodeURIComponent(jobId)}/head.glb`,
            neckSkinHex: job.result.neckSkinHex,
          },
          timings: job.result.timings,
        });
        return;
      }

      // A late poll for a superseded build must never overwrite a newer head.
      const marker = currentBuild(ownerKey);
      const current = existsSync(marker) && readFileSync(marker, 'utf8');
      if (current !== jobId && current !== `saved:${jobId}`) {
        response.status(409).json({ error: 'A newer build has started.' });
        return;
      }
      let stored = users.getAvatar(ownerKey);
      if (current === jobId || !stored) {
        if (!existsSync(headFile)) {
          response.status(404).json({ error: 'The build file is no longer available.' });
          return;
        }
        stored = users.saveAvatar(ownerKey, {
          headGlb: readFileSync(headFile),
          neckSkinHex: job.result.neckSkinHex,
        });
        writeFileSync(marker, `saved:${jobId}`);
        rmSync(headFile, { force: true });
      }
      response.json({
        jobId: job.jobId,
        status: 'ready',
        step: 3,
        message: job.message,
        avatar: {
          headUrl: `/api/avatar/head.glb?v=${encodeURIComponent(stored.updatedAt)}`,
          neckSkinHex: stored.neckSkinHex,
        },
        timings: job.result.timings,
      });
      return;
    }

    if (job.status === 'failed' && ownerKey !== null) {
      const marker = currentBuild(ownerKey);
      if (existsSync(marker) && readFileSync(marker, 'utf8') === jobId) writeFileSync(marker, `failed:${jobId}`);
    }
    const preview = job.status === 'running' && job.step === 3 && job.previewSkinHex
      ? previewFile(ownerKey, jobId) : undefined;
    response.json({
      jobId: job.jobId,
      status: job.status,
      step: job.step,
      message: job.message,
      preview: preview && existsSync(preview) ? {
        headUrl: `${ownerKey === null ? '/api/demo/avatar' : '/api/avatar'}/jobs/${jobId}/preview.glb`,
        neckSkinHex: job.previewSkinHex,
      } : undefined,
      error: job.status === 'failed' ? BUILD_ERRORS.get(job.errorCode ?? '') ?? 'The head build failed. Try another photo.' : null,
      // The website shows these photos while the later steps run. Null while the worker still normalizes them.
      normalizedFaceUrls: job.step >= FIRST_STEP_WITH_NORMALIZED_FACES ? normalizedFaceUrls(ownerKey, jobId) : null,
    });
  }

  /** Sends one normalized face photo of a job to the owner of that job. Anyone else gets status 404. */
  function sendNormalizedFace(ownerKey: string | null, request: Request, response: Response): void {
    const jobId = String(request.params.jobId ?? '');
    // The angle comes from the URL. Only the three known names are accepted, so it can never point to another file.
    const angle = FACE_ANGLES.find(known => known === request.params.angle);
    if (!ownsJob(ownerKey, jobId) || !angle) {
      response.status(404).json({ error: 'Photo not found.' });
      return;
    }
    streamFile(normalizedFaceFile(jobWorkDir(ownerKey, jobId), angle), 'image/png', response);
  }

  // --- Authenticated per-user avatar endpoints ---
  app.get('/api/avatar', forSignedInUser((user, _request, response) => {
    const stored = users.getAvatar(user.userId);
    // Let this account reconnect after a reload without uploading photographs
    // again. The ordinary poll route still checks ownership and supersession.
    const marker = currentBuild(user.userId);
    const jobId = existsSync(marker) ? readFileSync(marker, 'utf8') : '';
    const pending = ownsJob(user.userId, jobId) ? { jobId } : undefined;
    response.json({
      pending,
      avatar: stored ? {
        headUrl: `/api/avatar/head.glb?v=${encodeURIComponent(stored.updatedAt)}`,
        neckSkinHex: stored.neckSkinHex,
      } : null,
    });
  }));

  app.get('/api/avatar/head.glb', forSignedInUser((user, _request, response) => {
    const headGlb = users.getAvatarHeadGlb(user.userId);
    if (!headGlb) {
      response.status(404).json({ error: 'No generated head saved for this account.' });
      return;
    }
    sendBytes(response, headGlb, GLB_CONTENT_TYPE);
  }));

  app.get('/api/avatar/availability', forSignedInUser((_user, _request, response) => sendAvailability(response)));
  app.post('/api/avatar/face', forSignedInUser((user, request, response) => startJobForOwner(user.userId, request, response)));

  app.get('/api/avatar/jobs/:jobId', forSignedInUser((user, request, response) => {
    const jobId = String(request.params.jobId ?? '');
    return pollJobForOwner(user.userId, jobId, response);
  }));

  app.get('/api/avatar/jobs/:jobId/faces/:angle', forSignedInUser((user, request, response) => {
    sendNormalizedFace(user.userId, request, response);
  }));

  app.get('/api/avatar/jobs/:jobId/preview.glb', forSignedInUser((user, request, response) => {
    sendPreview(user.userId, request, response);
  }));

  // --- Local Demo Studio endpoints (used only when visiting without signing in) ---
  app.get('/api/demo/avatar/availability', (_request, response) => sendAvailability(response));

  app.post('/api/demo/avatar/face', (request, response) => startJobForOwner(null, request, response));

  app.get('/api/demo/avatar/jobs/:jobId', (request, response) => {
    const jobId = String(request.params.jobId ?? '');
    return pollJobForOwner(null, jobId, response);
  });

  app.get('/api/demo/avatar/jobs/:jobId/faces/:angle', (request, response) => {
    sendNormalizedFace(null, request, response);
  });

  app.get('/api/demo/avatar/jobs/:jobId/preview.glb', (request, response) => {
    sendPreview(null, request, response);
  });

  app.get('/api/demo/avatar/jobs/:jobId/head.glb', (request, response) => {
    const jobId = String(request.params.jobId ?? '');
    if (!ownsJob(null, jobId) || readFileSync(join(jobWorkDir(null, jobId), 'submitted'), 'utf8') !== 'ready') {
      response.status(404).json({ error: 'Head model not found.' });
      return;
    }
    streamFile(join(jobWorkDir(null, jobId), 'head.glb'), GLB_CONTENT_TYPE, response);
  });
}
