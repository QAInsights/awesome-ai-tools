import { describe, expect, test } from 'bun:test';
import {
    calendarBetsOg, categoryPageOg, landingOgCards, newsPageOg, pageOgUrl, publicStackOg,
    shipPageOg, stackExploreOg, toolPageOg, workflowGuideOg,
} from './page-og';
import { buildStackEmbedSnippets } from './stack-svg';

describe('page share cards', () => {
    test('gives pricing and alternatives distinct images for the same tool', () => {
        const alternatives = toolPageOg('cursor', 'Cursor', 'alternatives');
        const pricing = toolPageOg('cursor', 'Cursor', 'pricing');
        expect(alternatives.title).toBe('Cursor alternatives');
        expect(pricing.title).toBe('Cursor pricing');
        expect(pageOgUrl(alternatives.key)).toBe('https://ai.dosa.dev/images/og/pages/tools/cursor/alternatives.png');
        expect(pageOgUrl(pricing.key)).toBe('https://ai.dosa.dev/images/og/pages/tools/cursor/pricing.png');
    });

    test('gives the calendar bets page its own OG card', () => {
        const bets = calendarBetsOg(2027);
        expect(bets).toEqual({
            key: 'calendar/2027/bets',
            label: 'Agentic Calendar 2027',
            title: 'What are your 2027 AI bets?',
            subtitle: 'Nine forecasts. Your yes or no.',
        });
        expect(pageOgUrl(bets.key)).toBe('https://ai.dosa.dev/images/og/pages/calendar/2027/bets.png');
    });

    test('labels directory cards with their real content and keeps pagination separate', () => {
        expect(categoryPageOg('ai-ides', 'AI IDEs', 70)).toEqual({
            key: 'category/ai-ides', label: 'Tool Directory', title: 'AI IDEs', subtitle: '70 AI tools',
        });
        expect(categoryPageOg('ai-ides', 'AI IDEs', 1).subtitle).toBe('1 AI tool');
        expect(stackExploreOg('daily-driver', 'Daily Drivers')).toMatchObject({
            key: 'stacks/explore/daily-driver', title: 'Daily Drivers',
        });
        expect(workflowGuideOg('ci', 'Set up CI')).toMatchObject({ key: 'guides/ci', title: 'Set up CI' });
        expect(newsPageOg(1)).toMatchObject({ key: 'news', title: 'Today in AI' });
        expect(newsPageOg(2)).toMatchObject({ key: 'news/2', title: 'Today in AI: Page 2' });
        expect(shipPageOg(50)).toMatchObject({ key: 'ship-100/50', title: 'Ship 50: the top 50 AI coding tools' });
        expect(Object.values(landingOgCards).map(card => card.key)).toEqual([
            'advertise', 'badge', 'developers', 'guides', 'stacks/explore', 'switch', 'profile',
        ]);
    });

    test('uses the existing public stack card or a profile-specific fallback', () => {
        const snippets = buildStackEmbedSnippets('dev+name', 'daily drivers', 'Daily Drivers');
        expect(publicStackOg('dev+name', { slug: 'daily drivers', title: 'Daily Drivers' })).toEqual({
            ogImage: snippets.svgUrl,
            ogImageAlt: 'Daily Drivers',
        });
        expect(publicStackOg('dev+name', undefined)).toEqual({
            ogImage: 'https://ai.dosa.dev/images/og/pages/profile.png',
            ogImageAlt: 'Developer tool stacks',
        });
    });
});
