import { renderLayout } from './layout';

export interface WeeklyDigestTool {
    slug: string;
    name: string;
    alternatives: ReadonlyArray<{ slug: string; name: string }>;
    votes: Array<{ name: string; count: number }>;
}

interface WeeklyDigestInput {
    userName: string;
    tools: WeeklyDigestTool[];
    unsubscribeUrl: string;
    siteOrigin: string;
}

function escapeHtml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function renderWeeklyDigest({ userName, tools, unsubscribeUrl, siteOrigin }: WeeklyDigestInput) {
    const subject = 'Your weekly tool digest on ai.dosa.dev';
    const linkTo = (path: string) => `${siteOrigin}${path}?ref=newsletter&utm_source=email&utm_medium=email&utm_campaign=weekly_digest`;
    const alternativesPath = (tool: WeeklyDigestTool) => `/tools/${encodeURIComponent(tool.slug)}/alternatives`;
    const intro = `Hi ${userName}, here’s what’s new for the tools you follow or saved.`;
    const content = tools.map(tool => `
        <article style="padding:20px 0;border-top:1px solid #333">
            <h2 style="margin:0 0 6px;font-size:20px"><a href="${escapeHtml(linkTo(alternativesPath(tool)))}" style="color:#e2c48a">${escapeHtml(tool.name)}</a></h2>
            ${tool.alternatives.length ? `<h3 style="margin:8px 0 4px;font-size:15px">New alternatives</h3><ul>${tool.alternatives.map(alternative => `<li><a style="color:#e2c48a" href="${escapeHtml(linkTo(`/tools/${encodeURIComponent(alternative.slug)}`))}">${escapeHtml(alternative.name)}</a></li>`).join('')}</ul>` : ''}
            ${tool.votes.length ? `<h3 style="margin:8px 0 4px;font-size:15px">Switch votes this week</h3><ul>${tool.votes.map(vote => `<li>${escapeHtml(vote.name)}: ${vote.count} ${vote.count === 1 ? 'vote' : 'votes'}</li>`).join('')}</ul>` : ''}
        </article>`).join('');
    const html = renderLayout({
        title: subject,
        content: `<h1 style="margin:0 0 8px;font-size:26px">Your weekly tool digest</h1><p style="margin:0 0 16px;color:#bbb">${escapeHtml(intro)}</p>${content}`,
        unsubscribeUrl,
        siteOrigin,
        linkTo,
    });
    const text = [
        subject, '', intro,
        ...tools.flatMap(tool => [
            '', `${tool.name}: ${linkTo(alternativesPath(tool))}`,
            ...(tool.alternatives.length ? ['New alternatives:', ...tool.alternatives.map(alternative =>
                `- ${alternative.name}: ${linkTo(`/tools/${encodeURIComponent(alternative.slug)}`)}`)] : []),
            ...(tool.votes.length ? ['Switch votes this week:', ...tool.votes.map(vote =>
                `- ${vote.name}: ${vote.count} ${vote.count === 1 ? 'vote' : 'votes'}`)] : []),
        ]),
        '',
        `Trending this week: ${linkTo('/trending')}`,
        `Manage notifications: ${linkTo('/settings')}`,
        `Unsubscribe: ${unsubscribeUrl}`,
    ].join('\n');
    return { subject, html, text };
}
