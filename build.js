import { build } from "bun";
import { readFileSync, existsSync, readdirSync, unlinkSync } from "fs";
import { generateToolPages } from "./scripts/generate-tool-pages.js";

// Load .env.local for local development (Bun only auto-loads .env by default)
// Parse and set env vars so they override system env vars for local dev
function loadEnvLocal() {
    try {
        const content = readFileSync(".env.local", "utf-8");
        for (const line of content.split("\n")) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith("#")) continue;
            const eqIdx = trimmed.indexOf("=");
            if (eqIdx === -1) continue;
            const key = trimmed.slice(0, eqIdx).trim();
            const val = trimmed.slice(eqIdx + 1).trim().replace(/^"|"$/g, "");
            // .env.local overrides system env — that's the point of local dev overrides
            process.env[key] = val;
        }
    } catch {}
}
loadEnvLocal();

// Read from the active environment or fallback for local
const enableVoting = process.env.ENABLE_VOTING || 'true';
const cfSiteKey = process.env.CF_SITEKEY || '1x00000000000000000000AA';
const posthogKey = process.env.POSTHOG_KEY || 'phc_xMqkgkigZL6vzxSdDm9wwDPmZKniHvUNTqyaGYkK2x2F';
// NOTE: Only the client_id is injected — client_secret stays in Worker secrets
const githubClientId = process.env.GITHUB_CLIENT_ID || '';

function cleanDistJs() {
    const outdir = './public/dist';
    if (!existsSync(outdir)) return;

    for (const file of readdirSync(outdir)) {
        if (!file.endsWith('.js')) continue;
        unlinkSync(`${outdir}/${file}`);
    }
}

cleanDistJs();

const result = await build({
    entrypoints: [
        './js/app.js',
        './js/dashboard.js',
        './js/favorites-page.js',
        './js/stacks-page.js',
        './js/stack-editor.js',
        './js/stack-duo.js',
        './js/zap-page.js',
        './js/badge-page.js',
        './js/settings-page.js',
        './js/compare.js',
        './js/blog.js',
        './js/site-analytics.js',
        './js/switch-votes.js',
        './js/prediction-votes.js',
        './js/calendar-rsvp.js',
        './js/onboarding.js',
        './js/one-tap.js',
        './js/ad-gate.js',
        './js/browse-gate.js',
        './js/home-page.js',
        './js/advertise-dashboard.js',
        // Utility pages — bundled as separate ES modules served at /dist/
        './js/token-counter.js',
        './js/hallucination-scorer.js',
        './js/cost-calculator.js',
        './js/efficiency-calculator.js',
        './js/rules-converter.js',
        './js/stack-matcher.js',
        './js/pii-scanner.js',
        './js/model-comparator.js',
        './js/context-visualizer.js',
    ],
    outdir: './public/dist',
    root: './js',
    splitting: true,
    minify: true,
    define: {
        'process.env.ENABLE_VOTING': JSON.stringify(enableVoting),
        'process.env.CF_SITEKEY': JSON.stringify(cfSiteKey),
        'process.env.POSTHOG_KEY': JSON.stringify(posthogKey),
        'process.env.GITHUB_CLIENT_ID': JSON.stringify(githubClientId),
    }
});

if (!result.success) {
    console.error("Build failed");
    for (const message of result.logs) {
        console.error(message);
    }
    process.exit(1);
} else {
    console.log("Build successful - public/dist/app.js updated!");
}


// Regenerate per-tool detail pages from README.md
try {
    const { count } = await generateToolPages();
    console.log(`Generated ${count} tool detail pages`);
} catch (err) {
    console.error("Tool page generation failed:", err);
    process.exit(1);
}
