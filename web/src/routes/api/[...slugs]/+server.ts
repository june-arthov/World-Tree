import { app } from '$lib/server/elysia';

// The app is served under base path /app, but Elysia's routes are at /api/*.
// SvelteKit already base-strips `params.slugs`, so rebuild the path Elysia expects
// (/app/api/wishlist -> /api/wishlist) and hand it the normalized request.
export const fallback = ({
	request,
	params
}: {
	request: Request;
	params: { slugs: string };
}) => {
	const url = new URL(request.url);
	const normalized = new URL(`/api/${params.slugs ?? ''}${url.search}`, url.origin);
	return app.handle(new Request(normalized, request));
};
