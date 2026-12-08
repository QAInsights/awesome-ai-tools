import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const keyFact = z.object({
    date: z.iso.date(),
    text: z.string().min(1),
    source: z.url({ protocol: /^https$/ }),
});

const blogCollection = defineCollection({
    loader: glob({ pattern: "**/*.mdx", base: "./src/content/blog" }),
    schema: z.object({
        title: z.string(),
        description: z.string(),
        pubDate: z.date(),
        author: z.string().default('Dosa AI Tools'),
        tags: z.array(z.string()).optional(),
        draft: z.boolean().default(false),
        featured: z.boolean().default(false),
        tools: z.array(z.string()).optional(),
        keyFacts: z.object({
            changed: keyFact,
            unchanged: keyFact,
            switch: keyFact,
        }).optional(),
    }),
});

export const collections = {
    'blog': blogCollection,
};
