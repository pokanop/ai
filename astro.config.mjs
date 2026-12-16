import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import react from '@astrojs/react';
import { unified } from '@astrojs/markdown-remark';

export default defineConfig({
  site: 'https://pokanop.github.io',
  base: '/ai',
  // Astro 7 and Starlight 0.43 changed three defaults that alter the rendered
  // pages. All three are pinned to the previous behaviour so the security
  // upgrade ships no visual or content diff:
  //
  // - compressHTML defaults to 'jsx', which strips the whitespace between inline
  //   elements in our .astro components.
  // - scopedStyleStrategy: Starlight used to force 'where' and now follows
  //   Astro's default, 'attribute'. Attribute selectors are more specific, so a
  //   component's scoped rule starts beating the theme rules in custom.css that
  //   currently win (the homepage library list would grow from the text measure
  //   to full width). 'where' keeps scoped styles at their old specificity.
  // - Sätteri replaced remark/rehype as the Markdown processor. Its smart
  //   punctuation renders the " -- " used throughout the skill docs as an en dash
  //   instead of the em dash remark-smartypants produces. unified() keeps the
  //   remark pipeline (GFM tables/task lists and SmartyPants on by default) for
  //   both .md and the generated .mdx pages.
  //
  // Moving to Sätteri is a deliberate follow-up: it needs the source docs' " -- "
  // normalised to real em dashes first.
  compressHTML: true,
  scopedStyleStrategy: 'where',
  markdown: {
    processor: unified(),
  },
  integrations: [
    starlight({
      title: 'AI Prompts & Skills',
      favicon: '/favicon.svg',
      head: [
        { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/ai/favicon.png' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', sizes: '180x180', href: '/ai/apple-touch-icon.png' } },
        { tag: 'meta', attrs: { property: 'og:image', content: 'https://pokanop.github.io/ai/assets/og-image.png' } },
        { tag: 'meta', attrs: { property: 'twitter:image', content: 'https://pokanop.github.io/ai/assets/og-image.png' } },
        { tag: 'meta', attrs: { property: 'twitter:card', content: 'summary_large_image' } },
        { tag: 'meta', attrs: { name: 'twitter:title', content: 'AI Prompts & Skills' } },
      ],
      logo: {
        dark: './src/assets/logo-dark.svg',
        light: './src/assets/logo-light.svg',
        alt: '',
      },
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/pokanop/ai' },
      ],
      // Self-hosted variable fonts (no third-party font requests): Besley for
      // headings, Atkinson Hyperlegible Next for text, its Mono for prompts/code.
      customCss: [
        '@fontsource-variable/besley/wght.css',
        '@fontsource-variable/atkinson-hyperlegible-next/wght.css',
        '@fontsource-variable/atkinson-hyperlegible-next/wght-italic.css',
        '@fontsource-variable/atkinson-hyperlegible-mono/wght.css',
        './src/styles/custom.css',
      ],
      components: {
        Hero: './src/components/Hero.astro',
      },
      expressiveCode: {
        themes: ['github-dark-default', 'github-light-default'],
        // Plain frames: no faux window chrome around shell snippets.
        defaultProps: { frame: 'none' },
        styleOverrides: {
          borderRadius: 'var(--radius)',
          borderColor: 'var(--line)',
          codeBackground: 'var(--surface)',
          codeFontSize: '0.875rem',
          codeLineHeight: '1.7',
          codePaddingBlock: '0.875rem',
          codePaddingInline: '1.125rem',
          frames: { frameBoxShadowCssValue: 'none' },
        },
      },
      defaultLocale: 'root',
      sidebar: [
        {
          label: 'Getting Started',
          items: [
            { label: 'Introduction', slug: 'index' },
            { label: 'Platform Guide', slug: 'guides/platform-guide' },
            { label: 'Contributing', slug: 'contributing' },
          ],
        },
        {
          label: 'Image Prompts',
          items: [
            { label: 'Overview & Quick Start', slug: 'prompts/images' },
            {
              label: 'Professional & Persona',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/professional', collapsed: true } }],
            },
            {
              label: 'Toy & Miniature Worlds',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/toy-miniature', collapsed: true } }],
            },
            {
              label: 'Animation & Comics',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/animation-comics', collapsed: true } }],
            },
            {
              label: 'Craft & Materials',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/craft-materials', collapsed: true } }],
            },
            {
              label: 'Design & Graphic',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/design-graphic', collapsed: true } }],
            },
            {
              label: 'Retro & Digital',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/retro-digital', collapsed: true } }],
            },
            {
              label: 'Historical & Cultural Art',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/historical-cultural', collapsed: true } }],
            },
            {
              label: 'Fine Art & Surreal',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/fine-art-surreal', collapsed: true } }],
            },
            {
              label: 'Traditional Art & Sketch',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/traditional-art', collapsed: true } }],
            },
            {
              label: 'Photography & Imaging',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/photography', collapsed: true } }],
            },
            {
              label: 'Scientific & Technical',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/scientific-technical', collapsed: true } }],
            },
            {
              label: 'Speculative & Futurism',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/images/styles/speculative-futurism', collapsed: true } }],
            },
          ],
        },
        {
          label: 'Video Prompts',
          collapsed: true,
          items: [
            { label: 'Overview & Quick Start', slug: 'prompts/videos' },
            {
              label: 'Styles',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/videos/styles', collapsed: true } }],
            },
          ],
        },
        {
          label: 'Audio Prompts',
          collapsed: true,
          items: [
            { label: 'Overview & Quick Start', slug: 'prompts/audio' },
            {
              label: 'Styles',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/audio/styles', collapsed: true } }],
            },
          ],
        },
        {
          label: 'Text Prompts',
          collapsed: true,
          items: [
            { label: 'Overview & Quick Start', slug: 'prompts/text' },
            {
              label: 'Templates',
              collapsed: true,
              items: [{ autogenerate: { directory: 'prompts/text/styles', collapsed: true } }],
            },
          ],
        },
        {
          label: 'Agent Skills',
          items: [
            { label: 'Overview & Workflow', slug: 'skills' },
            { label: 'Changelog', slug: 'skills/changelog' },
            {
              label: 'Skills',
              collapsed: true,
              items: [{ autogenerate: { directory: 'skills/docs', collapsed: true } }],
            },
          ],
        },
        {
          label: 'Worked Examples',
          collapsed: true,
          items: [
            { label: 'Overview', slug: 'examples' },
            {
              label: 'Dark Mode Toggle',
              collapsed: true,
              items: [{ autogenerate: { directory: 'examples/dark-mode-toggle', collapsed: true } }],
            },
            {
              label: 'Security Review Remediation',
              collapsed: true,
              items: [{ autogenerate: { directory: 'examples/security-review-remediation', collapsed: true } }],
            },
          ],
        },
      ],
    }),
    react(),
  ],
  vite: {
    resolve: {
      preserveSymlinks: true,
    },
  },
});
