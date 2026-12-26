import { describe, expect, test } from 'bun:test';
import { toolIconUpstreamUrl } from './tool-icon';

describe('toolIconUpstreamUrl', () => {
    test('uses the hostname for HTTPS URLs', () => {
        expect(toolIconUpstreamUrl('https://www.example.com/path')).toBe(
            'https://www.google.com/s2/favicons?domain=www.example.com&sz=128',
        );
    });

    test('uses the hostname for HTTP URLs', () => {
        expect(toolIconUpstreamUrl('http://example.com/path')).toBe(
            'https://www.google.com/s2/favicons?domain=example.com&sz=128',
        );
    });

    test('uses the owner avatar for GitHub repositories', () => {
        expect(toolIconUpstreamUrl('https://github.com/obra/superpowers')).toBe('https://github.com/obra.png?size=160');
    });

    test('uses the GitHub avatar for GitHub product pages', () => {
        expect(toolIconUpstreamUrl('https://github.com/features/copilot')).toBe('https://github.com/github.png?size=160');
    });

    test('uses an owner override when the site favicon is poor', () => {
        expect(toolIconUpstreamUrl('https://zed.dev', 'zed')).toBe('https://github.com/zed-industries.png?size=160');
    });

    test.each(['#', 'mailto:hello@example.com', 'garbage', ''])('rejects invalid URL %j', (url) => {
        expect(toolIconUpstreamUrl(url)).toBeNull();
    });

    test('rejects an undefined URL', () => {
        expect(toolIconUpstreamUrl(undefined)).toBeNull();
    });
});
