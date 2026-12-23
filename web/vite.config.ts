import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// The repo keeps one .env file in its root folder, one level above web/.
const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));

// Auth0 has http://localhost:5173 registered, and the Cloudflare Tunnel uses the same port.
const DEV_PORT = 5173;

// The website calls /api/... on its own address. Vite passes those calls on to the local server in server/,
// so the browser only ever talks to one address. The port is PORT in server/src/config.ts. Change both together.
const API_SERVER = 'http://127.0.0.1:8787';

export default defineConfig(({ mode }) => {
  // Every value that is read from .env here is listed in ../.env.example. When you read a new value, add it there too.
  const env = loadEnv(mode, REPO_ROOT, ['AUTH0_', 'SUPERGEIL_TUNNEL_HOST']);
  const auth0Domain = (env.AUTH0_TENANT_DOMAIN ?? '').trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
  const auth0ClientId = (env.AUTH0_CLIENT_ID ?? '').trim();
  const localOrigin = new URL(env.AUTH0_LOCAL_ORIGIN?.trim() || 'http://localhost:' + DEV_PORT);
  if (localOrigin.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(localOrigin.hostname) ||
      localOrigin.href !== localOrigin.origin + '/') {
    throw new Error('AUTH0_LOCAL_ORIGIN must be a local HTTP origin such as http://localhost:5173.');
  }

  const tunnelHost = env.SUPERGEIL_TUNNEL_HOST?.trim().toLowerCase();
  if (tunnelHost && !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(tunnelHost)) {
    throw new Error('SUPERGEIL_TUNNEL_HOST must be a hostname such as supergeil.example.com.');
  }

  return {
    plugins: [react()],
    server: {
      host: tunnelHost ? '127.0.0.1' : undefined,
      port: DEV_PORT,
      strictPort: true,
      allowedHosts: tunnelHost ? [tunnelHost] : [],
      proxy: { '/api': API_SERVER },
    },
    preview: { port: DEV_PORT, strictPort: true, proxy: { '/api': API_SERVER } },
    // SECURITY: every value in `define` is copied into the public JavaScript that the browser downloads.
    // Only public values belong here. Never add AUTH0_CLIENT_SECRET or any other secret.
    define: {
      __AUTH0_DOMAIN__: JSON.stringify(auth0Domain),
      __AUTH0_CLIENT_ID__: JSON.stringify(auth0ClientId),
      __AUTH0_LOCAL_ORIGIN__: JSON.stringify(localOrigin.origin),
    },
  };
});
