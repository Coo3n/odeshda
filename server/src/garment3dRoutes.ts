// Local garment build routes (/api/garment-3d/*).
//
//   POST /api/garment-3d/jobs                       <- multipart form with "file" (one clothing photo)
//                                                   -> 202 { jobId, status }       needs the sign-in header
//   POST /api/demo/garment-3d/jobs                  the same for visitors of the demo studio, without sign-in
//   GET  /api/garment-3d/jobs/:jobId                -> while the build runs: { jobId, status, step, message, cutoutUrl, error }
//                                                      cutoutUrl is null until the worker has normalized the photo
//                                                   -> when it is ready: { jobId, status, step, message, garment: { cutoutUrl, meshUrl, category, color } }
//   GET  /api/garment-3d/assets/:assetId/cutout.png -> transparent RGBA garment cutout
//   GET  /api/garment-3d/assets/:assetId/mesh.glb   -> Textured 3D garment .glb (?gender=male|female)
//
// A local build uses shared processing time. A start needs a sign-in, or it
// comes through the route for visitors. That route begins with /api/demo, and the public tunnel blocks every path
// under /api/demo (docs/cloudflare-tunnel.md). So only someone at this computer can start a build without sign-in.
// Do not add a start route outside /api/demo that needs no sign-in.
//
// The three GET routes need no sign-in: an <img> tag and the 3D loader cannot send the header. The id of a build
// (a random UUID) is the only key to its files: whoever knows the id can download the cutout and the mesh.
// The files stay on the disk, in GARMENTS_3D_DIR. They are not in the database and they belong to no user.
// The build itself runs in the Python worker: ../../head_worker/garment_pipeline.py.

import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Express, Request, Response } from 'express';
import type { ForSignedInUser } from './auth.ts';
import { readMultipartForm, UploadError } from './binaryHttp.ts';
import { GARMENTS_3D_DIR, HEAD_WORKER_URL } from './config.ts';
import { PHOTO_TYPES } from './garmentLabels.ts';

const MAX_CLOTHES_UPLOAD_BYTES = 20 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GLB_CONTENT_TYPE = 'model/gltf-binary';

/**
 * What the website gets when a build has failed. The worker's own error text (job.error) stays on this computer,
 * because it can hold file paths with the name of the computer's user. The worker prints the full error in the
 * terminal of the server.
 */
const GARMENT_BUILD_FAILED = 'The 3D garment build failed. The terminal of the local server shows why.';

interface WorkerGarmentJob {
  jobId: string;
  kind: string;
  errorCode?: string;
  status: 'queued' | 'running' | 'ready' | 'failed';
  step: number;
  message: string;
  /**
   * True as soon as the worker has written cutout.png, the normalized clothing. That is early in a build: the 3D
   * garment is still being fitted. The worker sets it in report_cutout_ready (head_worker/service.py).
   */
  cutoutReady: boolean;
  result: {
    category: 'tops' | 'outerwear' | 'bottoms';
    color: string;
    timings: Record<string, number>;
  } | null;
}

export interface Garment3dRouteOptions {
  garmentsDir?: string;
  workerUrl?: string;
}

function streamDiskFile(filePath: string, contentType: string, response: Response): void {
  if (!existsSync(filePath)) {
    response.status(404).json({ error: 'File not found.' });
    return;
  }
  const stat = statSync(filePath);
  response.status(200);
  response.setHeader('Content-Type', contentType);
  response.setHeader('Content-Length', String(stat.size));
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  createReadStream(filePath).on('error', () => response.destroy()).pipe(response);
}

export function registerGarment3dRoutes(app: Express, forSignedInUser: ForSignedInUser, options: Garment3dRouteOptions = {}): void {
  const garmentsDir = options.garmentsDir ?? GARMENTS_3D_DIR;
  const workerUrl = options.workerUrl ?? HEAD_WORKER_URL;

  /** Saves the uploaded photo and starts its build at the worker. Both start routes below use this. */
  async function startBuild(request: Request, response: Response): Promise<void> {
    let form: FormData;
    try {
      form = await readMultipartForm(request, MAX_CLOTHES_UPLOAD_BYTES);
    } catch (error) {
      if (!(error instanceof UploadError)) throw error;
      response.status(error.status).json({ error: error.message });
      return;
    }

    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) {
      response.status(400).json({ error: 'Attach a clothing photo as "file".' });
      return;
    }
    if (file.type && !PHOTO_TYPES.includes(file.type)) {
      response.status(400).json({ error: `The photo must be one of: ${PHOTO_TYPES.join(', ')}.` });
      return;
    }

    const jobId = randomUUID();
    const workDir = join(garmentsDir, jobId);
    mkdirSync(workDir, { recursive: true, mode: 0o700 });
    const ext = file.type === 'image/png' ? '.png' : file.type === 'image/webp' ? '.webp' : '.jpg';
    const imagePath = join(workDir, `source${ext}`);
    writeFileSync(imagePath, Buffer.from(await file.arrayBuffer()));

    let workerResponse: globalThis.Response;
    try {
      workerResponse = await fetch(`${workerUrl}/jobs/garment`, {
        method: 'POST', signal: AbortSignal.timeout(10_000), redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId,
          workDir,
          imagePath,
          filename: file.name || `garment${ext}`,
        }),
      });
    } catch {
      rmSync(imagePath, { force: true });
      response.status(503).json({ error: `The local 3D worker does not answer at ${workerUrl}.` });
      return;
    }

    if (!workerResponse.ok) {
      rmSync(imagePath, { force: true });
      response.status(502).json({ error: 'The local 3D worker rejected the garment job.' });
      return;
    }

    const payload = (await workerResponse.json()) as WorkerGarmentJob;
    response.status(202).json({
      jobId,
      status: payload.status,
      step: payload.step,
      message: payload.message,
    });
  }

  // For a signed-in user. The build belongs to no user, the sign-in only decides who may start one.
  app.post('/api/garment-3d/jobs', forSignedInUser((_user, request, response) => startBuild(request, response)));
  // For a visitor of the demo studio. Keep this path under /api/demo: see the note at the top of this file.
  app.post('/api/demo/garment-3d/jobs', startBuild);

  app.get('/api/garment-3d/jobs/:jobId', async (request, response) => {
    const jobId = String(request.params.jobId ?? '');
    if (!UUID_PATTERN.test(jobId) || !existsSync(join(garmentsDir, jobId))) {
      response.status(404).json({ error: 'Job not found.' });
      return;
    }

    let workerResponse: globalThis.Response;
    try {
      workerResponse = await fetch(`${workerUrl}/jobs/${jobId}`, { signal: AbortSignal.timeout(5000), redirect: 'error' });
    } catch {
      response.status(503).json({ error: 'Could not reach the local 3D worker.' });
      return;
    }

    if (!workerResponse.ok) {
      response.status(workerResponse.status).json({ error: 'Job not found.' });
      return;
    }

    const job = (await workerResponse.json()) as WorkerGarmentJob;
    if (job.jobId !== jobId || job.kind !== 'garment') {
      response.status(404).json({ error: 'Job not found.' });
      return;
    }
    if (job.status === 'ready' && job.result) {
      const meshPath = join(garmentsDir, jobId, 'garment_male.glb');
      if (!existsSync(meshPath) || !existsSync(join(garmentsDir, jobId, 'garment_female.glb')) ||
          !existsSync(join(garmentsDir, jobId, 'cutout.png'))) {
        response.status(404).json({ error: 'The garment files are no longer available.' });
        return;
      }
      const ver = Math.floor(statSync(meshPath).mtimeMs);
      response.json({
        jobId: job.jobId,
        status: 'ready',
        step: job.step,
        message: job.message,
        garment: {
          cutoutUrl: `/api/garment-3d/assets/${jobId}/cutout.png?v=${ver}`,
          meshUrl: `/api/garment-3d/assets/${jobId}/mesh.glb?v=${ver}`,
          category: job.result.category,
          color: job.result.color,
        },
        timings: job.result.timings,
      });
      return;
    }

    response.json({
      jobId: job.jobId,
      status: job.status,
      step: job.step,
      message: job.message,
      // The website shows the normalized clothing and names the garment from it while the 3D garment is still built.
      cutoutUrl: job.cutoutReady ? `/api/garment-3d/assets/${jobId}/cutout.png` : null,
      error: job.status === 'failed'
        ? job.errorCode === 'interrupted' ? 'The worker restarted during the build. Upload the garment again.' : GARMENT_BUILD_FAILED
        : null,
    });
  });

  app.get('/api/garment-3d/assets/:assetId/cutout.png', (request, response) => {
    const assetId = String(request.params.assetId ?? '');
    if (!UUID_PATTERN.test(assetId)) {
      response.status(404).json({ error: 'Cutout not found.' });
      return;
    }
    streamDiskFile(join(garmentsDir, assetId, 'cutout.png'), 'image/png', response);
  });

  app.get('/api/garment-3d/assets/:assetId/mesh.glb', (request, response) => {
    const assetId = String(request.params.assetId ?? '');
    if (!UUID_PATTERN.test(assetId)) {
      response.status(404).json({ error: 'Mesh not found.' });
      return;
    }
    const gender = request.query.gender === 'female' ? 'female' : 'male';
    streamDiskFile(join(garmentsDir, assetId, `garment_${gender}.glb`), GLB_CONTENT_TYPE, response);
  });
}
