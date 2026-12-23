# Share the dev demo with Cloudflare Tunnel

The tunnel gives the demo a stable HTTPS address while it runs on your Mac. Use a subdomain of a domain you manage in Cloudflare. The examples below use `supergeil.example.com`.

## Set up the hostname and login once

1. Install the connector on the Mac with `brew install cloudflared`.
2. Create a dedicated, remotely managed Cloudflare Tunnel named `supergeil`. Apply these ingress rules in order. The first rule keeps the local guest avatar API private because it shares a single avatar and upload area. It also blocks the start of a 3D clothes build without sign-in (`/api/demo/garment-3d/jobs`), because a build can cost money at OpenAI: through the tunnel, a visitor who is not signed in gets a simple shape for an uploaded garment. The public mirror can use its built-in mannequin, and signed-in users can use their own avatars.

   ```bash
   cf tunnels config update <TUNNEL_ID> --tunnel-config-ingress '[
     {"hostname":"supergeil.example.com","path":"(?i)^/api/demo(/|$)","service":"http_status:404"},
     {"hostname":"supergeil.example.com","service":"http://127.0.0.1:5173"},
     {"service":"http_status:404"}
   ]'
   ```

3. Add a proxied CNAME record for the demo hostname pointing to `<TUNNEL_ID>.cfargotunnel.com`. Keep the connector token in a private file outside the repo, for example `~/.cloudflared/supergeil.token` with file permissions `600`. [Cloudflare Tunnel setup](https://developers.cloudflare.com/tunnel/get-started/)
4. Open the Auth0 application that matches `AUTH0_CLIENT_ID` in the repo's `.env`. Append `https://supergeil.example.com` to **Allowed Callback URLs**, **Allowed Logout URLs**, and **Allowed Web Origins**. Keep the existing entries, including `http://localhost:5173`. The app uses the current site address for both sign-in and sign-out. [Auth0 application settings](https://support.auth0.com/center/s/article/Edit-Application-settings-via-API)

## Run the demo

Run each command in its own terminal from the repo root. If the demo is already running, restart it with the hostname setting.

```bash
SUPERGEIL_TUNNEL_HOST=supergeil.example.com npm run dev
```

```bash
cloudflared tunnel --no-autoupdate run --token-file ~/.cloudflared/supergeil.token
```

The first command starts the local server and the website together: see [Run the demo](../README.md#run-the-demo). Only the website reads the hostname setting.

Open the HTTPS address and try sign-in and sign-out. Vite forwards `/api` calls to the Node server on port 8787 through the same address.

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://supergeil.example.com/
curl -sS -o /dev/null -w '%{http_code}\n' https://supergeil.example.com/api/profile
curl -sS -o /dev/null -w '%{http_code}\n' https://supergeil.example.com/api/demo/avatar
```

Expect `200` for the page, `401` for the profile without a token, and `404` for the local guest avatar route. The public link serves Vite's development files and works while the Mac is awake and both commands are running. Stop `cloudflared` to take the link offline.
