import { describe, expect, test } from 'bun:test';
import { escapeForMdx, stripHtmlComments, yamlString } from './sanitize.mjs';

// Parse the scalar the way Astro reads the generated frontmatter.
const roundTrip = value => Bun.YAML.parse(`description: ${yamlString(value)}\ntitle: "kept"`);

describe('yamlString', () => {
  test.each([
    ['plain text', 'Film-grade narrative shots'],
    ['double quotes', 'the "golden hour" look'],
    ['backslash before a letter', 'C:\\new\\table'],
    ['trailing backslash', 'ends with a backslash \\'],
    ['backslash then quote', 'a \\" b'],
    ['colon and hash', 'key: value # not a comment'],
    ['newline', 'line one\nline two'],
    ['non-ASCII', 'Día de los Muertos — ✨'],
  ])('round-trips %s', (_name, value) => {
    expect(roundTrip(value)).toEqual({ description: value, title: 'kept' });
  });

  test('a trailing backslash cannot swallow the closing quote', () => {
    // The old `.replace(/"/g, '\\"')` emitted `"...\"`, leaving the scalar
    // unterminated so it ran on into the following frontmatter keys.
    expect(yamlString('x\\')).toBe('"x\\\\"');
  });
});

describe('stripHtmlComments', () => {
  test('removes comments and the newline that follows them', () => {
    expect(stripHtmlComments('<!-- a -->\n<!-- b -->\n# Title\n')).toBe('# Title\n');
  });

  test('removes multi-line comments', () => {
    expect(stripHtmlComments('before <!-- one\ntwo --> after')).toBe('before  after');
  });

  test('removes an opener reassembled by an earlier removal', () => {
    const out = stripHtmlComments('<!<!-- x -->-- y -->text');
    expect(out).toBe('text');
    expect(out).not.toContain('<!--');
  });

  test('leaves text without comments untouched', () => {
    const text = 'a < b and `<!` is not a comment -->';
    expect(stripHtmlComments(text)).toBe(text);
  });
});

describe('escapeForMdx', () => {
  test.each([
    ['skills/<name>/', '[x](skills/idea-to-prd/)', '[x](/ai/skills/docs/idea-to-prd/)'],
    ['prompts/images/README.md', '[x](prompts/images/README.md)', '[x](/ai/prompts/images/)'],
    ['prompts/<type>/', '[x](prompts/videos/)', '[x](/ai/prompts/videos/)'],
    ['CONTRIBUTING.md', '[x](CONTRIBUTING.md)', '[x](/ai/contributing/)'],
    ['skills/README.md', '[x](skills/README.md)', '[x](/ai/skills/)'],
    ['assets/ image', '![a](assets/foo.png)', '![a](/ai/assets/foo.png)'],
    ['../../../assets/ image', '![a](../../../assets/foo.png)', '![a](/ai/assets/foo.png)'],
    ['assets/ src attribute', '<img src="assets/foo.svg">', '<img src="/ai/assets/foo.svg" />'],
  ])('rewrites %s', (_name, src, expected) => {
    expect(escapeForMdx(src)).toBe(expected);
  });

  test('self-closes <br> and <img> case-insensitively, leaving closed ones alone', () => {
    expect(escapeForMdx('a<BR>b<br>c<br />d<img src="/x.png">e<img src="/y.png" />f')).toBe(
      'a<br />b<br />c<br />d<img src="/x.png" />e<img src="/y.png" />f',
    );
  });

  test('is idempotent and leaves absolute, anchor and external links alone', () => {
    const alreadyFixed = '[a](/ai/skills/) [b](#anchor) [c](https://example.com/LICENSE) [d](LICENSE.md)';
    expect(escapeForMdx(alreadyFixed)).toBe(alreadyFixed);
    const src = 'see [LICENSE](LICENSE) and [CONTRIBUTING.md](CONTRIBUTING.md)';
    const once = escapeForMdx(src);
    expect(escapeForMdx(once)).toBe(once);
  });
});
