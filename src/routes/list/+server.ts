import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** The page was called "List" before; keep old bookmarks working. */
export const GET: RequestHandler = ({ url }) => redirect(308, `/history${url.search}`);
