export const RENAMED_SLUGS = Object.freeze({
    cursor: 'grok-build',
});

export function resolveRenamedSlug(slug) {
    return RENAMED_SLUGS[slug] ?? slug;
}
