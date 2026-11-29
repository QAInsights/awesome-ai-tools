/**
 * Client-side Prompt PII & Secret Scanner engine.
 * Runs 100% in the browser — zero network calls, zero telemetry of user text.
 */

export const SEVERITY_ORDER = Object.freeze({ critical: 0, warning: 1 });

function luhnValid(digits) {
    if (digits.length < 13 || digits.length > 19) return false;
    let sum = 0;
    let alt = false;
    for (let i = digits.length - 1; i >= 0; i--) {
        let n = digits.charCodeAt(i) - 48;
        if (n < 0 || n > 9) return false;
        if (alt) {
            n *= 2;
            if (n > 9) n -= 9;
        }
        sum += n;
        alt = !alt;
    }
    return sum % 10 === 0;
}

const RULES = [
    {
        id: 'private_key',
        label: 'Private Key Block',
        severity: 'critical',
        placeholder: '[REDACTED_PRIVATE_KEY]',
        pattern: /-----BEGIN ((?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY|PGP PRIVATE KEY BLOCK)-----[\s\S]*?-----END \1-----/g,
    },
    {
        id: 'aws_secret_key',
        label: 'AWS Secret Access Key',
        severity: 'critical',
        placeholder: '[REDACTED_AWS_SECRET]',
        pattern: /(?<=\bAWS_SECRET_ACCESS_KEY\s*[:=]\s*["']?)[A-Za-z0-9/+=]{40}(?=["']?(?:\s|$|[,;}]))/g,
    },
    {
        id: 'anthropic_key',
        label: 'Anthropic API Key',
        severity: 'critical',
        placeholder: '[REDACTED_ANTHROPIC_KEY]',
        pattern: /\bsk-ant-[a-zA-Z0-9_-]{20,}\b/g,
    },
    {
        id: 'openai_key',
        label: 'OpenAI API Key',
        severity: 'critical',
        placeholder: '[REDACTED_OPENAI_KEY]',
        pattern: /\bsk-(?:proj-|svcacct-)?[a-zA-Z0-9_-]{20,}\b/g,
    },
    {
        id: 'github_token',
        label: 'GitHub Token',
        severity: 'critical',
        placeholder: '[REDACTED_GITHUB_TOKEN]',
        pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{22,}\b/g,
    },
    {
        id: 'aws_access_key',
        label: 'AWS Access Key ID',
        severity: 'critical',
        placeholder: '[REDACTED_AWS_KEY]',
        pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    },
    {
        id: 'stripe_key',
        label: 'Stripe Secret Key',
        severity: 'critical',
        placeholder: '[REDACTED_STRIPE_KEY]',
        pattern: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
    },
    {
        id: 'slack_token',
        label: 'Slack Token',
        severity: 'critical',
        placeholder: '[REDACTED_SLACK_TOKEN]',
        pattern: /\bxox[baprs]-[0-9]{10,}-[0-9A-Za-z-]{10,}\b/g,
    },
    {
        id: 'google_api_key',
        label: 'Google API Key',
        severity: 'critical',
        placeholder: '[REDACTED_GOOGLE_KEY]',
        pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g,
    },
    {
        id: 'db_uri',
        label: 'Database URI with Credentials',
        severity: 'critical',
        placeholder: '[REDACTED_DB_URI]',
        pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+:[^@\s]+@[^\s"'`]+/gi,
    },
    {
        id: 'jwt',
        label: 'JWT Token',
        severity: 'critical',
        placeholder: '[REDACTED_JWT]',
        pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    },
    {
        id: 'ssn',
        label: 'US Social Security Number',
        severity: 'critical',
        placeholder: '[REDACTED_SSN]',
        pattern: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g,
    },
    {
        id: 'credit_card',
        label: 'Credit Card Number',
        severity: 'critical',
        placeholder: '[REDACTED_CARD]',
        pattern: /\b(?:\d[ -]*?){13,19}\b/g,
        validate: match => {
            const digits = match.replace(/\D/g, '');
            return luhnValid(digits);
        },
    },
    {
        id: 'email',
        label: 'Email Address',
        severity: 'warning',
        placeholder: '[REDACTED_EMAIL]',
        pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    },
    {
        id: 'ipv4',
        label: 'IPv4 Address',
        severity: 'warning',
        placeholder: '[REDACTED_IP]',
        pattern: /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g,
        validate: match => match !== '127.0.0.1' && match !== '0.0.0.0',
    },
    {
        id: 'phone',
        label: 'Phone Number',
        severity: 'warning',
        placeholder: '[REDACTED_PHONE]',
        pattern: /(?<!\d)(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?!\d)/g,
    },
];

export function maskPreview(value) {
    const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
    if (clean.length <= 8) return '••••';
    return `${clean.slice(0, 4)}…${clean.slice(-4)}`;
}

/**
 * Scan text for secrets and PII. Returns non-overlapping findings sorted by
 * document offset plus summary counts.
 */
export function scanPrompt(text) {
    const source = String(text ?? '');
    if (!source) {
        return { findings: [], criticalCount: 0, warningCount: 0, riskLevel: 'clean' };
    }

    const raw = [];
    for (const rule of RULES) {
        const re = new RegExp(rule.pattern.source, rule.pattern.flags);
        for (const match of source.matchAll(re)) {
            const value = match[0];
            if (rule.validate && !rule.validate(value)) continue;
            const start = match.index ?? 0;
            raw.push({
                ruleId: rule.id,
                label: rule.label,
                severity: rule.severity,
                placeholder: rule.placeholder,
                start,
                end: start + value.length,
                preview: maskPreview(value),
            });
        }
    }

    // Prefer critical over warning, then longer matches, then earlier offset
    raw.sort((a, b) =>
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
        || (b.end - b.start) - (a.end - a.start)
        || a.start - b.start,
    );

    const findings = [];
    for (const candidate of raw) {
        const overlaps = findings.some(f => candidate.start < f.end && candidate.end > f.start);
        if (!overlaps) findings.push(candidate);
    }
    findings.sort((a, b) => a.start - b.start);

    const criticalCount = findings.filter(f => f.severity === 'critical').length;
    const warningCount = findings.filter(f => f.severity === 'warning').length;
    const riskLevel = criticalCount > 0 ? 'critical' : warningCount > 0 ? 'warning' : 'clean';

    return { findings, criticalCount, warningCount, riskLevel };
}

/** Replace all detected secrets/PII with typed placeholders. */
export function redactPrompt(text, findings = scanPrompt(text).findings) {
    const source = String(text ?? '');
    if (!findings.length) return source;
    let out = '';
    let cursor = 0;
    for (const f of findings) {
        if (f.start < cursor) continue;
        out += source.slice(cursor, f.start) + f.placeholder;
        cursor = f.end;
    }
    return out + source.slice(cursor);
}

/** Synthetic dummy sample (non-real credentials) for one-click testing. */
export const SAMPLE_RISKY_PROMPT = [
    'Debug why our billing worker is failing for customer jane.doe@acme-corp.example (phone: 415-555-0199).',
    'Production DB: postgres://app_user:Sup3rS3cretPass!@10.24.8.15:5432/billing_prod',
    'OpenAI key: sk-proj-ExampleDummyKey1234567890abcdefghij',
    'GitHub token: ghp_1234567890abcdefghijklmnopqrstuvwxyzABCD',
].join('\n');
