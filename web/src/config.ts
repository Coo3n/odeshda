// Public settings of the website.
// Everything in this file is safe to show in the browser. Secrets never belong here.

// vite.config.ts fills in these two values from the .env file in the repo root when the dev server starts.
declare const __AUTH0_DOMAIN__: string;
declare const __AUTH0_CLIENT_ID__: string;
declare const __AUTH0_LOCAL_ORIGIN__: string;

export const AUTH0_DOMAIN = __AUTH0_DOMAIN__;
export const AUTH0_CLIENT_ID = __AUTH0_CLIENT_ID__;
export const AUTH0_LOCAL_ORIGIN = import.meta.env.DEV ? __AUTH0_LOCAL_ORIGIN__ : '';
export const AUTH0_ENABLED = Boolean(AUTH0_DOMAIN && AUTH0_CLIENT_ID);

/**
 * The project's public repository on GitHub. The QR code popup (studio/QrCodeSheet.tsx) draws its code from this
 * text, so a new address only needs a change here.
 * Do not put the address of a Cloudflare Tunnel here (docs/cloudflare-tunnel.md): a tunnel leads to one developer's
 * own computer, and the popup shows its address to everybody who sees the screen.
 */
export const GITHUB_REPO_URL = 'https://github.com/MrLesk/supergeil';
