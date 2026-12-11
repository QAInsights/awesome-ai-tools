import { EVENTS } from '../src/lib/analytics-events.js';
import { analytics } from './analytics-client.js';
import { auth } from './auth.js';
import { decodeBets, encodeBets } from './prediction-bets.js';
import { takeTurnstileToken, prefetchTurnstileToken } from './turnstile.js';

const API_URL = '/api/v1/predictions';

export function emptyPredictionVotes(ids) {
    return {
        counts: Object.fromEntries(ids.map(id => [id, { yes: 0, no: 0 }])),
        mine: {},
    };
}

export function optimisticPredictionVote(data, prediction, vote) {
    const counts = Object.fromEntries(Object.entries(data.counts).map(([id, count]) => [id, { ...count }]));
    const previous = data.mine[prediction];
    counts[prediction] ??= { yes: 0, no: 0 };
    if (previous) counts[prediction][previous] = Math.max(0, counts[prediction][previous] - 1);
    if (vote) counts[prediction][vote] += 1;
    const mine = { ...data.mine };
    if (vote) mine[prediction] = vote;
    else delete mine[prediction];
    return { counts, mine };
}

function validVotes(data, ids) {
    if (!data || typeof data !== 'object' || !data.counts || typeof data.counts !== 'object' || !data.mine || typeof data.mine !== 'object') return false;
    if (!ids.every(id => Number.isInteger(data.counts[id]?.yes) && data.counts[id].yes >= 0
        && Number.isInteger(data.counts[id]?.no) && data.counts[id].no >= 0)) return false;
    return Object.entries(data.mine).every(([id, vote]) => ids.includes(id) && (vote === 'yes' || vote === 'no'));
}

function errorMessage(status, body) {
    if (status === 429) return 'Too many votes. Please wait a minute and retry.';
    if (status === 403 && body?.error === 'turnstile_failed') return 'Security check failed. Please retry.';
    return 'Prediction votes are unavailable. Please retry.';
}

export function createPredictionVotes({
    ids,
    request = globalThis.fetch,
    getToken = takeTurnstileToken,
    prefetchToken = prefetchTurnstileToken,
    track = analytics.track,
    onChange = () => {},
    authManager = auth,
} = {}) {
    const predictionIds = [...ids].sort();
    const state = { data: emptyPredictionVotes(predictionIds), busy: false, saving: false, savingId: '', loaded: false, error: '', errors: {} };
    let identityVersion = 0;
    let votingVersion = null;
    let rollbackData = null;

    async function fetchData(options = {}) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const response = await request(API_URL, { cache: 'no-store', ...options, signal: controller.signal });
            if (!response.ok) {
                let body;
                if (response.status === 403) { try { body = await response.json(); } catch {} }
                throw new Error(errorMessage(response.status, body));
            }
            const data = await response.json();
            if (!validVotes(data, predictionIds)) throw new Error('Invalid prediction votes response. Please retry.');
            return data;
        } finally {
            clearTimeout(timeout);
        }
    }

    async function load(identityChanged = false) {
        if (state.busy && !identityChanged) return;
        const version = ++identityVersion;
        if (identityChanged) {
            state.loaded = false;
            state.data = { ...(rollbackData ?? state.data), mine: {} };
            state.saving = false;
        }
        state.busy = true;
        state.error = identityChanged && votingVersion !== null
            ? 'Your sign-in state changed while voting. Please choose your vote again.'
            : '';
        state.errors = {};
        onChange(state);
        try {
            const data = await fetchData();
            if (version !== identityVersion) return;
            state.data = data;
            state.loaded = true;
        } catch (error) {
            if (version === identityVersion) state.error = error.message || 'Could not load prediction votes. Please retry.';
        } finally {
            if (version === identityVersion) {
                state.busy = false;
                onChange(state);
            }
        }
    }

    async function vote(prediction, pick) {
        if (state.busy || !state.loaded || !predictionIds.includes(prediction) || (pick !== 'yes' && pick !== 'no')) return false;
        const previousData = state.data;
        const previous = previousData.mine[prediction] ?? null;
        const target = previous === pick ? null : pick;
        const version = identityVersion;
        votingVersion = version;
        rollbackData = previousData;
        state.data = optimisticPredictionVote(previousData, prediction, target);
        state.busy = true;
        state.saving = true;
        state.savingId = prediction;
        state.errors[prediction] = '';
        state.error = '';
        onChange(state);
        try {
            const result = await getToken();
            const { token } = typeof result === 'string' ? { token: result } : result;
            if (typeof token !== 'string' || !token) throw new Error('Security check failed. Please retry.');
            if (version !== identityVersion) return false;
            const data = await fetchData({
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prediction, vote: target, token }),
            });
            if (version !== identityVersion) return false;
            state.data = data;
            try {
                track(EVENTS.PREDICTION_VOTE, {
                    trigger: 'calendar',
                    subject: prediction,
                    action: target === null ? 'undo' : previous ? 'change' : 'set',
                });
            } catch {}
            return true;
        } catch (error) {
            if (version === identityVersion) {
                state.data = previousData;
                state.errors[prediction] = error.message || 'Could not save your vote. Please retry.';
            }
            return false;
        } finally {
            if (votingVersion === version) {
                votingVersion = null;
                rollbackData = null;
            }
            if (version === identityVersion) {
                state.busy = false;
                state.saving = false;
                state.savingId = '';
                onChange(state);
            }
        }
    }

    authManager.onAuthChange(({ event }) => {
        if (event === 'signin' || event === 'signout') return load(true);
    });

    return {
        state,
        load,
        vote,
        prefetch: () => Promise.resolve().then(prefetchToken).catch(() => {}),
    };
}

async function loadMascot(template, documentRef) {
    const svg = template?.content?.querySelector('svg');
    if (!svg) return null;
    const source = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
    const image = new documentRef.defaultView.Image();
    try {
        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = () => reject(new Error('Could not load a prediction mascot.'));
            image.src = url;
        });
        return image;
    } finally {
        URL.revokeObjectURL(url);
    }
}

async function drawBetsCanvas(canvas, rows, documentRef) {
    await documentRef.fonts?.ready;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser cannot draw the bets image.');
    const { width, height } = canvas;
    context.fillStyle = '#FBF4E6';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#FFCB45';
    context.fillRect(0, 0, width, 18);
    context.fillStyle = '#1B1A2E';
    context.font = '700 28px Inter, sans-serif';
    context.fillText('ai.dosa.dev · Agentic Calendar 2027', 64, 84);
    context.font = '800 64px "Bricolage Grotesque", Inter, sans-serif';
    context.fillText('My 2027 AI bets', 64, 166);
    context.font = '700 24px Inter, sans-serif';
    context.fillText(`${rows.filter(row => row.vote).length} of 9 called`, 64, 210);

    const rowGap = 8;
    const rowStart = 232;
    const rowEnd = height - 140;
    const rowHeight = (rowEnd - rowStart - rowGap * Math.max(0, rows.length - 1)) / Math.max(1, rows.length);
    for (const [index, row] of rows.entries()) {
        const y = rowStart + index * (rowHeight + rowGap);
        context.beginPath();
        context.roundRect(48, y, width - 96, rowHeight, 18);
        context.fillStyle = '#FFFDF8';
        context.fill();
        context.strokeStyle = '#D8CDB8';
        context.lineWidth = 2;
        context.stroke();
        const image = await loadMascot(row.template, documentRef);
        if (image) context.drawImage(image, 64, y + (rowHeight - 72) / 2, 72, 72);

        context.fillStyle = '#1B1A2E';
        context.font = '700 24px "Bricolage Grotesque", Inter, sans-serif';
        context.fillText(row.title, 160, y + (row.vote ? 39 : rowHeight / 2 + 8), 650);
        if (row.vote) {
            context.font = '500 18px Inter, sans-serif';
            const total = row.count.yes + row.count.no;
            const yesPercent = total ? Math.round(row.count.yes / total * 100) : 0;
            context.fillText(`crowd ${yesPercent}% yes · ${total} ${total === 1 ? 'vote' : 'votes'}`, 160, y + 71, 650);
        }
        const pillX = width - 202;
        const pillY = y + (rowHeight - 48) / 2;
        context.beginPath();
        context.roundRect(pillX, pillY, 138, 48, 24);
        if (row.vote === 'yes') {
            context.fillStyle = '#FFCB45';
            context.fill();
            context.fillStyle = '#1B1A2E';
        } else if (row.vote === 'no') {
            context.fillStyle = '#1B1A2E';
            context.fill();
            context.fillStyle = '#FBF4E6';
        } else {
            context.strokeStyle = '#9A907F';
            context.lineWidth = 2;
            context.stroke();
            context.fillStyle = '#70685B';
        }
        context.font = '800 18px Inter, sans-serif';
        context.textAlign = 'center';
        context.fillText(row.vote ? row.vote.toUpperCase() : 'No pick', pillX + 69, y + rowHeight / 2 + 6);
        context.textAlign = 'start';
    }

    context.fillStyle = '#1B1A2E';
    context.font = '800 25px "Bricolage Grotesque", Inter, sans-serif';
    context.fillText('What are yours?', 64, height - 76);
    context.font = '600 21px Inter, sans-serif';
    context.fillText('ai.dosa.dev/calendar/2027/bets', 64, height - 36);
}

function canvasBlob(canvas) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create the bets image.')), 'image/png');
    });
}

export function initializePredictionVotes(root = document, options = {}) {
    const widgets = [...root.querySelectorAll('[data-prediction-vote]')];
    const cards = widgets.map(widget => ({
        id: widget.dataset.predictionVote,
        widget,
        card: widget.closest('[data-prediction-card]'),
    })).filter(item => item.id && item.card);
    if (!cards.length) return;

    const ids = [...new Set(cards.map(card => card.id))].sort();
    const documentRef = root.ownerDocument ?? root;
    const dialog = root.querySelector('[data-bets-dialog]');
    const canvas = dialog?.querySelector('[data-bets-canvas]');
    const status = dialog?.querySelector('[data-bets-status]');
    const openButtons = [...root.querySelectorAll('[data-bets-open]')];
    const shareButton = dialog?.querySelector('[data-bets-share]');
    const downloadButton = dialog?.querySelector('[data-bets-download]');
    const copyButton = dialog?.querySelector('[data-bets-copy]');
    const closeButton = dialog?.querySelector('[data-bets-close]');

    const sharedBets = decodeBets(globalThis.location?.hash ?? '', ids);
    const betsHeading = root.querySelector('[data-bets-heading]');
    if (betsHeading) betsHeading.textContent = sharedBets ? 'Their 2027 AI bets' : 'Your 2027 AI bets';
    for (const { id, card } of cards) {
        const badge = card.querySelector('[data-their-vote]');
        const label = badge?.querySelector('[data-their-vote-label]');
        const vote = sharedBets?.[id];
        if (badge) {
            badge.hidden = !vote;
            if (label && vote) label.textContent = vote === 'yes' ? 'Yes' : 'No';
        }
    }

    const controller = createPredictionVotes({
        ...options,
        ids,
        onChange(state) {
            const hasVote = Object.keys(state.data.mine).length > 0;
            for (const button of openButtons) button.hidden = !state.loaded || !hasVote;
            for (const { id, widget } of cards) {
                const mine = state.data.mine[id] ?? null;
                const counts = state.data.counts[id] ?? { yes: 0, no: 0 };
                const group = widget.querySelector('[role="group"]');
                if (group) {
                    if (state.busy) group.setAttribute('aria-busy', 'true');
                    else group.removeAttribute('aria-busy');
                }
                const yesButton = widget.querySelector('[data-vote="yes"]');
                const noButton = widget.querySelector('[data-vote="no"]');
                for (const [button, vote] of [[yesButton, 'yes'], [noButton, 'no']]) {
                    if (!button) continue;
                    button.disabled = !state.loaded;
                    if (state.busy) button.setAttribute('aria-disabled', 'true');
                    else button.removeAttribute('aria-disabled');
                    button.setAttribute('aria-pressed', String(mine === vote));
                }
                widget.hidden = !state.loaded;
                const result = widget.querySelector('[data-vote-result]');
                const summary = widget.querySelector('[data-vote-summary]');
                const splitYes = widget.querySelector('[data-vote-yes]');
                const splitNo = widget.querySelector('[data-vote-no]');
                if (result) result.hidden = !mine;
                if (mine && result) {
                    const total = counts.yes + counts.no;
                    const yesPercent = total ? Math.round(counts.yes / total * 100) : 0;
                    if (summary) summary.textContent = `${yesPercent}% yes · ${total} ${total === 1 ? 'vote' : 'votes'}`;
                    if (splitYes) splitYes.style.width = `${yesPercent}%`;
                    if (splitNo) splitNo.style.width = `${100 - yesPercent}%`;
                }
                const error = widget.querySelector('[data-vote-error]');
                const message = state.loaded ? state.errors[id] : '';
                if (error) {
                    error.textContent = message;
                    error.hidden = !message;
                }
            }
        },
    });

    for (const { id, widget } of cards) {
        for (const button of widget.querySelectorAll('[data-vote]')) {
            button.addEventListener('click', () => {
                if (controller.state.busy || !controller.state.loaded) return;
                return controller.vote(id, button.dataset.vote);
            });
            for (const event of ['pointerenter', 'focus']) button.addEventListener(event, () => {
                if (!controller.state.busy) void controller.prefetch();
            });
        }
    }

    function shareUrl() {
        return new URL(`/calendar/2027/bets${encodeBets(controller.state.data.mine, ids)}`, globalThis.location?.origin ?? 'https://ai.dosa.dev').href;
    }

    function rowsForCanvas() {
        return [...cards]
            .sort((a, b) => Number(a.card.dataset.predictionOrder) - Number(b.card.dataset.predictionOrder))
            .map(({ id, card }) => ({
                id,
                title: card.querySelector('h3')?.textContent?.trim() ?? id,
                vote: controller.state.data.mine[id] ?? null,
                count: controller.state.data.counts[id] ?? { yes: 0, no: 0 },
                template: card.querySelector('[data-prediction-mascot]'),
            }));
    }

    async function renderPreview() {
        if (!canvas) return;
        if (status) status.textContent = 'Preparing your bets…';
        try {
            await drawBetsCanvas(canvas, rowsForCanvas(), documentRef);
            if (status) status.textContent = '';
        } catch (error) {
            if (status) status.textContent = error.message || 'Could not prepare your bets image.';
        }
    }

    async function downloadPng() {
        if (!canvas) return;
        await drawBetsCanvas(canvas, rowsForCanvas(), documentRef);
        const blob = await canvasBlob(canvas);
        const url = URL.createObjectURL(blob);
        const link = documentRef.createElement('a');
        link.href = url;
        link.download = 'my-2027-ai-bets.png';
        documentRef.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function copyLink() {
        await globalThis.navigator.clipboard.writeText(shareUrl());
        if (status) status.textContent = 'Link copied.';
        try { (options.track ?? analytics.track)(EVENTS.PREDICTION_BETS_SHARE, { trigger: 'calendar', action: 'copy_link' }); } catch {}
    }

    openButtons.forEach(button => button.addEventListener('click', () => {
        if (typeof dialog?.showModal === 'function') dialog.showModal();
        else dialog?.setAttribute('open', '');
        void renderPreview();
    }));
    closeButton?.addEventListener('click', () => dialog?.close());
    dialog?.addEventListener('click', event => {
        if (event.target === dialog) dialog.close();
    });
    shareButton?.addEventListener('click', async () => {
        if (!canvas) return;
        try {
            await drawBetsCanvas(canvas, rowsForCanvas(), documentRef);
            const blob = await canvasBlob(canvas);
            const navigatorRef = globalThis.navigator;
            if (typeof navigatorRef.share === 'function') {
                let file;
                try { file = new File([blob], 'my-2027-ai-bets.png', { type: 'image/png' }); } catch {}
                let canShareFile = false;
                try { canShareFile = Boolean(file && navigatorRef.canShare?.({ files: [file] })); } catch {}
                if (canShareFile) await navigatorRef.share({ files: [file], url: shareUrl() });
                else await navigatorRef.share({ url: shareUrl() });
            } else {
                await navigatorRef.clipboard.writeText(shareUrl());
                if (status) status.textContent = 'Link copied.';
            }
            try { (options.track ?? analytics.track)(EVENTS.PREDICTION_BETS_SHARE, { trigger: 'calendar', action: 'share' }); } catch {}
        } catch (error) {
            if (error?.name !== 'AbortError' && status) status.textContent = error.message || 'Could not share your bets.';
        }
    });
    downloadButton?.addEventListener('click', async () => {
        try {
            await downloadPng();
            if (status) status.textContent = 'PNG downloaded.';
            try { (options.track ?? analytics.track)(EVENTS.PREDICTION_BETS_SHARE, { trigger: 'calendar', action: 'download' }); } catch {}
        } catch (error) {
            if (status) status.textContent = error.message || 'Could not download your bets image.';
        }
    });
    copyButton?.addEventListener('click', () => { void copyLink().catch(error => {
        if (status) status.textContent = error.message || 'Could not copy the link.';
    }); });

    controller.ready = controller.load();
    return controller;
}

if (typeof document !== 'undefined') initializePredictionVotes();
