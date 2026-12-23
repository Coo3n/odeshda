# Local 3D worker

The mirror sends new garment and face builds to a Python process on the computer running the API. The [bundled wardrobe, body editor and saved head preview](../README.md#make-it-yours) also work without this process.

## Install the worker

Use Python 3.12 on macOS or Linux. Run these commands from the repository root with [uv](https://docs.astral.sh/uv/). Skip environment creation if you already have a compatible `.venv`.

```sh
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python -r requirements.txt
.venv/bin/python head_worker/setup_models.py
```

The setup script verifies two MediaPipe downloads against pinned SHA-256 checksums. The face detector finds landmarks. The segmenter separates hair, skin, clothing and background. Files in `models/` stay out of Git.

**For garments**, this completes setup. Run `npm run dev` and try **Add clothes**. For a new face, finish the following steps first.

## FLAME + FLUX

New heads use **FLAME 2023 Open** and **FLUX.2 Klein 4B** locally on an Apple silicon Mac. Allow about 4.6 GB for the image model, plus space for Python packages and temporary results. No paid image service is needed.

### 1. Get the template and landmark mapping

Download [FLAME 2023 Open](https://flame.is.tue.mpg.de/) from the project. Keep `FLAME2023Open.zip` intact in `models/` or your Downloads folder. An extracted `flame2023_Open.pkl` works in either location. Use the Open release.

The mapping connects MediaPipe facial points to the FLAME mesh. The [mapping repository’s license](https://github.com/Zielon/metrical-tracker/blob/c2a517244759d7eeaa0e84893d6748e75293f81a/LICENSE) lists non-commercial scientific research terms. Review those terms before downloading. If they cover your use, install the pinned file and check it.

```sh
curl -fL 'https://raw.githubusercontent.com/Zielon/metrical-tracker/c2a517244759d7eeaa0e84893d6748e75293f81a/flame/mediapipe/mediapipe_landmark_embedding.npz' \
  -o models/mediapipe_landmark_embedding.npz
echo '8863363013fc6fe3752d4318ea02a1784970200616a54b785920cdd0568816fc  models/mediapipe_landmark_embedding.npz' | shasum -a 256 -c -
```

### 2. Install the local image editor

MFLUX runs in its own Python environment. Skip the first command if that environment already exists. The download uses [the 4-bit community conversion](https://huggingface.co/mflux-community/flux2-klein-4b-mflux-q4).

```sh
uv venv --python 3.12 models/normalizer-env
uv pip install --python models/normalizer-env/bin/python 'mflux==0.24.0'
models/normalizer-env/bin/hf download mflux-community/flux2-klein-4b-mflux-q4 \
  --revision 794cd159538149ad9830848508c31f0ea7088e58 \
  --local-dir models/flux2-klein-4b-q4
```

### 3. Check the installation

Start the [mirror](../README.md#run-the-demo) with `npm run dev`. Node starts the worker. If a separate worker is already running, let its current job finish before restarting it. In another terminal, run the following check.

```sh
curl -fsS http://127.0.0.1:7788/health
```

Look for `"flux":true`. This checks the machine and required files. `modelLoaded` can stay false until the first photo arrives. If the check fails, verify the paths above and run `.venv/bin/python head_worker/setup_models.py` again. Choose **Check again** in the editor after setup.

### 4. Build a head

Open **Edit avatar** and add three photos or choose **Use webcam**. Use one front view and two turns of about 30° in opposite directions. Keep your hairstyle, expression and lighting consistent. Include the top of the hair, chin and neck. Show one face per photo. The server accepts JPEG, PNG and HEIC with a combined request limit of 40 MiB.

Choose **Build avatar**. Allow several minutes. The worker checks which way each photo faces, fits the shared FLAME shape and estimates hair from the visible areas. FLUX produces three reference views. For loose hair on both sides of the jaw, the mirror can show a rotatable preview while three more edits refine the sides and back. Only the final head replaces a saved head. The unseen back is an estimate and the face has a fixed expression.

The [script guide](../docs/head-scripts.md) explains how to inspect intermediate results. To preview a finished head without saving it, choose **Edit avatar → Open .glb**. Use a self-contained Supergeil export with embedded textures. Changing height adjusts the head fit without rebuilding it.

## Building a garment

Use a single centred item, ideally a transparent cutout or a front view against a plain background. A descriptive file name helps the worker infer the cut, material and category. The [garment pipeline](garment_pipeline.py) prepares a cutout. The [pattern](garment_pattern.py) and [mesh](garment_mesh.py) steps fit panels to both mannequins. The unseen back is estimated from the front.

To rebuild the 24 bundled garment models, run `.venv/bin/python scripts/build_photoreal_demo_wardrobe.py` from the repository root with the [demo cutouts](../docs/demo-packshots.md).

## Jobs and privacy

Only the [local API](../server/README.md#the-3d-head) should call the worker on `127.0.0.1:7788`. For manual testing, start it with `.venv/bin/python head_worker/service.py --port 7788 --preload`. Run the offline tests with `.venv/bin/python -m unittest discover -s head_worker`.

| Request | Purpose |
| --- | --- |
| `GET /health` | Check `ok`, `modelLoaded`, `flux` and protocol version 2. |
| `POST /jobs/head` | Submit a unique `jobId`, its `userDir` and exactly three `faces` paths named `front`, `left` and `right`. |
| `POST /jobs/garment` | Submit a unique `jobId`, its `workDir`, `imagePath` and optional `filename`. |
| `GET /jobs/<jobId>` | Read progress, available results and a safe error code on portrait failure. |

The [queue](job_queue.py) stores job state in `server/data/worker-jobs.sqlite`. It processes one job at a time. Queued work survives a restart. Upload again if a running build was interrupted.

The worker removes raw uploads and intermediate model files after each job. It checks hourly for finished head jobs older than 24 hours and removes temporary heads and previews. Signed-in heads stay in the account database. Garment cutouts and 3D files can remain on the host. Keep build IDs, uploads, results and model files private.
