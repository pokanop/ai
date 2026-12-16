import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

export const collections = {
  docs: defineCollection({
    loader: docsLoader(),
    schema: docsSchema({
      extend: z.object({
        /** Sample images shown across the homepage hero (see src/components/Hero.astro). */
        plates: z
          .array(z.object({ title: z.string(), href: z.string(), image: z.string() }))
          .optional(),
      }),
    }),
  }),
};
