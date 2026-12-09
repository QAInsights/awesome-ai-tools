import server from '@astrojs/cloudflare/entrypoints/server';
import redirects from '../public/_redirects?raw';
import { handleAgenticFetch } from './lib/server/agent-negotiation';
import { runScheduledDigest, runScheduledNews, runScheduledWeeklyDigest } from './lib/server/digest-runner';
import { createAssetRedirectHandler } from './lib/server/asset-redirects';

const redirectAssetRequest = createAssetRedirectHandler(redirects);

export default {
    fetch(request, env, ctx) {
        return redirectAssetRequest(request.url) ?? handleAgenticFetch(request, env, ctx, server.fetch);
    },
    async scheduled(controller, env, ctx) {
        ctx.waitUntil(Promise.all([
            runScheduledDigest(controller.cron),
            runScheduledNews(controller.cron),
        ]).finally(() => runScheduledWeeklyDigest(controller.cron)));
    },
} satisfies ExportedHandler<Env>;
