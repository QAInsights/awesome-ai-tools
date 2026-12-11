import { stackSvgUrl } from './stack-svg';
import type { MonthTheme } from './calendar/tokens';
import { calendarCopy } from './calendar/seo';

export interface PageOgCard {
    key: string;
    label: string;
    title: string;
    subtitle: string;
}

export const NEWS_PAGE_SIZE = 6;

export const landingOgCards = {
    advertise: { key: 'advertise', label: 'Advertising', title: 'Advertise on ai.dosa.dev', subtitle: 'Reach AI developers' },
    badge: { key: 'badge', label: 'Maker Kit', title: 'Featured on ai.dosa.dev', subtitle: 'Badges for tool makers' },
    developers: { key: 'developers', label: 'Developer Portal', title: 'AI Dosa API', subtitle: 'REST API · OpenAPI · Quickstart' },
    guides: { key: 'guides', label: 'Guides', title: 'AI workflow guides for developers', subtitle: 'Practical AI workflows' },
    explore: { key: 'stacks/explore', label: 'Stacks', title: 'Explore Developer AI Stacks', subtitle: 'Curated toolkits & bootstrap CLI' },
    switch: { key: 'switch', label: 'Switch Guides', title: 'AI coding tool migration guides', subtitle: 'Practical playbooks for switching' },
    profile: { key: 'profile', label: 'Profiles', title: 'Developer tool stacks', subtitle: 'Public stacks on ai.dosa.dev' },
} satisfies Record<string, PageOgCard>;

export function pageOgUrl(key: string): string {
    return `https://ai.dosa.dev/images/og/pages/${key}.png`;
}

export function publicStackOg(username: string, stack: { slug: string; title: string } | undefined) {
    return stack
        ? { ogImage: stackSvgUrl(username, stack.slug), ogImageAlt: stack.title }
        : { ogImage: pageOgUrl(landingOgCards.profile.key), ogImageAlt: landingOgCards.profile.title };
}

export function toolPageOg(slug: string, name: string, kind: 'alternatives' | 'pricing'): PageOgCard {
    return {
        key: `tools/${slug}/${kind}`,
        label: kind === 'pricing' ? 'Pricing' : 'Alternatives',
        title: `${name} ${kind}`,
        subtitle: kind === 'pricing' ? 'Plans, prices & free tiers' : 'Compare AI coding tools',
    };
}

export function categoryPageOg(slug: string, name: string, count: number): PageOgCard {
    return {
        key: `category/${slug}`,
        label: 'Tool Directory',
        title: name,
        subtitle: `${count} AI ${count === 1 ? 'tool' : 'tools'}`,
    };
}

export function stackExploreOg(slug: string, title: string): PageOgCard {
    return { key: `stacks/explore/${slug}`, label: 'Curated Stack', title, subtitle: 'Developer tool stack' };
}

export function workflowGuideOg(slug: string, title: string): PageOgCard {
    return { key: `guides/${slug}`, label: 'Workflow Guide', title, subtitle: 'Practical AI workflows' };
}

export function newsPageOg(page: number): PageOgCard {
    return {
        key: page === 1 ? 'news' : `news/${page}`,
        label: 'AI News',
        title: page === 1 ? 'Today in AI' : `Today in AI: Page ${page}`,
        subtitle: page === 1 ? 'Daily AI news for developers' : 'Daily brief archive',
    };
}

export function shipPageOg(size: 10 | 50): PageOgCard {
    return {
        key: `ship-100/${size}`,
        label: 'Rankings',
        title: `Ship ${size}: the top ${size} AI coding tools`,
        subtitle: 'Reach, commitment and momentum',
    };
}

export function calendarMonthOg(theme: MonthTheme, year: number): PageOgCard {
    return {
        key: `calendar/${year}/${theme.slug}`,
        label: `Agentic Calendar ${year}`,
        title: `${theme.name} ${year}`,
        subtitle: calendarCopy(theme.theme),
    };
}

export function calendarBetsOg(year: number): PageOgCard {
    return {
        key: `calendar/${year}/bets`,
        label: `Agentic Calendar ${year}`,
        title: `What are your ${year} AI bets?`,
        subtitle: 'Nine forecasts. Your yes or no.',
    };
}
