import { authAttribution } from './auth-attribution.js';
import { initAuthManager } from './modules/auth-manager.js';

const button = document.querySelector('[data-event-rsvp]');
const count = button?.querySelector('[data-event-rsvp-count]');
const info = document.querySelector('[data-event-rsvp-info]');
const status = info?.querySelector('[data-event-rsvp-status]');

if (button && count && info && status) {
    const endpoint = button.dataset.eventRsvp;
    let going;
    let busy = false;
    let refreshPending = false;
    let expired = false;

    async function request(method) {
        busy = true;
        button.setAttribute('aria-disabled', 'true');
        status.textContent = 'Loading RSVP…';
        try {
            const response = await fetch(endpoint, { method });
            if (response.status === 404) {
                expired = true;
                button.hidden = true;
                info.hidden = true;
                return;
            }
            if (method !== 'GET' && response.status === 401) {
                authAttribution.open('sidebar');
                status.textContent = '';
                return;
            }
            if (!response.ok) throw new Error('RSVP request failed');

            const result = await response.json();
            going = result.going;
            button.setAttribute('aria-pressed', String(going));
            button.classList.toggle('is-dark', going);
            count.textContent = `(${result.count})`;
            count.hidden = false;
            if (method !== 'GET') {
                status.textContent = going ? 'RSVP saved.' : 'RSVP removed.';
            } else {
                status.textContent = '';
            }
        } catch {
            status.textContent = 'RSVP unavailable. Try again.';
        } finally {
            busy = false;
            button.disabled = false;
            button.removeAttribute('aria-disabled');
            if (refreshPending) {
                refreshPending = false;
                refresh();
            }
        }
    }

    function refresh() {
        if (expired) return;
        if (busy) refreshPending = true;
        else void request('GET');
    }

    button.addEventListener('click', () => {
        if (busy || expired) return;
        void request(going === undefined ? 'GET' : going ? 'DELETE' : 'PUT');
    });

    const authManager = initAuthManager({ onStateChange: refresh, modalLauncher: button });
    void authManager.initializeAuth();
}
