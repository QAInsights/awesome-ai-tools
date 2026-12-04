export function createCatalogLoader(fetchCatalog = () => fetch('/data/home-catalog.json')) {
    let pending;
    return () => {
        pending ??= Promise.resolve().then(fetchCatalog).then(async response => {
            if (!response.ok) throw new Error('Unable to load the tool catalog');
            const tools = await response.json();
            if (!Array.isArray(tools)) throw new Error('Invalid tool catalog');
            return tools;
        }).catch(error => {
            pending = undefined;
            throw error;
        });
        return pending;
    };
}
