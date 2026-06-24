import { treaty } from '@elysiajs/eden';
import type { App } from '$lib/server/elysia';

// Mounted inside this app under base path /app, so the API is at <origin>/app/api/*.
// `import type` is erased at build, so no server code reaches the client.
const origin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5180';

export const api = treaty<App>(`${origin}/app`);
