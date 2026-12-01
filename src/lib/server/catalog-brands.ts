import { getAllTools } from '../tools';
import { brandTokens } from '../content-policy';

const FORMER_BRANDS = ['Cursor', 'Anysphere'];

let catalogBrandTokens: Set<string> | undefined;

export function getCatalogBrandTokens(): Set<string> {
    if (!catalogBrandTokens) {
        catalogBrandTokens = brandTokens([
            ...getAllTools(),
            ...FORMER_BRANDS.map(name => ({ slug: '', name, company: '' })),
        ]);
    }
    return catalogBrandTokens;
}
