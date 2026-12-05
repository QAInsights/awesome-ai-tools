import server from '@astrojs/cloudflare/entrypoints/server';
import { handleAgenticFetch } from './lib/server/agent-negotiation';
import { runScheduledDigest, runScheduledNews } from './lib/server/digest-runner';

export default {
    fetch(request, env, ctx) {
        return handleAgenticFetch(request, env, ctx, server.fetch);
    },
    async scheduled(controller, env, ctx) {
        ctx.waitUntil(Promise.all([
            runScheduledDigest(controller.cron),
            runScheduledNews(controller.cron),
        ]));
    },
} satisfies ExportedHandler<Env>;
