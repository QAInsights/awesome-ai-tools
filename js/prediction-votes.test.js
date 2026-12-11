import { describe, expect, test } from 'bun:test';
import {
    createPredictionVotes,
    emptyPredictionVotes,
    initializePredictionVotes,
    optimisticPredictionVote,
} from './prediction-votes.js';

describe('prediction votes', () => {
    test('optimistically sets, changes, and undoes a vote', () => {
        const empty = emptyPredictionVotes(['p']);
        const yes = optimisticPredictionVote(empty, 'p', 'yes');
        expect(yes).toEqual({ counts: { p: { yes: 1, no: 0 } }, mine: { p: 'yes' } });
        const no = optimisticPredictionVote(yes, 'p', 'no');
        expect(no).toEqual({ counts: { p: { yes: 0, no: 1 } }, mine: { p: 'no' } });
        expect(optimisticPredictionVote(no, 'p', null)).toEqual({ counts: { p: { yes: 0, no: 0 } }, mine: {} });
        expect(empty).toEqual({ counts: { p: { yes: 0, no: 0 } }, mine: {} });
    });

    test('persists optimistic set/change/undo updates and tracks each action', async () => {
        let server = emptyPredictionVotes(['p']);
        const tracked = [];
        const request = async (_url, options = {}) => {
            if (options.method === 'POST') {
                const body = JSON.parse(options.body);
                server = optimisticPredictionVote(server, body.prediction, body.vote);
            }
            return { ok: true, json: async () => structuredClone(server) };
        };
        const controller = createPredictionVotes({
            ids: ['p'],
            request,
            getToken: async () => ({ token: 'test-token' }),
            track: (...args) => tracked.push(args),
        });
        await controller.load();
        expect(await controller.vote('p', 'yes')).toBe(true);
        expect(controller.state.data.mine).toEqual({ p: 'yes' });
        expect(await controller.vote('p', 'no')).toBe(true);
        expect(controller.state.data.mine).toEqual({ p: 'no' });
        expect(await controller.vote('p', 'no')).toBe(true);
        expect(controller.state.data.mine).toEqual({});
        expect(tracked.map(([, fields]) => fields.action)).toEqual(['set', 'change', 'undo']);
    });

    test('rolls back optimistic votes and reports rate-limit errors', async () => {
        const request = async (_url, options = {}) => options.method === 'POST'
            ? { ok: false, status: 429 }
            : { ok: true, json: async () => emptyPredictionVotes(['p']) };
        const controller = createPredictionVotes({
            ids: ['p'],
            request,
            getToken: async () => ({ token: 'test-token' }),
            track: () => {},
        });
        await controller.load();
        expect(await controller.vote('p', 'yes')).toBe(false);
        expect(controller.state.data).toEqual(emptyPredictionVotes(['p']));
        expect(controller.state.errors.p).toBe('Too many votes. Please wait a minute and retry.');
    });

    test('reloads the current visitor picks when sign-in identity changes', async () => {
        let server = { counts: { p: { yes: 1, no: 0 } }, mine: { p: 'yes' } };
        let authChange;
        const controller = createPredictionVotes({
            ids: ['p'],
            request: async () => ({ ok: true, json: async () => structuredClone(server) }),
            authManager: { onAuthChange(callback) { authChange = callback; } },
        });
        await controller.load();
        expect(controller.state.data.mine).toEqual({ p: 'yes' });
        server = emptyPredictionVotes(['p']);
        await authChange({ event: 'signout' });
        expect(controller.state.data.mine).toEqual({});
    });

    test('keeps the crowd result hidden until the current visitor has a vote', async () => {
        let server = emptyPredictionVotes(['p']);
        const button = () => ({
            disabled: true,
            dataset: {},
            attributes: {},
            listeners: {},
            style: {},
            addEventListener(name, listener) { this.listeners[name] = listener; },
            setAttribute(name, value) { this.attributes[name] = value; },
            removeAttribute(name) { delete this.attributes[name]; },
        });
        const yes = button();
        yes.dataset.vote = 'yes';
        const no = button();
        no.dataset.vote = 'no';
        const group = {
            attributes: {},
            setAttribute(name, value) { this.attributes[name] = value; },
            removeAttribute(name) { delete this.attributes[name]; },
        };
        const result = { hidden: true };
        const summary = { textContent: '' };
        const splitYes = { style: {} };
        const splitNo = { style: {} };
        const error = { hidden: true, textContent: '' };
        const card = { querySelector: () => null };
        const widget = {
            dataset: { predictionVote: 'p' },
            hidden: true,
            closest: () => card,
            querySelector(selector) {
                return ({
                    '[data-vote="yes"]': yes,
                    '[data-vote="no"]': no,
                    '[role="group"]': group,
                    '[data-vote-result]': result,
                    '[data-vote-summary]': summary,
                    '[data-vote-yes]': splitYes,
                    '[data-vote-no]': splitNo,
                    '[data-vote-error]': error,
                })[selector] ?? null;
            },
            querySelectorAll: () => [yes, no],
        };
        const root = {
            querySelectorAll(selector) {
                if (selector === '[data-prediction-vote]') return [widget];
                return [];
            },
            querySelector: () => null,
        };
        const request = async (_url, options = {}) => {
            if (options.method === 'POST') {
                const body = JSON.parse(options.body);
                await new Promise(resolve => {
                    resolvePost = resolve;
                    startPost();
                });
                server = optimisticPredictionVote(server, body.prediction, body.vote);
            }
            return { ok: true, json: async () => structuredClone(server) };
        };
        let postCount = 0;
        let resolvePost;
        let startPost;
        const postStarted = new Promise(resolve => { startPost = resolve; });
        const trackedRequest = async (...args) => {
            if (args[1]?.method === 'POST') postCount += 1;
            return request(...args);
        };
        const controller = initializePredictionVotes(root, {
            request: trackedRequest,
            getToken: async () => ({ token: 'test-token' }),
            track: () => {},
        });
        await controller.ready;
        expect(result.hidden).toBe(true);
        expect(group.attributes['aria-busy']).toBeUndefined();
        const pendingVote = yes.listeners.click();
        await postStarted;
        expect(yes.disabled).toBe(false);
        expect(yes.attributes['aria-disabled']).toBe('true');
        expect(no.disabled).toBe(false);
        expect(no.attributes['aria-disabled']).toBe('true');
        expect(group.attributes['aria-busy']).toBe('true');
        expect(no.listeners.click()).toBeUndefined();
        expect(postCount).toBe(1);
        resolvePost();
        await pendingVote;
        expect(result.hidden).toBe(false);
        expect(summary.textContent).toBe('100% yes · 1 vote');
        expect(yes.disabled).toBe(false);
        expect(yes.attributes['aria-pressed']).toBe('true');
        expect(yes.attributes['aria-disabled']).toBeUndefined();
        expect(no.attributes['aria-disabled']).toBeUndefined();
        expect(group.attributes['aria-busy']).toBeUndefined();
    });

    test('keeps voting and bets controls hidden when the votes API is unavailable', async () => {
        const button = () => ({
            disabled: true,
            dataset: {},
            attributes: {},
            addEventListener() {},
            setAttribute(name, value) { this.attributes[name] = value; },
            removeAttribute(name) { delete this.attributes[name]; },
        });
        const yes = button();
        yes.dataset.vote = 'yes';
        const no = button();
        no.dataset.vote = 'no';
        const error = { hidden: true, textContent: '' };
        const widget = {
            dataset: { predictionVote: 'p' },
            hidden: true,
            closest: () => card,
            querySelector(selector) {
                return ({
                    '[data-vote="yes"]': yes,
                    '[data-vote="no"]': no,
                    '[data-vote-error]': error,
                })[selector] ?? null;
            },
            querySelectorAll: () => [yes, no],
        };
        const card = { querySelector: () => null };
        const shareButton = { hidden: true, addEventListener() {} };
        const root = {
            querySelectorAll(selector) {
                if (selector === '[data-prediction-vote]') return [widget];
                if (selector === '[data-bets-open]') return [shareButton];
                return [];
            },
            querySelector: () => null,
        };
        const controller = initializePredictionVotes(root, {
            request: async () => ({ ok: false, status: 503 }),
            track: () => {},
        });

        await controller.ready;
        expect(controller.state.loaded).toBe(false);
        expect(widget.hidden).toBe(true);
        expect(shareButton.hidden).toBe(true);
        expect(error.hidden).toBe(true);
        expect(error.textContent).toBe('');
    });
});
