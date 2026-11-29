import { describe, expect, test } from 'bun:test';
import { redactPrompt, SAMPLE_RISKY_PROMPT, scanPrompt } from './pii-scanner.js';

describe('pii-scanner', () => {
    test('returns clean result for safe prompts', () => {
        const res = scanPrompt('Write a TypeScript function to sort an array of numbers on 127.0.0.1.');
        expect(res.riskLevel).toBe('clean');
        expect(res.findings).toEqual([]);
        expect(redactPrompt('Hello world')).toBe('Hello world');
    });

    test('detects critical API keys, DB URIs, and warning PII without overlapping duplicates', () => {
        const res = scanPrompt(SAMPLE_RISKY_PROMPT);
        expect(res.riskLevel).toBe('critical');
        expect(res.criticalCount).toBeGreaterThanOrEqual(3);
        expect(res.warningCount).toBeGreaterThanOrEqual(2);
        const ids = res.findings.map(f => f.ruleId);
        expect(ids).toContain('openai_key');
        expect(ids).toContain('github_token');
        expect(ids).toContain('db_uri');
        expect(ids).toContain('email');
        expect(ids).toContain('phone');
    });

    test('redacts all findings with typed placeholders while preserving surrounding prose', () => {
        const redacted = redactPrompt(SAMPLE_RISKY_PROMPT);
        expect(redacted).toContain('[REDACTED_EMAIL]');
        expect(redacted).toContain('[REDACTED_PHONE]');
        expect(redacted).toContain('[REDACTED_DB_URI]');
        expect(redacted).toContain('[REDACTED_OPENAI_KEY]');
        expect(redacted).toContain('[REDACTED_GITHUB_TOKEN]');
        expect(redacted).not.toContain('Sup3rS3cretPass!');
        expect(redacted).not.toContain('jane.doe@acme-corp.example');
    });

    test('validates credit card numbers with Luhn check to avoid random digit false positives', () => {
        const validCard = scanPrompt('Test card 4532 0151 1283 0366');
        expect(validCard.findings.some(f => f.ruleId === 'credit_card')).toBe(true);
        const invalidDigits = scanPrompt('Build ID 1234567890123456');
        expect(invalidDigits.findings.some(f => f.ruleId === 'credit_card')).toBe(false);
    });

    test('redacts AWS_SECRET_ACCESS_KEY alongside AWS_ACCESS_KEY_ID', () => {
        const envSnippet = [
            'AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE',
            'AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
        ].join('\n');
        const redacted = redactPrompt(envSnippet);
        expect(redacted).toContain('AWS_ACCESS_KEY_ID=[REDACTED_AWS_KEY]');
        expect(redacted).toContain('AWS_SECRET_ACCESS_KEY=[REDACTED_AWS_SECRET]');
        expect(redacted).not.toContain('wJalrXUtnFEMI');
    });

    test('redacts ENCRYPTED PRIVATE KEY and PGP PRIVATE KEY BLOCK delimiters while preserving surrounding text', () => {
        const encrypted = 'before\n-----BEGIN ENCRYPTED PRIVATE KEY-----\nMIIFDjBABgkq\n-----END ENCRYPTED PRIVATE KEY-----\nafter';
        expect(redactPrompt(encrypted)).toBe('before\n[REDACTED_PRIVATE_KEY]\nafter');

        const pgp = 'top\n-----BEGIN PGP PRIVATE KEY BLOCK-----\nlQOYBF...\n-----END PGP PRIVATE KEY BLOCK-----\nbottom';
        expect(redactPrompt(pgp)).toBe('top\n[REDACTED_PRIVATE_KEY]\nbottom');
    });
});
