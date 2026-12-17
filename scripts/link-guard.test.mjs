import { describe, expect, test, afterEach } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { classifyLinkTarget, findUnresolvedMdxLinks, findUnresolvedHtmlLinks } from './link-guard.mjs';

// Build a throwaway tree from { 'a/b.mdx': '…' } and return fn(root).
const scratch = [];
function withTree(files, fn) {
  const root = mkdtempSync(join(tmpdir(), 'link-guard-'));
  scratch.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return fn(root);
}
afterEach(() => { while (scratch.length) rmSync(scratch.pop(), { recursive: true, force: true }); });

describe('classifyLinkTarget', () => {
  test.each([
    ['https://github.com/pokanop/ai/blob/main/LICENSE', 'absolute'],
    ['http://example.org/x.md', 'absolute'],
    ['mailto:hi@pokanop.com', 'absolute'],
    ['//cdn.example.org/x.svg', 'absolute'],
    ['#tips', 'anchor'],
    ['#', 'anchor'],
    ['/ai/skills/docs/refactor/', 'internal'],
    ['/ai/', 'internal'],
    ['/ai', 'internal'],
    ['/ai/assets/foo.png?v=2#x', 'internal'],
  ])('%s is %s', (raw, expected) => {
    expect(classifyLinkTarget(raw)).toBe(expected);
  });

  // Each of these is resolved against the page when rendered, so by form
  // alone none of them is known to land on a published page.
  test.each([
    'LICENSE', 'NOTICE', '.github/', 'MAINTAINERS',
    'references/format', 'refactor/', '../refactor/', './x/',
    '/outside-base/', '/ai-not-the-base/',
  ])('%s is relative', raw => {
    expect(classifyLinkTarget(raw)).toBe('relative');
  });
});

describe('findUnresolvedMdxLinks', () => {
  test('flags an extensionless relative link that reaches the generated MDX verbatim (POK-920)', () => {
    const offenders = withTree({ 'skills/docs/code-review.mdx': 'Body.\n\nSee [NOTICE](NOTICE) for attributions.\n' },
      root => findUnresolvedMdxLinks(root));
    expect(offenders).toEqual([{ file: 'skills/docs/code-review.mdx', line: 3, target: 'NOTICE' }]);
  });

  test('still flags relative .md targets, whatever directory they sit in', () => {
    const offenders = withTree({
      'skills/docs/a.mdx': 'see [schema](references/checklist-schema.md) and [b](../b/SKILL.md)',
      'prompts/images/index.mdx': '[x](styles/foo.md)',
    }, root => findUnresolvedMdxLinks(root));
    expect(offenders.map(o => o.target)).toEqual(['styles/foo.md', 'references/checklist-schema.md', '../b/SKILL.md']);
  });

  test.each(['LICENSE', 'NOTICE', '.github/', 'MAINTAINERS', 'references/format'])('flags ](%s)', target => {
    const offenders = withTree({ 'index.mdx': `[t](${target})` }, root => findUnresolvedMdxLinks(root));
    expect(offenders.map(o => o.target)).toEqual([target]);
  });

  test('flags a /root path outside the /ai/ base: it leaves the site on GitHub Pages', () => {
    const offenders = withTree({ 'index.mdx': '[x](/outside-base/) [y](/ai/skills/)' }, root => findUnresolvedMdxLinks(root));
    expect(offenders.map(o => o.target)).toEqual(['/outside-base/']);
  });

  test('allows ../<skill>/ only on a skill page, where it lands on the sibling', () => {
    const files = {
      'skills/docs/refactor.mdx': 'then [debug-and-fix](../debug-and-fix/) and [anchored](../idea-to-prd/#overview)',
      'skills/index.mdx': '[not deep enough](../refactor/)',
      'skills/docs/refactor/references/guide.mdx': '[wrong depth](../debug-and-fix/)',
      'prompts/images/index.mdx': '[not here either](../refactor/)',
    };
    const offenders = withTree(files, root => findUnresolvedMdxLinks(root));
    expect(offenders.map(o => `${o.file}:${o.line} → ${o.target}`)).toEqual([
      'prompts/images/index.mdx:1 → ../refactor/',
      'skills/docs/refactor/references/guide.mdx:1 → ../debug-and-fix/',
      'skills/index.mdx:1 → ../refactor/',
    ]);
  });

  test('leaves absolute, anchor, /ai/ and mailto: links alone, in Markdown and in HTML attributes', () => {
    const files = {
      'index.mdx': [
        '[a](https://example.org/LICENSE) [b](http://x/y.md) [c](#tips) [d](/ai/skills/docs/refactor/) [e](mailto:hi@pokanop.com)',
        '<a href="/ai/contributing/">f</a> <img src="/ai/assets/foo.svg" />',
        '[g](https://example.org/x.md) [![badge](https://img.shields.io/x.svg)](https://github.com/pokanop/ai)',
      ].join('\n'),
    };
    expect(withTree(files, root => findUnresolvedMdxLinks(root))).toEqual([]);
  });

  test('classifies the stripped path, so a site path with an anchor or query is still a site path', () => {
    const files = { 'index.mdx': '[a](/ai#top) [b](/ai?from=nav) [c](/ai/#top) [d](#top) [e](#)' };
    expect(withTree(files, root => findUnresolvedMdxLinks(root))).toEqual([]);
  });

  test('skips inline code spans: a link shown as an example in backticks is not a live one', () => {
    const files = { 'skills/docs/a.mdx': 'Write `[x](NOTICE)` to link, and `<img src="LICENSE">` for images.' };
    expect(withTree(files, root => findUnresolvedMdxLinks(root))).toEqual([]);
    const mixed = { 'skills/docs/a.mdx': 'Write `[x](NOTICE)` to link. See also [LICENSE](LICENSE). <img src="MAINTAINERS">' };
    expect(withTree(mixed, root => findUnresolvedMdxLinks(root))).toEqual([
      { file: 'skills/docs/a.mdx', line: 1, target: 'LICENSE' },
      { file: 'skills/docs/a.mdx', line: 1, target: 'MAINTAINERS' },
    ]);
  });

  test('skips fenced code blocks: a target there is literal text, not a live link', () => {
    const files = { 'skills/docs/a.mdx': '```text\nsee [NOTICE](NOTICE)\n```\n\n~~~\n[also](LICENSE)\n~~~\n\n[real](NOTICE)' };
    const offenders = withTree(files, root => findUnresolvedMdxLinks(root));
    expect(offenders).toEqual([{ file: 'skills/docs/a.mdx', line: 9, target: 'NOTICE' }]);
  });

  test('reports the line and file relative to the docs root, with forward slashes', () => {
    const offenders = withTree({ 'skills/docs/a.mdx': 'one\n\n[t](LICENSE)' }, root => findUnresolvedMdxLinks(root));
    expect(offenders[0].file).toBe('skills/docs/a.mdx');
    expect(offenders[0].line).toBe(3);
  });
});

// A miniature dist/ in the shape Astro writes it: directory routes as
// <route>/index.html, static files at the root, the base /ai stripped. Every
// target in it resolves; the tests below add the broken ones.
const DIST = {
  'index.html': '<a href="/ai/">home</a> <a href="/ai/skills/docs/refactor/">skill</a> <a href="/ai">base</a> <a href="">self</a>',
  'skills/docs/refactor/index.html': '<a href="../idea-to-prd/">sibling</a> <a href="../idea-to-prd/">again</a>',
  'skills/docs/idea-to-prd/index.html': '<a href="/ai/favicon.png">icon</a> <a href="/ai/sitemap-index.xml">sitemap</a> <img src="/ai/assets/pic%20a.png">',
  'favicon.png': 'png',
  'sitemap-index.xml': '<xmlindex/>',
  'assets/pic a.png': 'png',
};

describe('findUnresolvedHtmlLinks', () => {
  test('resolves directory routes, static files, the stripped base, ../ from a skill page and an empty href', () => {
    expect(withTree(DIST, root => findUnresolvedHtmlLinks(root))).toEqual([]);
  });

  test('reports each target that leads to no built file, with its page relative to dist', () => {
    const broken = {
      ...DIST,
      'index.html': `${DIST['index.html']} <a href="LICENSE">bad</a>`,
      'skills/docs/refactor/index.html': `${DIST['skills/docs/refactor/index.html']} <a href="../missing/">bad</a> <a href="/outside-base/">off-site</a>`,
    };
    expect(withTree(broken, root => findUnresolvedHtmlLinks(root))).toEqual([
      { file: 'index.html', target: 'LICENSE' },
      { file: 'skills/docs/refactor/index.html', target: '../missing/' },
      { file: 'skills/docs/refactor/index.html', target: '/outside-base/' },
    ]);
  });

  test('rejects a host-root path outside /ai/ even when a file of that name exists under dist/', () => {
    // The base forgotten: /favicon.png and /skills/docs/refactor/ both exist
    // under dist/, but live they are https://pokanop.github.io/favicon.png
    // and …/skills/docs/refactor/ — off the site, which lives under /ai/.
    const broken = { ...DIST, 'skills/index.html': '<a href="/favicon.png">icon</a> <a href="/skills/docs/refactor/">skill</a> <a href="/ai/favicon.png">ok</a>' };
    expect(withTree(broken, root => findUnresolvedHtmlLinks(root))).toEqual([
      { file: 'skills/index.html', target: '/favicon.png' },
      { file: 'skills/index.html', target: '/skills/docs/refactor/' },
    ]);
  });

  test('reports a target repeated on a page once', () => {
    const broken = { ...DIST, 'index.html': '<a href="LICENSE">one</a> <a href="LICENSE">two</a> <a href="NOTICE">x</a>' };
    expect(withTree(broken, root => findUnresolvedHtmlLinks(root))).toEqual([
      { file: 'index.html', target: 'LICENSE' },
      { file: 'index.html', target: 'NOTICE' },
    ]);
  });

  test('follows a fragment, a query, and percent-encoding to the same file', () => {
    const html = '<a href="/ai/skills/docs/refactor/#overview">a</a> <a href="/ai/skills/docs/refactor?from=nav">b</a> <a href="/ai/assets/pic%20a.png#x">c</a> <a href="skills/docs/refactor/?q#f">d</a>';
    expect(withTree({ ...DIST, 'index.html': html }, root => findUnresolvedHtmlLinks(root))).toEqual([]);
  });

  test('does not follow ../ out of dist/, even where a file of that name sits beside it', () => {
    // dist/ nested in a root that holds package.json, as the real checkout does:
    // from dist/index.html, ../package.json resolves to it, and /ai/../package.json
    // normalises to the same place. Live, both are https://pokanop.github.io/package.json.
    const under = (prefix, files) => Object.fromEntries(Object.entries(files).map(([p, c]) => [`${prefix}/${p}`, c]));
    const files = {
      ...under('dist', DIST),
      'dist/index.html': `${DIST['index.html']} <a href="../package.json">up</a> <a href="/ai/../package.json">up too</a>`,
      'package.json': '{}',
    };
    expect(withTree(files, root => findUnresolvedHtmlLinks(join(root, 'dist')))).toEqual([
      { file: 'index.html', target: '../package.json' },
      { file: 'index.html', target: '/ai/../package.json' },
    ]);
  });

  test('accepts a route with or without its trailing slash, as GitHub Pages serves both', () => {
    const html = '<a href="/ai/skills/docs/refactor">a</a> <a href="/ai/skills/docs/refactor/">b</a> <a href="/ai/favicon.png">c</a>';
    expect(withTree({ ...DIST, 'index.html': html }, root => findUnresolvedHtmlLinks(root))).toEqual([]);
  });

  test('leaves absolute, anchor and mailto: targets alone', () => {
    const html = '<a href="https://pokanop.github.io/ai/skills/docs/refactor/">canonical</a> <a href="https://example.org/x">ext</a> <a href="#top">top</a> <a href="mailto:hi@pokanop.com">mail</a>';
    expect(withTree({ ...DIST, 'index.html': html }, root => findUnresolvedHtmlLinks(root))).toEqual([]);
  });

  test('throws on a dist/ with no HTML instead of passing vacuously', () => {
    expect(() => withTree({ 'robots.txt': '' }, root => findUnresolvedHtmlLinks(root))).toThrow('no .html files');
  });
});
