/**
 * blogGradients.ts
 *
 * Deterministic per-post thumbnail colours and icons.
 */

export interface BlogTheme {
    color: string;
    accent: string;
    icon: string;
}

export function getBlogTheme(slug: string, tags: string[] = []): BlogTheme {
    let hash = 0;
    for (let i = 0; i < slug.length; i++) {
        hash = (hash << 5) - hash + slug.charCodeAt(i);
        hash |= 0;
    }
    const h = Math.abs(hash);

    const themes: BlogTheme[] = [
        {
            color: '#040810',
            accent: '#00ff88',
            icon: '⚡',
        },
        {
            color: '#070512',
            accent: '#a78bfa',
            icon: '🔮',
        },
        {
            color: '#030811',
            accent: '#22d3ee',
            icon: '💎',
        },
        {
            color: '#03090b',
            accent: '#22c55e',
            icon: '🚀',
        },
        {
            color: '#050611',
            accent: '#00ff88',
            icon: '✨',
        },
    ];

    return themes[h % themes.length]!;
}
