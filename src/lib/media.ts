import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { imageMetadata } from 'astro/assets/utils';

export interface MediaSize {
  width: number;
  height: number;
}

const cache = new Map<string, MediaSize | undefined>();

/**
 * Intrinsic size of a site asset, read at build time so components can emit
 * width/height (no layout shift) and lay out mixed-aspect plates precisely.
 *
 * `publicPath` is the URL the page uses, e.g. `/ai/assets/placeholder-x.jpeg`;
 * sync-docs.mjs copies those files into `public/assets/` before every build.
 * Returns undefined for anything that can't be read (remote URLs, video, …).
 */
export async function mediaSize(publicPath?: string): Promise<MediaSize | undefined> {
  if (!publicPath) return undefined;
  if (cache.has(publicPath)) return cache.get(publicPath);

  let size: MediaSize | undefined;
  try {
    const rel = publicPath.replace(/^\/ai\//, '');
    const meta = await imageMetadata(readFileSync(join(process.cwd(), 'public', rel)));
    if (meta?.width && meta?.height) size = { width: meta.width, height: meta.height };
  } catch {
    size = undefined;
  }
  cache.set(publicPath, size);
  return size;
}
