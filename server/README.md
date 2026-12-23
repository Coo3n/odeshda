# Supergeil server

A small local service for the demo website in [`../web/`](../web/README.md).

- It stores what belongs to each signed-in user in a SQLite database: the body details (gender, height,
  weight and optional body proportions), the backdrop choice, the uploaded clothes with their photos, and the 3D head.
- It starts the voice control sessions at OpenAI.
- It names uploaded clothing photos: an OpenAI model looks at a photo and gives the garment a name and tags.
- It sends a mirror frame to GPT for six imagined outfit critiques.
- It passes the builds of the 3D head and of the 3D clothes to the Python worker in
  [`../head_worker/`](../head_worker/README.md). `npm start` also starts that worker when it is set up. Without
  the worker the server still runs, and only these two builds answer with an error.

## Run it

Use Node.js 24 or newer. The local demo starts without an `.env` file or API keys. If either Auth0
value is missing, the website hides sign-in and private API routes reject every token. To enable
accounts, set both values in `.env` using [the example](../.env.example) and restart both services.

For garment uploads, [install the Python worker](../head_worker/README.md#install-the-worker) on macOS or Linux. For new heads, [set up FLAME + FLUX](../head_worker/README.md#flame--flux) on an Apple silicon Mac.

Then start the API. Node runs the TypeScript files directly.

```bash
cd server
npm install
npm start
```

The server listens on <http://127.0.0.1:8787>. It checks the Python worker on <http://127.0.0.1:7788/health>
and starts it if needed. Stop any previous version of the worker first. You can set the shell variable
`HEAD_WORKER_URL` to a different local HTTP address such as `http://127.0.0.1:7790`. Keep both services local.
To run the website too, install dependencies in `web/`, then use `npm run dev` at the repository root instead
of `npm start` in this folder.

The worker processes one build at a time and stores progress in `server/data/worker-jobs.sqlite`.
Queued builds continue after a restart. A build interrupted while running reports a failure and needs
a fresh upload. Checking an existing job never starts another build. Test recovery from the repository root
with `.venv/bin/python -m unittest head_worker.test_job_queue`.

The server reads these values from the `.env` file in the repo root:

- `AUTH0_TENANT_DOMAIN` and `AUTH0_CLIENT_ID`. Both are public values. The server does not read the Auth0 client
  secrets.
- `OPENAI_KEY` enables voice control, garment naming and outfit feedback. The server reads this secret when it
  makes one of those requests and sends it only to OpenAI.
- `ELEVENLABS_KEY` (or `ELEVENLABS_API_KEY`) enables the **Listen** buttons. The key stays on the server.
- `ELEVENLABS_CRITIC_VOICES` can override individual voice IDs with saved custom voices. Set it to a JSON object
  keyed by `cruella`, `anna`, `karl`, `coco`, `law` and `iris`. Missing entries use the assigned ElevenLabs voices.

On start, Node prints one warning that SQLite is an experimental feature. That is expected.

Other commands: `npm test` runs the tests. `npm run typecheck` checks the TypeScript types.
`npm run label-photo -- path/to/photo.jpg` names one photo with a real call to OpenAI (see [Garment labels](#garment-labels)).

## The API

Every call in this table needs the header `Authorization: Bearer <Auth0 ID token>`.

| Call | Answer |
| --- | --- |
| `GET /api/profile` | `{ "profile": { "gender": "female", "heightCm": 168, "weightKg": 61 } }`, or `{ "profile": null }` when the user has saved nothing yet. |
| `PUT /api/profile` with the body `{ "gender": "female", "heightCm": 168, "weightKg": 61 }` | Saves the details and answers like `GET`. |
| `GET /api/preferences` | `{ "preferences": { "mood": "club" } }`, or `{ "preferences": null }` when the user has saved nothing yet. `mood` is the chosen backdrop. |
| `PUT /api/preferences` with the body `{ "mood": "club" }` | Saves the choice and answers like `GET`. |
| `GET /api/garments` | The user's uploaded clothes, newest first: `{ "garments": [{ "id": "upload-1-0", "details": { … }, "photoUrl": "/api/garments/upload-1-0/photo" }] }`. See [Uploaded clothes](#uploaded-clothes). |
| `PUT /api/garments/:id` with a `multipart/form-data` body: `details` (JSON text) and `photo` (one image file) | Saves the garment and answers `{ "garment": { … } }`. A garment with the same id is replaced. |
| `GET /api/garments/:id/photo` | The photo of one garment. |
| `DELETE /api/garments/:id` | Removes the garment and its photo. Status 204. |
| `GET /api/avatar` | `{ "avatar": { "headUrl": "/api/avatar/head.glb?v=…", "neckSkinHex": "#bb866b" } }`, or `{ "avatar": null }` when the user has no 3D head yet. See [The 3D head](#the-3d-head). |
| `GET /api/avatar/head.glb` | The user's 3D head as a `.glb` file. |
| `POST /api/voice/session` with the body `{ "sdp": "…", "questions": [ … ] }` | Starts a voice session at OpenAI and answers `{ "sdp": "…" }` with status 201. See [Voice sessions](#voice-sessions). |
| `POST /api/garments/labels` with one photo as the body, and its type in the `Content-Type` header (`image/jpeg`, `image/png` or `image/webp`) | `{ "labels": { "name": "OpenAI DevDay blue hoodie", "description": "blue hoodie", "category": "tops", "tags": ["blue", "hoodie", "logo", "casual"] } }`. See [Garment labels](#garment-labels). |
| `POST /api/critics/review` with a JPEG or JSON containing `jpeg` (base64) and `wardrobe` | Reviews the frame using GPT-5.4 mini. Returns `critiques` and optional `suggestions` for alternative garments. |
| `POST /api/critics/speech` with `{ "critic": "coco", "text": "…" }` | Sends the comment to ElevenLabs for the selected voice and returns MP3 audio. |

Errors come back as `{ "error": "…" }`. Status 401 means that the token is missing or not valid. Status 400 means
that the details, the voice request or the image are not valid. Status 413 means that the image exceeds its size limit.
Status 404 means that the user has no such garment or no head. Status 409 means that the wardrobe is full (200 garments for
one user) or a newer head build has replaced this one.
For OpenAI calls, status 503 means that `OPENAI_KEY` is missing, and status 502 means that OpenAI gave no usable answer.

Outfit feedback accepts JPEG frames up to 512 KiB. For suggestions, the website can include up to 64 wardrobe
items with their id, name, category and whether they are worn. The server sends the frame and choices to the
OpenAI Responses API with `store: false`. It does not save the frame or critiques in the local database.

The rules for the details are in `src/bodyProfile.ts`:

- `gender` is `"female"` or `"male"`.
- `heightCm` is a whole number from 100 to 250.
- `weightKg` is a whole number from 30 to 300.
- Optional `proportions` follow [the shared bounds](../shared/bodyProportions.ts). Body photos stay in the browser.

The website has the same options and limits in `web/src/services/bodyProfile.ts`. Change both files together.

The backdrop choice is one of the words in [`../shared/moods.ts`](../shared/moods.ts). The server and the website
both import this file.

## Uploaded clothes

The website saves a garment when a signed-in user has uploaded its photo and the garment is ready
(`src/wardrobeRoutes.ts`). A saved garment has three parts:

- The id. The website makes it. It may only have letters, digits, `-` and `_`.
- The photo: JPEG, PNG or WebP, up to 10 MB. The server stores the bytes in the database. The website sends the
  picture on the garment's tile: the normalized clothing from the 3D build, not the raw photo the user uploaded.
- The details: what the website needs to show the garment again, such as its name, category, tags and colour.
  The server does not read these fields. It checks that they are a JSON object of a sane size, stores them, and
  gives them back unchanged. So a new field on the website needs no change on the server. The website checks the
  fields when it loads a garment (`web/src/services/wardrobe.ts`).

The demo studio has no account, so it cannot save clothes.

## The 3D head

A signed-in user builds a 3D head from face photos. `src/avatarRoutes.ts` passes the photos to the Python worker
in [`../head_worker/`](../head_worker/README.md), and the website polls for progress less often during the longer FLUX stages.
The worker processes the photos locally. Once the browser checks a completed build, the server saves
the signed-in user's head in the database and removes the temporary 3D file. Starting another build
prevents an older status request from replacing the newer head.

Each build has a separate folder under `data/avatars/`. The worker removes the uploaded originals
when a job finishes or fails. It checks hourly and on startup for temporary previews and unclaimed heads
older than 24 hours. Closing the page before the final status check leaves the head unclaimed.

**A head shows a person's face. It must only go to that person.** `GET /api/avatar/head.glb` gives the head of the
signed-in user and of nobody else. A visitor of the demo studio is not signed in. Such a visitor can build a head
for the current visit: the routes under `/api/demo/avatar/` need no sign-in, and the server gives the finished
head only to a browser that knows the id of that build. Visitor heads stay in a temporary build folder. Keep each build ID private.

The calls of a build, for a signed-in user. A visitor of the demo studio uses the same calls under
`/api/demo/avatar/`, without the header.

| Call | Answer |
| --- | --- |
| `GET /api/avatar/availability` | Returns `{ "available": true }` when the worker reports that the FLAME + FLUX setup is ready. |
| `POST /api/avatar/face` | Send one file for each of `front`, `left` and `right` in a multipart form up to 40 MiB. Returns 202 with a job ID, 400 for an incomplete or extra set, or 503 if FLAME + FLUX is unavailable. |
| `GET /api/avatar/jobs/:jobId` | Check `status`, `step`, `message`, optional `normalizedFaceUrls` and `preview`. A ready result has an `avatar` with `headUrl` and `neckSkinHex`. |
| `GET /api/avatar/jobs/:jobId/faces/:angle` | Preview the `front`, `left` or `right` cutout. |
| `GET /api/avatar/jobs/:jobId/preview.glb` | Fetch the current 3D preview if the job is refining hair. |

The editor checks availability before asking for photos. The server verifies it again before writing any files. Intermediate views stay in the job folder and are removed with the uploads.

When a signed-in user reloads, `GET /api/avatar` can include `pending` with the latest uncollected `jobId`. The browser resumes polling that account’s job and keeps the previous avatar if the build failed. Guests should keep the tab open.

## 3D clothes

The website sends every uploaded clothing photo to `src/garment3dRoutes.ts`. The Python worker builds a 3D
garment locally for each mannequin. The separate [garment label](#garment-labels) feature can send a small
copy of the cutout to OpenAI for naming.

| Call | Answer |
| --- | --- |
| `POST /api/garment-3d/jobs` with a `multipart/form-data` body: the photo as `file` (JPEG, PNG or WebP, up to 20 MB) | Starts a build. Needs the sign-in header. Status 202 and `{ "jobId": "…", "status": "queued", … }`. |
| `POST /api/demo/garment-3d/jobs` with the same body | The same for a visitor of the demo studio, without sign-in. |
| `GET /api/garment-3d/jobs/:jobId` | How far the build is. While the build runs, the answer has `cutoutUrl`: `null` at first, and the address of the cutout as soon as the worker has normalized the photo. The website shows that picture and names the garment from it while the 3D garment is still built. When the status is `ready`, the answer has `garment` with `cutoutUrl`, `meshUrl`, `category` and `color`. |
| `GET /api/garment-3d/assets/:jobId/cutout.png` | The garment as a picture without a background. |
| `GET /api/garment-3d/assets/:jobId/mesh.glb?gender=male` | The 3D garment. `gender` is `male` or `female`. |

Four things to know:

- **Starting a build through the public address needs a sign-in.** The demo studio starts its
  builds through `/api/demo/garment-3d/jobs`, which needs no sign-in. The Cloudflare Tunnel blocks every path
  under `/api/demo` ([guide](../docs/cloudflare-tunnel.md)). So through the public address only a signed-in user
  can start a build. A visitor there who is not signed in gets a simple shape for an uploaded garment.
- The three `GET` calls need no sign-in. The id of a build is a random UUID, and whoever knows it can download
  the two files.
- The worker removes the uploaded original after processing. Cutouts and completed 3D files remain under
  `data/garments_3d/`, one folder per build.
- A signed-in user's garment is saved in the database with its photo and the address of its 3D file
  (`meshUrl` in the details). The 3D file itself stays in that folder. On another computer, or after the folder
  was emptied, the garment still shows, but as a simple shape.

## Voice sessions

Voice control lets the user tell the mirror what to wear. The website explains the whole flow in
[`../web/README.md`](../web/README.md#voice-control). The server's part is small:

1. The browser sends its "SDP offer" (a text that describes its audio connection) and the wardrobe questions.
2. The server adds the OpenAI key and the session settings, and asks OpenAI to start a session (`src/voice.ts`).
3. OpenAI's answer goes back to the browser. From then on the browser and OpenAI exchange the audio directly.
   No audio passes through this server.

**Every started session costs money.** OpenAI bills it per minute until it is closed. This is why the route goes
through `forSignedInUser` like every other route. Do not add a way to start a session without a sign-in.

The settings of a session are constants in `src/voice.ts`: the model, the instructions for the voice, and the
number of quiet seconds before standby.

## Garment labels

When a signed-in user uploads a clothing photo, the website asks this server for the garment's labels: a name, a
short description, the category and the tags. The wardrobe shows the name under the garment. The wardrobe filter
uses the tags. Voice control finds a garment by all of them.

The website does not send the raw photo. It waits until the build of the garment has normalized the photo, and
sends the normalized clothing: the clean cutout (`cutout.png`, see `src/garment3dRoutes.ts`). The naming then
runs while the 3D garment is built. A garment whose build failed before that point is not named. This section
calls the picture "the photo".

1. The browser makes the photo smaller and sends it as the body of the request.
2. The server sends the photo to an OpenAI model that can look at images (`src/garmentLabels.ts`). The request also
   holds the form of the answer, so the model can only choose a category and tags from our fixed lists.
3. The server checks the answer, drops every word that is not in the lists, and sends the labels to the browser.

The server does not save the photo or the labels.

The fixed lists are in [`../shared/garmentVocabulary.ts`](../shared/garmentVocabulary.ts). The server and the
website both import this file. Its first lines say how to add a tag.

**Every photo costs money**: one call to OpenAI, less than 0.05 cents in December 2026. This is why the route goes
through `forSignedInUser`. Do not add a way to name a photo without a sign-in.

The model, the wording of the instructions and the image detail are constants in `src/garmentLabels.ts`. The
wording was tested with real photos, and small changes there change the names. After a change, check the result
with a real call:

```bash
cd server
npm run label-photo -- path/to/photo.jpg
```

Measured in December 2026 with one photo of a hoodie with small print: an answer takes about 4 seconds.

Limits of this first version:

- Tested with one clear photo of one garment. Not tested yet: a garment without anything special, a photo with
  several garments, and a photo of a person who wears the garment.
- The browser cannot read every photo format, for example HEIC photos from an iPhone in most browsers. Such a
  garment keeps its file name.
- There are three categories. The model must choose one of them, also for a dress or for shoes.

## How the server knows who the user is

1. The user signs in at Auth0. Auth0 gives the website an ID token: a text that says who the user is, signed by Auth0.
2. The website sends this token with every call.
3. The server checks the token (`src/auth.ts`): Auth0 signed it, it comes from our Auth0 tenant, it was made for our
   website, and it has not expired. The server gets Auth0's public keys from the tenant for this check.
4. The user id in the token (`sub`) is the key of the user's row in the database.

The server never takes a user id from the URL or from the request body. This is what keeps each user in their own
row. Keep it that way: put every new route through `forSignedInUser` in `src/app.ts`.

Two limits of this setup:

- An ID token is valid for some hours after sign-in (Auth0's default is 10). After that the server answers 401, and
  the website asks the user to sign in again.
- ID tokens are made for the website itself. A real product would create an "API" in the Auth0 dashboard and send
  access tokens instead. The demo uses ID tokens because they need no change in the Auth0 dashboard.

## Where the data is

The database is the file `data/supergeil.sqlite`. The server creates it on first start. Everything the server
keeps for a signed-in user is in this one file, also the files: the 3D head and the clothing photos are stored as
bytes in a column (SQLite calls such a column a BLOB). Every table has the user's id at Auth0 in its key, for
example `auth0|abc123`.

| Table | Rows | Content |
| --- | --- | --- |
| `users` | One per user | `email` (from the token, empty when the sign-in method gives none), and the body details `gender`, `height_cm`, `weight_kg` and optional `proportions_json`. |
| `preferences` | One per user | `mood`: the chosen backdrop. |
| `garments` | One per uploaded garment | `garment_id`, `details_json` (the details as JSON text), `photo` (the bytes) and `photo_type`, for example `image/png`. |
| `avatar_heads` | One per user | `head_glb` (the bytes of the 3D head file) and `neck_skin_hex`, the skin colour for the mannequin's body. |

The times in `created_at` and `updated_at` are in UTC.

The database can grow quickly because it includes head models and clothing photos of up to 10 MB each.

To look at the rows, run this in the repo root. Do not select the two columns with bytes: the terminal would print
them as text.

```bash
sqlite3 -header -column server/data/supergeil.sqlite "select * from users"
sqlite3 -header -column server/data/supergeil.sqlite "select auth0_user_id, garment_id, details_json, length(photo) from garments"
sqlite3 -header -column server/data/supergeil.sqlite "select auth0_user_id, length(head_glb), neck_skin_hex, updated_at from avatar_heads"
```

**Never commit the `data/` folder.** It holds personal data, and the GitHub repository is public. The folder is in
`.gitignore`. Do not remove it from there.

To start with an empty database, stop the server and delete the file. This also deletes every saved head and
every saved garment.

The server adds the optional body proportions column to existing databases at startup. Future changes to
`src/usersDb.ts` should also preserve existing rows.

## Where things are

| File | Content |
| --- | --- |
| `src/main.ts` | Starts the server, and the Python worker when none runs yet. |
| `src/config.ts` | The port, the paths of the database file and of the work folders, the address of the Python worker, and the values from `.env`. |
| `src/auth.ts` | Checks an Auth0 ID token. |
| `src/app.ts` | The routes of the API. The routes for the clothes and for the 3D head are in their own files. |
| `src/bodyProfile.ts` | The rules for gender, height and weight. |
| `src/preferences.ts` | The rules for the backdrop choice. |
| `src/wardrobeRoutes.ts` | The routes for the uploaded clothes. |
| `src/avatarRoutes.ts` | The routes for the 3D head: starts a build at the head worker and stores the finished head. |
| `src/garment3dRoutes.ts` | The routes for the 3D clothes: starts a build at the same worker and sends the finished files. |
| `src/binaryHttp.ts` | Helpers for requests and answers that carry files. |
| `src/usersDb.ts` | Reads and writes the SQLite database. |
| `src/voice.ts` | Starts a voice session at OpenAI. |
| `src/garmentLabels.ts` | Asks OpenAI for the labels of a clothing photo. |
| `../shared/garmentVocabulary.ts` | The fixed lists of categories and tags. The website imports the same file. |
| `../shared/moods.ts` | The fixed list of backdrops. The website imports the same file. |
| `scripts/labelPhoto.ts` | Names one photo with a real call to OpenAI: `npm run label-photo -- <photo>`. |
| `src/critics.ts` | Defines the six personalities and sends a mirror frame to GPT for feedback. |
| `src/criticSpeech.ts` | Reads a critic’s comment with their assigned ElevenLabs voice. |
| `test/profileApi.test.ts` | Tests the API through real HTTP calls, with test tokens and a temporary database. |
| `test/wardrobeApi.test.ts` | Tests the routes for the backdrop choice and the uploaded clothes in the same way. |
| `test/avatarApi.test.ts` | Tests the routes for the 3D head with a stand-in for the head worker. It checks that a head only goes to its own user. |
| `test/garment3dApi.test.ts` | Tests who may start a 3D clothes build, with a stand-in for the worker. It never builds a garment. |
| `test/voiceApi.test.ts` | Tests the voice route with a stand-in for OpenAI. It never calls OpenAI. |
| `test/garmentLabels.test.ts` | Tests the labels route with a stand-in for OpenAI, and the check of OpenAI's answer. It never calls OpenAI. |
| `test/criticsApi.test.ts` | Checks authentication, image validation and response handling with a stand-in for OpenAI. |
