export interface BreadcrumbItem {
    name: string;
    item: string;
}

/** Build a schema.org BreadcrumbList node with 1-based positions. */
export function buildBreadcrumbList(items: BreadcrumbItem[]) {
    return {
        '@type': 'BreadcrumbList',
        itemListElement: items.map((crumb, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: crumb.name,
            item: crumb.item,
        })),
    };
}
