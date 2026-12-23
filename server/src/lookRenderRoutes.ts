// Local look render (/api/demo/look-render/*): a photo of the person and photos of garments in,
// a picture of that person wearing those garments out. FLUX.2 Klein Edit runs on this Mac through MFLUX
// (../../head_worker/look_render.py). No photo leaves the computer.
//
//   GET  /api/demo/look-render/availability      -> { available }   true when the MFLUX environment and the weights are installed
//   POST /api/demo/look-render/jobs              <- multipart: angle (front|side|back), optional "me" photo,
//                                                   item_<slot> photo and kind_<slot> (worn|flat) per slot
//                                                -> 202 { jobId }
//   GET  /api/demo/look-render/jobs/:jobId       -> { jobId, status, progress, imageUrl?, error? }
//   GET  /api/demo/look-render/jobs/:jobId/image -> the PNG, by job id only
//
// The routes stay under /api/demo, which the public tunnel blocks (docs/cloudflare-tunnel.md). One render runs at a
// time. Jobs live in memory: after a restart the old ids answer 404 and their folders are removed. The uploaded
// photos are deleted when a render ends; only look.png stays in data/look-render/<jobId>/.

import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express, Request, Response } from 'express';
import { readMultipartForm, UploadError } from './binaryHttp.ts';
import { PHOTO_TYPES } from './garmentLabels.ts';

export const LOOK_SLOTS = ['outerwear', 'tops', 'bottoms', 'shoes', 'accessories'] as const;
export type LookSlot = typeof LOOK_SLOTS[number];
const ANGLES = ['front', 'side', 'back'] as const;
type Angle = typeof ANGLES[number];

const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const MAX_FORM_BYTES = 6 * MAX_PHOTO_BYTES;
const MAX_WAITING_JOBS = 4;
const MAX_KEPT_JOBS = 20;
/** The first render loads about 4 GB of weights. 15 minutes also covers a slow Mac with little memory. */
const RENDER_TIMEOUT_MS = 15 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const MODELS = join(ROOT, 'models');
/** The same MFLUX environment and weights as normalization.py. head_worker/README.md explains the setup. */
const DEFAULT_PYTHON = join(MODELS, 'normalizer-env', 'bin', 'python');
const DEFAULT_WEIGHTS = join(MODELS, 'flux2-klein-4b-q4');
const DEFAULT_SCRIPT = join(ROOT, 'head_worker', 'look_render.py');
const DEFAULT_DATA_DIR = fileURLToPath(new URL('../data/look-render', import.meta.url));
/** The files normalization.available() checks. Keep both lists the same. */
const WEIGHT_FILES = [
  'text_encoder/0.safetensors', 'text_encoder/1.safetensors', 'text_encoder/model.safetensors.index.json',
  'transformer/0.safetensors', 'transformer/1.safetensors', 'transformer/model.safetensors.index.json',
  'vae/0.safetensors', 'vae/model.safetensors.index.json', 'tokenizer/tokenizer.json', 'tokenizer/tokenizer_config.json',
];

const ERRORS = {
  unavailable: 'Локальная генерация недоступна: установите MFLUX и FLUX.2 Klein (head_worker/README.md).',
  noItems: 'Выберите хотя бы одну вещь.',
  angle: 'Ракурс должен быть front, side или back.',
  kind: 'Тип вещи должен быть worn или flat.',
  photoType: 'Фото должно быть JPEG, PNG или WebP.',
  tooLarge: 'Фото слишком большие. Каждое до 20 МБ.',
  form: 'Не удалось прочитать форму с фото.',
  busy: 'Очередь генерации занята. Подождите, пока закончатся текущие образы.',
  failed: 'Не получилось собрать образ. Причина — в терминале локального сервера.',
  timeout: 'Генерация заняла слишком много времени.',
  notFound: 'Образ не найден. Соберите его заново.',
} as const;

/** What the Python script gets on stdin. See head_worker/look_render.py. */
export interface LookRenderRequest {
  weights: string;
  output: string;
  angle: Angle;
  person: string | null;
  garments: { slot: LookSlot; kind: 'worn' | 'flat'; path: string }[];
  width: number;
  height: number;
  steps: number;
  seed: number;
}

/** Runs one render and resolves when request.output exists. Tests pass a stand-in. */
export type RunLookRender = (request: LookRenderRequest, onProgress: (share: number) => void) => Promise<void>;

export interface LookRenderRouteOptions {
  dataDir?: string;
  pythonBin?: string;
  scriptPath?: string;
  weightsDir?: string;
  /** Overrides the check of the Python environment and the weights. */
  isAvailable?: () => boolean;
  runRender?: RunLookRender;
}

interface LookJob {
  id: string;
  status: 'queued' | 'running' | 'ready' | 'failed';
  progress: number;
  error?: string;
  request: LookRenderRequest;
}

/** Spawns the MFLUX Python with the request on stdin and reads "PROGRESS <share>" lines from stdout. */
export function pythonRenderer(pythonBin: string, scriptPath: string): RunLookRender {
  return (request, onProgress) => new Promise((resolve, reject) => {
    const child = spawn(pythonBin, [scriptPath], {
      cwd: ROOT,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: {
        ...process.env,
        HF_HOME: join(MODELS, 'huggingface'),
        HF_HUB_OFFLINE: '1',
        HF_HUB_DISABLE_TELEMETRY: '1',
        TRANSFORMERS_OFFLINE: '1',
      },
    });
    let stderrTail = '';
    let buffered = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, RENDER_TIMEOUT_MS);
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      buffered += chunk;
      const lines = buffered.split('\n');
      buffered = lines.pop() ?? '';
      for (const line of lines) {
        const match = /^PROGRESS ([0-9.]+)\s*$/.exec(line);
        if (match) onProgress(Number(match[1]));
      }
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderrTail = (stderrTail + chunk).slice(-4000);
    });
    child.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', code => {
      clearTimeout(timer);
      if (timedOut) reject(new Error('timeout'));
      else if (code === 0 && existsSync(request.output)) resolve();
      else {
        // The full error stays in this terminal: it can hold paths with the name of the computer's user.
        console.error(`[look-render] MFLUX exited with ${code}:\n${stderrTail}`);
        reject(new Error('failed'));
      }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(request));
  });
}

function extensionFor(type: string): string {
  return type === 'image/png' ? '.png' : type === 'image/webp' ? '.webp' : '.jpg';
}

export function registerLookRenderRoutes(app: Express, options: LookRenderRouteOptions = {}): void {
  const dataDir = options.dataDir ?? DEFAULT_DATA_DIR;
  const pythonBin = options.pythonBin ?? DEFAULT_PYTHON;
  const scriptPath = options.scriptPath ?? DEFAULT_SCRIPT;
  const weightsDir = options.weightsDir ?? DEFAULT_WEIGHTS;
  const runRender = options.runRender ?? pythonRenderer(pythonBin, scriptPath);
  const isAvailable = options.isAvailable ?? (() =>
    process.platform === 'darwin' && process.arch === 'arm64' &&
    existsSync(pythonBin) && existsSync(scriptPath) && WEIGHT_FILES.every(file => existsSync(join(weightsDir, file))));

  const jobs = new Map<string, LookJob>();
  const waiting: LookJob[] = [];
  let running = false;

  // Folders of an earlier run belong to no job anymore. They are removed before this process saves its first job,
  // and only the folders this module creates (named by a UUID).
  let staleRemoved = false;
  function removeStaleFolders() {
    if (staleRemoved) return;
    staleRemoved = true;
    if (!existsSync(dataDir)) return;
    for (const name of readdirSync(dataDir)) {
      if (UUID_PATTERN.test(name) && !jobs.has(name)) rmSync(join(dataDir, name), { recursive: true, force: true });
    }
  }

  const jobDir = (id: string) => join(dataDir, id);

  function forgetOldJobs() {
    const finished = [...jobs.values()].filter(job => job.status === 'ready' || job.status === 'failed');
    for (const job of finished.slice(0, Math.max(0, finished.length - MAX_KEPT_JOBS))) {
      jobs.delete(job.id);
      rmSync(jobDir(job.id), { recursive: true, force: true });
    }
  }

  async function runNext(): Promise<void> {
    if (running) return;
    const job = waiting.shift();
    if (!job) return;
    running = true;
    job.status = 'running';
    try {
      await runRender(job.request, share => {
        if (Number.isFinite(share)) job.progress = Math.max(job.progress, Math.min(1, Math.max(0, share)));
      });
      job.status = 'ready';
      job.progress = 1;
    } catch (error) {
      job.status = 'failed';
      job.error = error instanceof Error && error.message === 'timeout' ? ERRORS.timeout : ERRORS.failed;
      if (!(error instanceof Error) || !['timeout', 'failed'].includes(error.message)) console.error('[look-render]', error);
    } finally {
      // The uploaded photos are needed only for this render.
      const inputs = [job.request.person, ...job.request.garments.map(garment => garment.path)];
      for (const path of inputs) if (path) rmSync(path, { force: true });
      running = false;
      forgetOldJobs();
      void runNext();
    }
  }

  app.get('/api/demo/look-render/availability', (_request, response) => {
    response.set('Cache-Control', 'no-store').json({ available: isAvailable() });
  });

  app.post('/api/demo/look-render/jobs', async (request: Request, response: Response) => {
    let form: FormData;
    try {
      form = await readMultipartForm(request, MAX_FORM_BYTES);
    } catch (error) {
      if (!(error instanceof UploadError)) throw error;
      response.status(error.status).json({ error: error.status === 413 ? ERRORS.tooLarge : ERRORS.form });
      return;
    }
    const fail = (status: number, error: string) => {
      response.status(status).json({ error });
    };

    const angle = form.get('angle') ?? 'front';
    if (typeof angle !== 'string' || !(ANGLES as readonly string[]).includes(angle)) return fail(400, ERRORS.angle);

    const photo = (value: FormDataEntryValue | null) => value instanceof File && value.size > 0 ? value : null;
    const checkPhoto = (file: File) => {
      if (file.type && !PHOTO_TYPES.includes(file.type)) return ERRORS.photoType;
      if (file.size > MAX_PHOTO_BYTES) return ERRORS.tooLarge;
      return null;
    };

    const me = photo(form.get('me'));
    const items: { slot: LookSlot; kind: 'worn' | 'flat'; file: File }[] = [];
    for (const slot of LOOK_SLOTS) {
      const file = photo(form.get(`item_${slot}`));
      if (!file) continue;
      const kind = form.get(`kind_${slot}`) ?? 'flat';
      if (kind !== 'worn' && kind !== 'flat') return fail(400, ERRORS.kind);
      items.push({ slot, kind, file });
    }
    if (!items.length) return fail(400, ERRORS.noItems);
    for (const file of [me, ...items.map(item => item.file)]) {
      const problem = file && checkPhoto(file);
      if (problem) return fail(problem === ERRORS.tooLarge ? 413 : 400, problem);
    }
    if (!isAvailable()) return fail(503, ERRORS.unavailable);
    if (waiting.length >= MAX_WAITING_JOBS) return fail(429, ERRORS.busy);

    removeStaleFolders();
    const id = randomUUID();
    const dir = jobDir(id);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const save = async (file: File, name: string) => {
      const path = join(dir, name + extensionFor(file.type));
      writeFileSync(path, Buffer.from(await file.arrayBuffer()), { mode: 0o600 });
      return path;
    };
    const job: LookJob = {
      id,
      status: 'queued',
      progress: 0,
      request: {
        weights: weightsDir,
        output: join(dir, 'look.png'),
        angle: angle as Angle,
        person: me ? await save(me, 'me') : null,
        garments: [],
        width: 768,
        height: 1024,
        steps: 4,
        seed: 7,
      },
    };
    for (const item of items) {
      job.request.garments.push({ slot: item.slot, kind: item.kind, path: await save(item.file, `item_${item.slot}`) });
    }
    jobs.set(id, job);
    waiting.push(job);
    void runNext();
    response.status(202).json({ jobId: id });
  });

  app.get('/api/demo/look-render/jobs/:jobId', (request, response) => {
    const job = jobs.get(String(request.params.jobId ?? ''));
    if (!job) {
      response.status(404).json({ error: ERRORS.notFound });
      return;
    }
    response.set('Cache-Control', 'no-store').json({
      jobId: job.id,
      status: job.status,
      progress: job.progress,
      ...(job.status === 'ready' ? { imageUrl: `/api/demo/look-render/jobs/${job.id}/image` } : {}),
      ...(job.error ? { error: job.error } : {}),
    });
  });

  app.get('/api/demo/look-render/jobs/:jobId/image', (request, response) => {
    const job = jobs.get(String(request.params.jobId ?? ''));
    const file = job?.status === 'ready' ? job.request.output : null;
    if (!file || !existsSync(file)) {
      response.status(404).json({ error: ERRORS.notFound });
      return;
    }
    response.status(200);
    response.setHeader('Content-Type', 'image/png');
    response.setHeader('Content-Length', String(statSync(file).size));
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  });
}
