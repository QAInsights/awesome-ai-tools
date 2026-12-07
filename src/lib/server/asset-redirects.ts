export function createAssetRedirectHandler(source: string) {
    const redirects = new Map<string, { to: string; status: number }>();
    for (const line of source.split('\n')) {
        const [from, to, statusText = '302'] = line.trim().split(/\s+/);
        const status = Number(statusText);
        if (!from || !to || !/^\/(?!\/)[^*:?#]*$/.test(from) || !/^\/(?!\/)[^*]*$/.test(to)) continue;
        if (!redirects.has(from) && [301, 302, 303, 307, 308].includes(status)) {
            redirects.set(from, { to, status });
        }
    }

    return (url: string): Response | undefined => {
        const request = new URL(url);
        const rule = redirects.get(request.pathname);
        if (!rule) return;
        const target = new URL(rule.to, request);
        return new Response(null, {
            status: rule.status,
            headers: { Location: target.pathname + (target.search || request.search) + target.hash },
        });
    };
}
