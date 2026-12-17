#!/usr/bin/env bun
// Post-build link check: resolve every local href/src in dist/**/*.html against
// the files Astro wrote and fail on any that leads nowhere. This is the ground
// truth the sync-time guard in sync-docs.mjs approximates: it needs no
// allowlist, and it also sees the links the page components and Starlight
// itself render. Runs as the last step of `bun run build`, so deploy.yml needs
// no extra step. The logic lives in link-guard.mjs so it can be unit-tested.

import { dirname, resolve } from 'node:path';
import { findUnresolvedHtmlLinks } from './link-guard.mjs';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');

let broken;
try {
  broken = findUnresolvedHtmlLinks(resolve(ROOT, 'dist'));
} catch (err) {
  console.error(`\n❌ check-dist-links: ${err.message}`);
  process.exit(1);
}

if (broken.length > 0) {
  console.error(`\n❌ check-dist-links: ${broken.length} link(s) in dist/ lead to no built file:`);
  for (const b of broken) console.error(`   ${b.file}  →  ${b.target}`);
  console.error('\nThese would 404 on the published site. Point the link at a /ai/ site path or an');
  console.error('absolute https:// URL, or add a rewrite rule in sync-docs.mjs / sanitize.mjs.');
  process.exit(1);
}
console.log('🔗 check-dist-links: every local href/src in dist/ resolves to a built file.');
