import { describe, expect, test } from 'bun:test';
import { isKnownDeadExternalLink } from './check-links.mjs';

// pokanop/ai does not enable Discussions, so every link to /discussions 404s
// for every visitor (POK-921). README templates ship that link in a
// "Join Discussion" footer, so the denylist must catch each form a template
// might use while leaving neighbouring repository URLs alone.

describe('isKnownDeadExternalLink', () => {
  test.each([
    ['bare URL', 'https://github.com/pokanop/ai/discussions'],
    ['trailing slash', 'https://github.com/pokanop/ai/discussions/'],
    ['thread number', 'https://github.com/pokanop/ai/discussions/123'],
    ['category path', 'https://github.com/pokanop/ai/discussions/categories/announcements'],
    ['anchor', 'https://github.com/pokanop/ai/discussions#announcements'],
    ['query string', 'https://github.com/pokanop/ai/discussions?sort=new'],
    ['http scheme', 'http://github.com/pokanop/ai/discussions'],
    ['mixed case', 'HTTPS://GitHub.com/Pokanop/AI/Discussions'],
  ])('flags the discussions URL with %s', (_name, url) => {
    expect(isKnownDeadExternalLink(url)).toBe(true);
  });

  test.each([
    ['the issue tracker', 'https://github.com/pokanop/ai/issues'],
    ['a path that merely starts with the word', 'https://github.com/pokanop/ai/discussions-new'],
    ['a blob whose filename contains the word', 'https://github.com/pokanop/ai/blob/main/discussions.md'],
    ['another repository', 'https://github.com/vercel/next.js/discussions'],
    ['the repository root', 'https://github.com/pokanop/ai'],
    ['a mailto link', 'mailto:hi@pokanop.com'],
    ['a bare anchor', '#discussions'],
    ['an absolute site path', '/ai/discussions/'],
  ])('leaves %s alone', (_name, url) => {
    expect(isKnownDeadExternalLink(url)).toBe(false);
  });

  // Known-uncovered forms, pinned on purpose so a future tightening of the
  // pattern is a deliberate change rather than an accident. Both reach the
  // predicate unchanged if ever extracted; the pattern simply does not match
  // them today, and neither is a realistic README-template footer form.
  test('does not currently match the www. prefix or a protocol-relative URL', () => {
    expect(isKnownDeadExternalLink('https://www.github.com/pokanop/ai/discussions')).toBe(false);
    expect(isKnownDeadExternalLink('//github.com/pokanop/ai/discussions')).toBe(false);
  });
});
