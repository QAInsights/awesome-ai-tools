const REST_DELAY = 4800;
const TRACK_DELAY = 2000;
const BUBBLE_HIDE_DELAY = 4000;

function initBubbleDismissal(doc) {
    const bubbleLinks = [...doc.querySelectorAll('[data-mascot].mascot-link')];
    const hideTimers = new Map();

    function clearHideTimer(link) {
        const timer = hideTimers.get(link);
        if (timer !== undefined) {
            doc.defaultView.clearTimeout(timer);
            hideTimers.delete(link);
        }
    }

    function startHideTimer(link, bubble) {
        if (link.hasAttribute('data-bubble-dismissed') || hideTimers.has(link) || bubble?.matches(':hover')) return;
        hideTimers.set(link, doc.defaultView.setTimeout(() => {
            hideTimers.delete(link);
            link.setAttribute('data-bubble-dismissed', '');
        }, BUBBLE_HIDE_DELAY));
    }

    for (const link of bubbleLinks) {
        const bubble = link.querySelector('.mascot-bubble');
        const startTimer = () => startHideTimer(link, bubble);
        link.addEventListener('pointerenter', startTimer);
        link.addEventListener('focusin', startTimer);
        bubble?.addEventListener('pointerenter', () => clearHideTimer(link));
        bubble?.addEventListener('pointerleave', startTimer);
        const clearDismissal = () => doc.defaultView.requestAnimationFrame(() => {
            if (!link.matches(':hover') && doc.activeElement !== link) {
                clearHideTimer(link);
                link.removeAttribute('data-bubble-dismissed');
            }
        });
        link.addEventListener('pointerleave', clearDismissal);
        link.addEventListener('focusout', clearDismissal);
    }

    doc.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        for (const link of bubbleLinks) {
            if (link.matches(':hover, :focus-visible')) {
                clearHideTimer(link);
                link.setAttribute('data-bubble-dismissed', '');
            }
        }
    });
}

export function initMascots(doc = document) {
    initBubbleDismissal(doc);

    const view = doc.defaultView;
    if (!view || view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const mascots = [...doc.querySelectorAll('[data-mascot]')];
    if (!mascots.length) return;

    const restTimers = new Map();
    const trackTimers = new Map();
    const input = doc.getElementById('siteSearchInput');
    const fieldMascot = input?.closest('.ss-field')?.querySelector('[data-mascot]') ?? null;
    let pointer = null;
    let trackingFrame = 0;

    const svgFor = mascot => mascot.querySelector('.mascot-svg');

    function restLater(mascot) {
        const timer = restTimers.get(mascot);
        if (timer !== undefined) view.clearTimeout(timer);
        restTimers.set(mascot, view.setTimeout(() => {
            mascot.setAttribute('data-resting', '');
            restTimers.delete(mascot);
        }, REST_DELAY));
    }

    function wake(mascot) {
        mascot.removeAttribute('data-resting');
        restLater(mascot);
    }

    function trackEyes(mascot, x, y) {
        mascot.style.setProperty('--eye-x', `${x}px`);
        mascot.style.setProperty('--eye-y', `${y}px`);
        mascot.setAttribute('data-tracking', '');
        const timer = trackTimers.get(mascot);
        if (timer !== undefined) view.clearTimeout(timer);
        trackTimers.set(mascot, view.setTimeout(() => {
            mascot.removeAttribute('data-tracking');
            trackTimers.delete(mascot);
        }, TRACK_DELAY));
    }

    function hop(mascot) {
        const svg = svgFor(mascot);
        if (!svg || svg.dataset.hopping === 'true') return;

        svg.dataset.hopping = 'true';
        svg.classList.add('mascot-hop');
        const finish = event => {
            if (event.target !== svg || event.animationName !== 'mascot-hop') return;
            svg.classList.remove('mascot-hop');
            delete svg.dataset.hopping;
            svg.removeEventListener('animationend', finish);
        };
        svg.addEventListener('animationend', finish);
    }

    function enterMascot(mascot) {
        wake(mascot);
        hop(mascot);
    }

    for (const mascot of mascots) {
        wake(mascot);
        mascot.addEventListener('pointerenter', () => enterMascot(mascot));
        mascot.addEventListener('focusin', () => {
            wake(mascot);
            if (mascot.dataset.mascotInstance === 'hero') hop(mascot);
        });

        const opener = mascot.closest('.ss-open');
        if (opener) {
            opener.addEventListener('pointerenter', () => enterMascot(mascot));
            opener.addEventListener('focusin', () => wake(mascot));
        }
    }

    if (input && fieldMascot) {
        input.addEventListener('focus', () => {
            wake(fieldMascot);
            trackEyes(fieldMascot, 7.6, 2);
        });
        input.addEventListener('input', () => {
            wake(fieldMascot);
            hop(fieldMascot);
            trackEyes(fieldMascot, 7.6, 2);
        });
    }

    doc.addEventListener('pointermove', event => {
        pointer = { x: event.clientX, y: event.clientY };
        if (trackingFrame) return;
        trackingFrame = view.requestAnimationFrame(() => {
            trackingFrame = 0;
            if (!pointer) return;

            for (const mascot of mascots) {
                if (mascot === fieldMascot && doc.activeElement === input) continue;
                const svg = svgFor(mascot);
                if (!svg) continue;
                const rect = svg.getBoundingClientRect();
                if (!rect.width || !rect.height) continue;

                const dx = pointer.x - (rect.left + rect.width / 2);
                const dy = pointer.y - (rect.top + rect.height / 2);
                const distance = Math.hypot(dx, dy);
                const k = Math.min(1, distance / (rect.width * 3));
                const divisor = distance || 1;
                trackEyes(mascot, dx / divisor * 7.6 * k, dy / divisor * 4 * k);
            }
        });
    }, { passive: true });

    const hero = mascots.find(mascot => mascot.dataset.mascotInstance === 'hero');
    const heroSvg = hero && svgFor(hero);
    if (heroSvg) {
        try {
            if (!view.sessionStorage.getItem('mascot_intro')) {
                view.sessionStorage.setItem('mascot_intro', '1');
                const startWave = event => {
                    if (event.target !== heroSvg || event.animationName !== 'mascot-drop-in') return;
                    heroSvg.removeEventListener('animationend', startWave);
                    heroSvg.classList.remove('mascot-drop-in');
                    const finishWave = waveEvent => {
                        if (waveEvent.target !== heroSvg || waveEvent.animationName !== 'mascot-wave') return;
                        heroSvg.classList.remove('mascot-wave');
                        heroSvg.removeEventListener('animationend', finishWave);
                    };
                    heroSvg.addEventListener('animationend', finishWave);
                    heroSvg.classList.add('mascot-wave');
                };
                heroSvg.addEventListener('animationend', startWave);
                heroSvg.classList.add('mascot-drop-in');
            }
        } catch {}
    }
}
