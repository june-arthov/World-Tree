import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	server: {
		host: '127.0.0.1',
		port: 5180,
		strictPort: true,
		// Allow the public hostname when proxied behind nginx; harmless for localhost.
		allowedHosts: ['xibudojo.com', 'www.xibudojo.com', 'localhost', '127.0.0.1'],
		hmr: { overlay: false }
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode (Svelte 5), matching the dingdong app.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// adapter-node: only used by `vite build`; dev runs via `vite dev`.
			adapter: adapter(),
			// Served behind nginx at xibudojo.com/app — base path so assets/routes
			// resolve under /app. (kit options sit at top level in the inline config.)
			paths: { base: '/app' }
		})
	]
});
