import { localIso } from './live';
import { todayInYear, viewHref, type CalView } from './nav';
import { tabletopTurnTarget } from './tabletop-navigation';
import { createStand } from './tabletop-stand';
import { createSheetMemory } from './tabletop-storage';
import { setupNotes } from './tabletop-notes';
import { curl } from './tabletop-turn';
// Calendar flip by Ranne_Madsen (CC0): https://freesound.org/people/Ranne_Madsen/sounds/459657/
import flipUrl from '../../assets/calendar/single-calendar-flip.mp3?url';

function setupTheme(root: HTMLElement, picker: HTMLElement) {
    const key = 'cal-tabletop-theme';
    const trigger = picker.querySelector('button')!;
    const menu = picker.querySelector<HTMLElement>('[role="menu"]')!;
    const items = Array.from(menu.querySelectorAll('button'));
    let saved: string | null = null;
    try {
        saved = localStorage.getItem(key);
    } catch {
        // Use the default option if browser storage is blocked.
    }
    function apply(item: HTMLButtonElement) {
        const name = item.textContent!.trim();
        root.dataset.theme = item.value;
        trigger.value = item.value;
        trigger.querySelector('span')!.textContent = name;
        trigger.setAttribute('aria-label', `Tabletop theme: ${name}`);
        for (const option of items) option.setAttribute('aria-checked', String(option === item));
    }
    apply(items.find(item => item.value === saved) ?? items[0]!);

    function toggle(open: boolean) {
        menu.hidden = !open;
        trigger.setAttribute('aria-expanded', String(open));
        if (open) items.find(item => item.value === trigger.value)?.focus();
    }
    trigger.onclick = () => toggle(menu.hidden);
    for (const item of items) {
        item.onclick = () => {
            apply(item);
            toggle(false);
            trigger.focus();
            try {
                localStorage.setItem(key, item.value);
            } catch {
                // The new theme still applies to this visit.
            }
        };
    }
    picker.onkeydown = (event) => {
        if (event.key === 'Tab' || event.key === 'Escape') {
            if (menu.hidden) return;
            toggle(false);
            trigger.focus();
            return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        if (menu.hidden) return toggle(true);
        const index = items.findIndex(item => item === event.target);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        if (event.key === 'Home') items[0]?.focus();
        else if (event.key === 'End') items.at(-1)?.focus();
        else items[(index + step + items.length) % items.length]?.focus();
    };
    function dismissOutside(event: Event) {
        if (!menu.hidden && !event.composedPath().includes(picker)) toggle(false);
    }
    menu.onmousedown = (event) => {
        if (event.target === menu) event.preventDefault();
    };
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
}

function setupFlipSound(toggle: HTMLButtonElement) {
    const key = 'cal-tabletop-sound';
    let audio: HTMLAudioElement | undefined;
    function setEnabled(enabled: boolean) {
        toggle.setAttribute('aria-pressed', String(enabled));
        if (enabled) audio ??= new Audio(flipUrl);
        else audio?.pause();
    }
    try {
        setEnabled(localStorage.getItem(key) === 'on');
    } catch {
        // Storage can be unavailable in private browsing.
    }
    toggle.onclick = () => {
        const enabled = toggle.getAttribute('aria-pressed') !== 'true';
        setEnabled(enabled);
        try {
            localStorage.setItem(key, enabled ? 'on' : 'off');
        } catch {
            // The toggle still works for this visit.
        }
    };
    return () => {
        if (!audio || toggle.getAttribute('aria-pressed') !== 'true') return;
        audio.currentTime = 0;
        void audio.play().catch(() => {});
    };
}

export function initTabletop(root: HTMLElement) {
    const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const button = (id: string) => get<HTMLButtonElement>(`#${id}`);
    const template = (id: string) => get<HTMLTemplateElement>(`#${id}`).content;
    const year = Number(root.dataset.year);
    const months = template('months').children;
    const monthPages = Array.from(months, (month) =>
        Array.from(month.querySelectorAll<HTMLButtonElement>('[data-page]'), (date) => Number(date.dataset.page)),
    );
    const days = Array.from(template('details').querySelectorAll('aside'));
    const paper = get('#paper');
    const turn = get('#turn');
    const back = get('#backPrint');
    const dialog = get<HTMLDialogElement>('dialog[aria-labelledby="pickTitle"]');
    const select = dialog.querySelector('select')!;
    const theme = get('.themePicker');
    setupTheme(root, theme);
    const playFlip = setupFlipSound(button('sound'));
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    const dates = days.map((day) => day.dataset.iso!);
    const pageFor = (iso: string) => dates.indexOf(iso) + 1;
    const sheetMemory = createSheetMemory(() => localStorage, year, dates);
    const savedPage = sheetMemory.read();
    let today = pageFor(localIso(new Date()));
    let page = savedPage ?? today;
    let hasSelection = savedPage !== undefined;
    let flip: ReturnType<typeof curl> | undefined;
    let dragging = false;
    const corner = button('corner');
    const notes = setupNotes(root, days, () => go(1));
    const small = matchMedia('(max-width:650px)');
    const angle = () => small.matches ? -3 : page ? -8 : -26;
    const stand = createStand(root, angle(), update);
    const monthIndex = (index = page) => index ? Number(days[index - 1]!.dataset.iso!.slice(5, 7)) - 1 : 0;
    const sameMonth = (a: number, b: number) => a > 0 && b > 0 && monthIndex(a) === monthIndex(b);
    const turnTarget = (direction: -1 | 1) => {
        const iso = days[page - 1]?.dataset.iso;
        return tabletopTurnTarget(monthPages, iso ? monthIndex() : -1, iso ? Number(iso.slice(-2)) : 1, direction);
    };
    function turnPage(direction: -1 | 1) {
        const target = turnTarget(direction);
        if (target !== undefined) go(target);
    }
    back.appendChild(template('year-grid').cloneNode(true));

    function update() {
        const day = days[page - 1];
        const label = day?.dataset.label ?? 'Cover';
        const atLastSheet = turnTarget(1) === undefined;
        button('home').textContent = page ? 'Cover' : `Open ${year}`;
        button('previous').disabled = turnTarget(-1) === undefined;
        button('next').disabled = atLastSheet;
        get('#label').textContent = label;
        const action = stand.back() ? 'Show front' : page ? 'Face forward' : 'Open calendar';
        button('grip').setAttribute('aria-label', `${action}. Shift and left or right arrow rotates.`);
        corner.hidden = stand.absAngle() > 48 || atLastSheet;
        get('#tip').textContent = stand.back() ? 'Drag to rotate' : !motion.matches || corner.hidden
            ? 'Use the arrows to flip · Drag to rotate' : 'Lift the corner to flip · Drag the stand to rotate';
        const titles = Array.from(day?.querySelectorAll('.entry strong') ?? [], el => el.textContent);
        const status = stand.back() ? `${year} year at a glance` : [label, ...titles].join('. ');
        if (get('#status').textContent !== status) get('#status').textContent = status;
    }

    function highlight(container: Element, index = page) {
        if (container !== back) notes.mark(container);
        const selected = container.querySelector<HTMLElement>(`[data-page="${index}"]`);
        selected?.classList.add('on');
        if (selected?.matches('button')) selected.setAttribute('aria-pressed', 'true');
        if (selected?.matches('time')) selected.setAttribute('aria-current', 'true');
    }

    function printSheet(destination: HTMLElement, index: number) {
        const day = days[index - 1];
        if (day) {
            const sheet = months[monthIndex(index)]!.cloneNode(true) as HTMLElement;
            sheet.insertBefore(day.cloneNode(true), sheet.firstChild);
            highlight(sheet, index);
            destination.replaceChildren(sheet);
        } else {
            destination.replaceChildren(template('cover').cloneNode(true));
        }
    }

    function render() {
        const day = days[page - 1];
        printSheet(paper, page);
        // Keep a readable copy outside the scaled 3D transform on phones.
        const readingCopy = get('#reading-copy');
        const entries = day?.querySelector('.entries');
        readingCopy.replaceChildren();
        if (entries) readingCopy.appendChild(entries.cloneNode(true));
        const previous = back.querySelector('.on');
        previous?.classList.remove('on');
        previous?.removeAttribute('aria-current');
        highlight(back);
        const date = (day ?? days[0]!).dataset.iso!;
        for (const link of Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-calendar-view-link]'))) {
            const view = link.dataset.calendarViewLink as CalView | 'year';
            if (view !== 'year') link.href = viewHref({ view, date }, year);
        }
        notes.show(day);
        update();
    }

    function selectPage(target: number, remember: boolean) {
        page = target;
        if (remember) {
            hasSelection = true;
            sheetMemory.save(page);
        }
    }

    function go(target: number, turnPage = true, remember = true) {
        if (dragging || target < 0 || target > days.length) return;
        const previous = page;
        const angled = stand.absAngle() > 48;
        const refocus = paper.contains(document.activeElement);
        selectPage(target, remember);
        if (angled || !page || !previous || (small.matches && stand.absAngle() > 3.1)) stand.face(angle());
        flip?.cancel();
        flip = undefined;
        const pageTurn = turnPage && previous !== page && !angled;
        if (pageTurn) playFlip();
        const turning = pageTurn && motion.matches;
        if (turning) turn.replaceChildren(...Array.from(paper.childNodes));
        render();
        if (turning) {
            flip = curl(paper, turn, target > previous ? 'forward' : 'backward');
            flip.settle(1, () => { flip = undefined; });
        }
        if (refocus) paper.querySelector<HTMLElement>('button.on, .tiles button')?.focus({ preventScroll: true });
    }

    corner.onclick = () => turnPage(1);
    corner.onpointerdown = event => {
        event.stopPropagation();
        if (!event.isPrimary || event.button !== 0 || !motion.matches || flip || dragging) return;
        const next = turnTarget(1);
        if (next === undefined) return;
        const target = next;
        const stage = get('#stage');
        const start = event.clientY;
        const before = page;
        const distance = Math.max(130, paper.getBoundingClientRect().height * 1.1);
        const listeners = new AbortController();
        const options = { signal: listeners.signal };
        let amount = 0;
        function move(e: PointerEvent) {
            if (e.pointerId !== event.pointerId) return;
            const moved = start - e.clientY;
            if (!dragging) {
                if (moved <= 5) return;
                if (before !== page || flip || corner.hidden || !motion.matches || root.querySelector('dialog[open]')) {
                    listeners.abort();
                    return;
                }
                stage.setPointerCapture(e.pointerId);
                dragging = true;
                if (small.matches) stand.face(angle());
                // Preview only on the inert sheet until release.
                printSheet(turn, target);
                flip = curl(paper, turn, 'drag');
            }
            amount = Math.min(.65, Math.max(0, .65 * moved / distance));
            flip?.draw(amount);
        }
        function end(e: PointerEvent) {
            if (e.pointerId !== event.pointerId || (e.type === 'lostpointercapture' && e.target !== stage)) return;
            listeners.abort();
            if (!dragging) return;
            dragging = false;
            const commit = amount > .16 && e.type === 'pointerup' && !root.querySelector('dialog[open]');
            if (commit) {
                selectPage(target, true);
                render();
                playFlip();
                if (page === 1) stand.face(angle());
            }
            flip?.settle(commit ? 1 : 0, () => { flip = undefined; });
        }
        window.addEventListener('pointermove', move, options);
        window.addEventListener('pointerup', end, options);
        window.addEventListener('pointercancel', end, options);
        stage.addEventListener('lostpointercapture', end, options);
    };

    get('#stage').onclick = (event) => {
        if (stand.moved() && event.detail) return;
        const target = event.target instanceof Element && event.target.closest('button');
        if (!target) return;
        if (target === button('grip')) {
            if (stand.absAngle() > 48 || page) stand.face();
            else go(1);
        } else if (target.dataset.step) {
            turnPage(target.dataset.step === '-1' ? -1 : 1);
        } else if (target.dataset.page) {
            const targetPage = Number(target.dataset.page);
            go(targetPage, !sameMonth(page, targetPage));
        }
    };
    button('home').onclick = () => go(page ? 0 : 1);
    button('today').onclick = () => go(pageFor(todayInYear(year)));
    button('previous').onclick = () => turnPage(-1);
    button('next').onclick = () => turnPage(1);
    button('rotateBtn').onclick = () => stand.rotate(-45);
    button('resetBtn').onclick = () => stand.face(angle());

    const nextEvent = () => days.findIndex((day, i) => i >= page && day.hasAttribute('data-start')) + 1;
    function picker(month: number) {
        select.selectedIndex = month;
        button('prevM').disabled = month === 0;
        button('nextM').disabled = month === months.length - 1;
        button('goEvent').disabled = !nextEvent();
        const grid = months[month]!.querySelector('.grid')!.cloneNode(true) as HTMLElement;
        highlight(grid);
        get('#picker').replaceChildren(grid);
    }
    button('jump').onclick = () => {
        picker(monthIndex());
        dialog.showModal();
    };
    select.onchange = () => picker(select.selectedIndex);
    button('prevM').onclick = () => picker(select.selectedIndex - 1);
    button('nextM').onclick = () => picker(select.selectedIndex + 1);
    dialog.onclick = (event) => {
        const target = event.target instanceof Element && event.target.closest('button');
        if (!target) return;
        if (!target.dataset.page && target.id !== 'goCover' && target.id !== 'goEvent') return;
        dialog.close();
        const targetPage = target.id === 'goEvent' ? nextEvent() : Number(target.dataset.page ?? 0);
        go(targetPage, !target.dataset.page || !sameMonth(page, targetPage));
    };

    const full = button('full');
    function focusMode(active: boolean) {
        root.classList.toggle('focus', active);
        full.querySelector('use')!.setAttribute('href', active ? '#collapse' : '#expand');
        full.title = active ? 'Exit full screen' : 'Enter full screen';
        full.setAttribute('aria-label', full.title);
    }
    full.onclick = async () => {
        if (document.fullscreenElement) return document.exitFullscreen();
        if (root.classList.contains('focus')) return focusMode(false);
        try {
            await document.documentElement.requestFullscreen();
        } catch {
            focusMode(true);
        }
    };
    document.addEventListener('fullscreenchange', () => focusMode(!!document.fullscreenElement));
    document.addEventListener('keydown', (event) => {
        if (dragging || event.composedPath().includes(theme) || root.querySelector('dialog[open]') || event.altKey || event.metaKey || event.ctrlKey) return;
        if (event.key === 'Escape' && !document.fullscreenElement) focusMode(false);
        const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
        if (delta) {
            event.preventDefault();
            if (event.shiftKey) stand.rotate(delta * 30);
            else turnPage(delta);
        } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            go(event.key === 'Home' ? 0 : days.length);
        }
    });

    function rollover() {
        const current = pageFor(localIso(new Date()));
        if (current === today || dragging || notes.open()) return;
        today = current;
        if (!hasSelection) go(today, false, false);
        else update();
        if (dialog.open) picker(select.selectedIndex);
    }
    setInterval(rollover, 60_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) rollover(); });
    render();
}
