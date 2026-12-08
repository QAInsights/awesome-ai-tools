import { auth } from './auth.js';
import { authAttribution } from './auth-attribution.js';
import { completeBadgeStep } from './onboarding.js';

async function postFork(username, slug) {
    const response = await fetch('/api/stacks/fork', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, slug }),
    });
    let data = {};
    try {
        data = await response.json();
    } catch {}
    if (!response.ok) {
        const message = response.status === 429
            ? 'Too many changes. Wait a minute and try again.'
            : response.status === 409 && data.error === 'stack_limit'
                ? 'You have reached the maximum number of stacks.'
                : data.error || 'Could not fork this stack.';
        const error = new Error(message);
        error.status = response.status;
        throw error;
    }
    return data;
}

export async function handleForkStack(button, {
    authManager = auth,
    attribution = authAttribution,
    navigate = url => {
        if (typeof window !== 'undefined') window.location.href = url;
    },
} = {}) {
    await authManager.initialize();
    if (!authManager.isAuthenticated()) {
        attribution.open('stack_add');
        return { status: 'unauthenticated' };
    }

    const username = button.dataset?.stackUsername || '';
    const slug = button.dataset?.stackSlug || '';
    const originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = 'Forking…';

    try {
        const result = await postFork(username, slug);
        if (result.editorUrl) {
            navigate(result.editorUrl);
        }
        return { status: 'forked', editorUrl: result.editorUrl };
    } catch (error) {
        if (error.status === 401) {
            await authManager.signOut();
            attribution.open('stack_add');
            button.disabled = false;
            button.textContent = originalLabel;
            return { status: 'unauthenticated' };
        }
        button.disabled = false;
        button.textContent = error.message || 'Could not fork stack';
        setTimeout(() => {
            button.textContent = originalLabel;
        }, 2500);
        return { status: 'error', message: error.message };
    }
}

const copyFeedback = new WeakMap();

export async function handleCopySnippet(button, root = document) {
    const targetId = button.dataset?.copyTarget;
    const rawValue = button.dataset?.copyValue;
    const target = targetId ? root.getElementById?.(targetId) : null;
    const text = rawValue ?? target?.textContent ?? '';
    if (!text) return false;

    let copied = false;
    try {
        await navigator.clipboard.writeText(text);
        copied = true;
    } catch {
        // Clipboard access can be denied or unavailable.
    }
    if (copied && button.dataset?.completeBadgeStep !== undefined) {
        void completeBadgeStep();
    }

    const statusId = button.dataset?.copyStatus;
    const status = statusId ? root.getElementById?.(statusId) : null;
    const feedback = status ?? button;
    const previous = copyFeedback.get(feedback);
    if (previous) clearTimeout(previous.timer);
    const original = previous?.original ?? feedback.textContent;
    const message = copied ? (status?.dataset.copySuccess ?? 'Copied') : (status?.dataset.copyError ?? 'Copy failed');
    feedback.textContent = status && feedback.textContent === message ? `${message}\u00a0` : message;
    const timer = setTimeout(() => {
        feedback.textContent = original;
        copyFeedback.delete(feedback);
    }, 1500);
    copyFeedback.set(feedback, { timer, original });
    return copied;
}

const initializedRoots = new WeakSet();

export function initializeStackShare({
    authManager = auth,
    attribution = authAttribution,
    root = document,
    navigate,
} = {}) {
    if (initializedRoots.has(root)) return;
    initializedRoots.add(root);

    root.addEventListener('click', event => {
        const forkBtn = event.target?.closest?.('[data-fork-stack]');
        if (forkBtn) {
            event.preventDefault();
            void handleForkStack(forkBtn, { authManager, attribution, navigate });
            return;
        }
        const copyBtn = event.target?.closest?.('[data-copy-snippet]');
        if (copyBtn) {
            event.preventDefault();
            void handleCopySnippet(copyBtn, root);
        }
    });
}
