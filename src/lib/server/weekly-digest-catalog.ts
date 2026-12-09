import slugs from '../../../data/slugs.json';
import { getRankedAlternativesFor } from '../compare';
import { getToolBySlug } from '../tools';
import type { WeeklyDigestCatalog } from './weekly-digest';

export const weeklyDigestCatalog: WeeklyDigestCatalog = {
    addedAt: new Map(slugs.map(tool => [tool.slug, tool.addedAt])),
    toolName: slug => getToolBySlug(slug)?.name,
    alternatives(slug) {
        const tool = getToolBySlug(slug);
        return tool ? getRankedAlternativesFor(tool) : [];
    },
};
