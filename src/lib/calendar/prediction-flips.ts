function setFaceHidden(face: HTMLElement, hidden: boolean): void {
    face.toggleAttribute('inert', hidden);
    if (hidden) face.setAttribute('aria-hidden', 'true');
    else face.removeAttribute('aria-hidden');
}

export function initPredictionFlips(root: HTMLElement): void {
    root.querySelectorAll<HTMLElement>('[data-prediction-card]').forEach((card) => {
        if (card.hasAttribute('data-flip-ready')) return;
        const front = card.querySelector<HTMLElement>('[data-flip-front]');
        const back = card.querySelector<HTMLElement>('[data-flip-back]');
        const frontButton = card.querySelector<HTMLButtonElement>('[data-flip-front-button]');
        const backButton = card.querySelector<HTMLButtonElement>('[data-flip-back-button]');
        if (!front || !back || !frontButton || !backButton) return;

        const setFlipped = (flipped: boolean, moveFocus: boolean) => {
            card.toggleAttribute('data-flipped', flipped);
            frontButton.setAttribute('aria-expanded', String(flipped));
            setFaceHidden(front, flipped);
            setFaceHidden(back, !flipped);
            if (moveFocus) (flipped ? backButton : frontButton).focus();
        };

        frontButton.addEventListener('click', () => setFlipped(true, true));
        backButton.addEventListener('click', () => setFlipped(false, true));
        setFlipped(false, false);
        card.setAttribute('data-flip-ready', '');
    });
}
