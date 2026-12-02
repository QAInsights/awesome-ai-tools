import curatedStacksJson from '../../data/curated-stacks.json';
import { getToolBySlug, type Tool } from './tools';
import { buildStackBootstrapScript, buildStackShareLinks, countBootstrapCliTools } from './stack-bootstrap';

export interface CuratedStackItemSeed {
    slug: string;
    purpose: string;
    notes: string;
}

export interface CuratedStackSeed {
    slug: string;
    title: string;
    persona: string;
    tagline: string;
    description: string;
    tags: string[];
    items: CuratedStackItemSeed[];
}

export interface ResolvedCuratedStackItem extends CuratedStackItemSeed {
    tool: Tool;
}

export interface ResolvedCuratedStack extends Omit<CuratedStackSeed, 'items'> {
    url: string;
    items: ResolvedCuratedStackItem[];
    freeCount: number;
    categoryCount: number;
    cliCount: number;
    bootstrapBash: string;
    bootstrapPwsh: string;
    share: { x: string; linkedin: string; markdown: string };
}

const FREE_PATTERN = /free|freemium|open[-_ ]?source|^oss$/i;

export function getCuratedStackSeeds(): CuratedStackSeed[] {
    return curatedStacksJson as CuratedStackSeed[];
}

export function getCuratedStacks(): ResolvedCuratedStack[] {
    return getCuratedStackSeeds().map(seed => {
        const items: ResolvedCuratedStackItem[] = seed.items.flatMap(item => {
            const tool = getToolBySlug(item.slug);
            return tool ? [{ ...item, tool }] : [];
        });
        const url = `https://ai.dosa.dev/stacks/explore/${seed.slug}`;
        const bootstrapTools = items.map(({ tool }) => ({
            slug: tool.slug,
            name: tool.enriched?.name ?? tool.name,
            url: tool.url,
        }));
        const freeCount = items.filter(({ tool }) => FREE_PATTERN.test(tool.enriched?.pricing ?? '')).length;
        const categoryCount = new Set(items.map(({ tool }) => tool.categoryShort)).size;
        const cliCount = countBootstrapCliTools(bootstrapTools);

        return {
            slug: seed.slug,
            title: seed.title,
            persona: seed.persona,
            tagline: seed.tagline,
            description: seed.description,
            tags: seed.tags,
            url,
            items,
            freeCount,
            categoryCount,
            cliCount,
            bootstrapBash: buildStackBootstrapScript({ title: seed.title, url, tools: bootstrapTools, shell: 'bash' }),
            bootstrapPwsh: buildStackBootstrapScript({ title: seed.title, url, tools: bootstrapTools, shell: 'pwsh' }),
            share: buildStackShareLinks({ title: seed.title, url }),
        };
    });
}

export function getCuratedStackBySlug(slug: string): ResolvedCuratedStack | undefined {
    return getCuratedStacks().find(stack => stack.slug === slug);
}
