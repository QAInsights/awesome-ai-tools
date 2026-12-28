import { expect, test } from 'bun:test';
import { initializeTopPickAlert } from './top-pick-alert.js';

function setup({ storage = new Map(), now = () => 1, authenticated = false, source = '/tools/zed/alternatives', placement = 'answer' } = {}) {
    const calls = [], events = [];
    let click, followClick, authChange, intersect;
    const disconnect = { count: 0 };
    const button = {
        addEventListener: (_, handler) => { followClick = handler; },
    };
    const signIn = { hidden: false, dataset: { toolSlug: 'cline', toolName: 'Cline' }, addEventListener: (_, handler) => { click = handler; } };
    const follow = { hidden: true, querySelector: () => button };
    const root = { dataset: { topPickAlert: placement }, querySelector: selector => selector === '[data-top-pick-signin]' ? signIn : follow };
    const alert = initializeTopPickAlert(root, {
        modalReady: Promise.resolve(), now, source,
        storage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
        authManager: { onAuthChange: handler => { authChange = handler; }, isAuthenticated: () => authenticated },
        attribution: { open: (...args) => calls.push(args) },
        track: (...args) => events.push(args),
        Observer: class {
            constructor(callback) { intersect = isIntersecting => callback([{ isIntersecting }]); }
            observe(target) { expect(target).toBe(root); }
            disconnect() { disconnect.count++; }
        },
    });
    return { alert, root, signIn, follow, calls, events, click, followClick, intersect, disconnect, storage, signInUser() { authenticated = true; authChange(); } };
}

test('guest can open sign-in only after their saved vote and explicitly follow after sign-in', async () => {
    const guest = setup();
    expect(guest.root.hidden).toBe(true);
    expect(guest.follow.hidden).toBe(true);
    guest.alert.setVoteCurrent(true);
    await guest.click();
    expect(guest.calls).toEqual([]);
    guest.alert.voteSaved();
    expect(guest.signIn.hidden).toBe(false);
    await guest.click();
    expect(guest.calls).toEqual([['top_pick_alert_cta', 'Cline']]);
    expect(guest.events).toEqual([['top_pick_alert_clicked', { trigger: 'top_pick_alert_cta', subject: 'cline', placement: 'answer' }]]);
    guest.signInUser();
    expect(guest.signIn.hidden).toBe(true);
    expect(guest.follow.hidden).toBe(false);
    expect(guest.root.hidden).toBe(false);
    expect(guest.storage.size).toBe(0);
});

test('continues once after OAuth only on the matching page and before expiry', async () => {
    const guest = setup();
    guest.alert.setVoteCurrent(true);
    guest.alert.voteSaved();
    await guest.click();
    for (const mismatch of [{ source: '/tools/cursor/alternatives' }, { now: () => 600_002 }]) {
        const other = setup({ storage: guest.storage, authenticated: true, ...mismatch });
        expect(other.root.hidden).toBe(true);
    }
    const returned = setup({ storage: guest.storage, authenticated: true });
    expect(returned.signIn.hidden).toBe(true);
    expect(returned.follow.hidden).toBe(false);
    const reloaded = setup({ storage: guest.storage, authenticated: true });
    expect(reloaded.follow.hidden).toBe(true);
});

test('a guest can retry after returning from cancelled OAuth', async () => {
    const guest = setup();
    guest.alert.setVoteCurrent(true);
    guest.alert.voteSaved();
    await guest.click();
    const returned = setup({ storage: guest.storage });
    expect(returned.signIn.hidden).toBe(true);
    returned.alert.setVoteCurrent(true);
    expect(returned.signIn.hidden).toBe(false);
    expect(returned.follow.hidden).toBe(true);
    await returned.click();
    expect(returned.calls).toEqual([['top_pick_alert_cta', 'Cline']]);
});

test('records one in-view impression and the signed-in click for each placement', async () => {
    for (const placement of ['answer', 'row']) {
        const guest = setup({ placement });
        guest.intersect(true);
        expect(guest.events).toEqual([]);
        guest.alert.setVoteCurrent(true);
        guest.alert.voteSaved();
        guest.intersect(false);
        expect(guest.events).toEqual([]);
        guest.intersect(true);
        guest.intersect(true);
        await guest.click();
        guest.signInUser();
        guest.followClick();
        const fields = { trigger: 'top_pick_alert_cta', subject: 'cline', placement };
        expect(guest.events).toEqual([['top_pick_alert_shown', fields], ['top_pick_alert_clicked', fields], ['top_pick_alert_clicked', fields]]);
        expect(guest.disconnect.count).toBe(1);
    }
});
