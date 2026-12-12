const STORAGE_KEY = 'cal-crew-motion';

export function initCrewMotion(root: HTMLElement): void {
    const button = root.querySelector<HTMLButtonElement>('[data-crew-motion]');
    const wall = root.querySelector<HTMLElement>('[data-crew-wall]');
    if (!button || !wall || button.dataset.crewMotionInitialized === 'true') return;
    button.dataset.crewMotionInitialized = 'true';

    const isPaused = (): boolean => wall.hasAttribute('data-crew-paused');
    const updateButton = (): void => {
        const paused = isPaused();
        button.textContent = paused ? 'Play' : 'Pause';
        button.setAttribute('aria-label', paused ? 'Play mascot motion' : 'Pause mascot motion');
    };

    try {
        if (window.localStorage.getItem(STORAGE_KEY) === 'paused') {
            wall.setAttribute('data-crew-paused', '');
        }
    } catch {}

    updateButton();
    button.hidden = false;
    button.addEventListener('click', () => {
        if (isPaused()) {
            wall.removeAttribute('data-crew-paused');
            try {
                window.localStorage.removeItem(STORAGE_KEY);
            } catch {}
        } else {
            wall.setAttribute('data-crew-paused', '');
            try {
                window.localStorage.setItem(STORAGE_KEY, 'paused');
            } catch {}
        }
        updateButton();
    });
}
