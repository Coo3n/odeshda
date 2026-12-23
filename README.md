# Odeshda

Виртуальный гардероб для троих. Примеряем одежду на 3D-аватаре, меняем слои и сравниваем образы. У каждого своя локальная копия приложения. Репозиторий публичный, поэтому личные фотографии и сгенерированные модели оставляем на компьютере.

[Задачи и роли](docs/team.md) · [Интерактивный план](docs/wardrobe.html) · [Правила для ИИ](AGENTS.md)

Откройте `docs/wardrobe.html` из клона в браузере, выберите роль и скопируйте первую задачу. Ветки для работы — `ui/*`, `scene/*` и `pipeline/*`. Изменения попадают в `main` через Pull Request после одного ревью.

Для демо с 12 вещами достаточно Node.js 24+ и npm. Для своих фотографий нужен [обработчик Python](head_worker/README.md#install-the-worker). В гостевом режиме гардероб пока сбрасывается при обновлении страницы.

Основа проекта — [Supergeil, версия 2c2dcdd](https://github.com/MrLesk/supergeil/tree/2c2dcddaad122e1b503a4abc667aea07d3fa0674). [Лицензия MIT](LICENSE) относится к исходному коду. У сторонних моделей собственные условия.

![Supergeil in the Street studio with the sun print hoodie, ecru trousers and the twelve-piece wardrobe](docs/images/mirror.jpg)

## Run the demo

You need **Git** and **[Node.js 24 or newer](https://nodejs.org/) with npm** on macOS or Linux. The demo works without an account, API keys, Python or a camera.

Open a terminal and run these commands.

```sh
git clone https://github.com/Coo3n/odeshda.git
cd odeshda
git config --local core.hooksPath .githooks
npm ci --prefix server
npm ci --prefix web
npm run dev
```

Open [localhost:5173](http://localhost:5173) in a browser with WebGL 2 or WebGPU. On your first visit, you’ll see the [synthetic studio model](docs/demo-packshots.md#studio-model) in a blue hoodie and ecru trousers, with 12 garments in the wardrobe.

> **Seeing `3D builds unavailable` in the terminal?** That’s expected if you skipped the optional Python setup. You can still try on every demo piece, adjust body measurements and ask the six stylists for suggestions.

Keep the terminal open while you use the mirror. Press **Ctrl+C** to stop. Next time, run `npm run dev` from the `supergeil` folder.

## Try a look

1. Select **Fitted black tee**, then **Oversized black tee**. The second tee replaces the first.
2. Open **Compare looks** and switch between **Before** and **Now**. Drag to turn the model and compare where the sleeves and hem fall.
3. Close comparison and add the **Cropped biker jacket** over the tee. Scroll or pinch to zoom in on the collar. Select the jacket again to take it off.

With a webcam, enable **Live movement** and raise an arm. Open **Compare looks** to replay up to three seconds of the same motion in each outfit.

For another idea, open **Ask stylists** and select **Try it** on a suggestion. Undo with **Ctrl+Z** or **Cmd+Z**. The [illustrated walkthrough](docs/localhost-demo.md) shows a second look with a camel coat.

## Make it yours

**Guest uploads disappear from the wardrobe on reload.** To keep your avatar and clothes across visits, [configure Auth0](web/README.md#auth0-settings) in the project’s `.env` file using the [example settings](.env.example). Restart the app and sign in **before** uploading. Guest items won’t transfer to your account.

### Without extra setup

- **Adjust your proportions.** Open **Edit avatar → Body details**, change your height or weight and select **Update body**. Signed-in users edit measurements in **Account**.
- **Use a body photo.** In **Edit avatar**, add a **Full-body photo** with your feet visible and arms slightly apart. Select **Update body**. You can skip the face photos.
- **Preview a saved head.** Choose **Edit avatar → Saved 3D head → Open .glb** and select a Supergeil head with embedded textures. **Restore previous head** ends the preview.

### With the optional Python worker

- **Try your own clothes.** [Install the Python 3.12 worker](head_worker/README.md#install-the-worker) and restart the app. Select **Add clothes** or drop a photo on the mirror. Use one garment per image against a plain background.
- **Build your face and hair.** On an Apple silicon Mac, [set up FLAME + FLUX](head_worker/README.md#flame--flux). Allow about 4.6 GB of disk space for the image model alone. Open **Edit avatar → Face · FLAME + FLUX**. If the setup message is still visible, select **Check again**.

Take three photos in even light. Face the camera for the first, then turn your head about 30° to the left and right for the other two. Keep your hair, chin and neck in frame. Select **Build avatar** and allow several minutes.

## Privacy and limits

The mirror is a visual guide. Fabric movement, hair volume and hidden surfaces are estimates. Clothes can overlap in extreme poses. Generated heads turn with the body and keep a fixed expression.

Live movement, full-body photos and `.glb` previews stay in the browser. Face and garment uploads go to the server running the mirror. Generated files can stay on that computer after a guest session. **Keep guest upload routes private.** See [storage and retention](head_worker/README.md#jobs-and-privacy).

Optional signed-in features can send garment cutouts, outfit images or microphone audio to OpenAI. Optional voice playback sends stylist text to ElevenLabs. See the [API guide](server/README.md) before enabling them.

<details>
<summary>Developer guides and checks</summary>

[Web app](web/README.md) · [Server](server/README.md) · [Python worker](head_worker/README.md) · [Head scripts](docs/head-scripts.md)

```sh
npm run typecheck --prefix server
npm test --prefix server
npm test --prefix web
npm run build --prefix web
# With the Python environment installed
.venv/bin/python -m unittest discover -s head_worker
```

</details>

## Licenses

Supergeil’s original source code is [MIT licensed](LICENSE). Third-party models have separate terms. Check [FLAME 2023 Open](https://flame.is.tue.mpg.de/modellicense.html), [FLUX.2 Klein](https://huggingface.co/mflux-community/flux2-klein-4b-mflux-q4), [Hunyuan3D-2mini](https://huggingface.co/tencent/Hunyuan3D-2mini/blob/main/LICENSE) (earlier heads) and the [landmark mapping source](https://github.com/Zielon/metrical-tracker/blob/c2a517244759d7eeaa0e84893d6748e75293f81a/LICENSE). **The mapping repository lists non-commercial research terms.** Check permission before commercial use.
