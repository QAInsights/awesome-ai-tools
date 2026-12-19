import { expect, test } from 'bun:test';
import { initializeTopPickAlert } from './top-pick-alert.js';

function setup({ storage = new Map(), now = () => 1, authenticated = false, source = 'zed' } = {}) {
    const calls = [];
    let click, authChange;
    const signIn = { hidden: true, dataset: { toolSlug: 'cline', toolName: 'Cline' }, addEventListener: (_, handler) => { click = handler; } };
    const follow = { hidden: true };
    const root = { hidden: true, querySelector: selector => selector === '[data-top-pick-signin]' ? signIn : follow };
    const alert = initializeTopPickAlert(root, source, {
        modalReady: Promise.resolve(), now,
        storage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
        authManager: { onAuthChange: handler => { authChange = handler; }, isAuthenticated: () => authenticated },
        attribution: { open: (...args) => calls.push(args) },
        track() {},
    });
    return { signIn, follow, alert, calls, click, storage, signInUser() { authenticated = true; authChange(); } };
}

test('explicit sign-in click opens the modal and exposes a manual follow action after sign-in', async () => {
    const guest = setup();
    guest.alert.setVoteCurrent(true);
    await guest.alert.voteSaved();
    expect(guest.signIn.hidden).toBe(false);
    expect(guest.follow.hidden).toBe(true);
    await guest.click();
    expect(guest.calls).toEqual([['top_pick_alert', 'Cline']]);
    guest.signInUser();
    expect(guest.signIn.hidden).toBe(true);
    expect(guest.follow.hidden).toBe(false);
    expect(guest.storage.size).toBe(0);
});

test('continues once after OAuth only on the matching page and before expiry', async () => {
    const guest = setup();
    guest.alert.setVoteCurrent(true);
    await guest.alert.voteSaved();
    await guest.click();
    for (const mismatch of [{ source: 'cursor' }, { now: () => 600_002 }]) {
        const other = setup({ storage: guest.storage, authenticated: true, ...mismatch });
        await Promise.resolve();
        expect(other.follow.hidden).toBe(true);
    }
    const returned = setup({ storage: guest.storage, authenticated: true });
    await Promise.resolve();
    expect(returned.signIn.hidden).toBe(true);
    expect(returned.follow.hidden).toBe(false);
    const reloaded = setup({ storage: guest.storage, authenticated: true });
    await Promise.resolve();
    expect(reloaded.follow.hidden).toBe(true);
});

test('a guest returning from cancelled OAuth can retry only while the saved vote is current', async () => {
    const guest = setup();
    guest.alert.setVoteCurrent(true);
    await guest.alert.voteSaved();
    await guest.click();
    expect(guest.signIn.hidden).toBe(false);

    const returned = setup({ storage: guest.storage });
    await Promise.resolve();
    expect(returned.signIn.hidden).toBe(true);
    returned.alert.setVoteCurrent(true);
    expect(returned.signIn.hidden).toBe(false);
    expect(returned.follow.hidden).toBe(true);
    await returned.click();
    expect(returned.calls).toEqual([['top_pick_alert', 'Cline']]);
    returned.alert.setVoteCurrent(false);
    expect(returned.signIn.hidden).toBe(true);
});
