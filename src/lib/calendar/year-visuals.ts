import { calendarPayload } from './payload';
import { eventsOnDay } from './nav';
import { localIso } from './live';
import { MONTHS } from './tokens';

function observeOnce(element: HTMLElement, className: string): void {
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches || !('IntersectionObserver' in window)) {
        element.classList.add(className);
        return;
    }
    const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        element.classList.add(className);
        observer.disconnect();
    }, { threshold: 0.12 });
    observer.observe(element);
}

function initHeatmap(root: HTMLElement, year: number): void {
    const heatmap = root.querySelector<HTMLElement>('[data-year-heatmap]');
    if (!heatmap) return;
    const cells = Array.from(heatmap.querySelectorAll<HTMLAnchorElement>('.cal-heat-cell'));
    const today = localIso(new Date());
    const initial = today.startsWith(`${year}-`) ? today : `${year}-01-01`;
    for (const cell of cells) {
        const active = cell.dataset.date === initial;
        cell.tabIndex = active ? 0 : -1;
        cell.classList.toggle('is-today', active && today.startsWith(`${year}-`));
    }

    const tooltip = heatmap.querySelector<HTMLElement>('.cal-heat-tooltip');
    if (!tooltip) return;
    let current: HTMLAnchorElement | null = null;
    const hide = () => {
        tooltip.hidden = true;
        tooltip.setAttribute('aria-hidden', 'true');
        current = null;
    };
    const show = async (cell: HTMLAnchorElement) => {
        current = cell;
        const iso = cell.dataset.date ?? '';
        const count = Number(cell.dataset.count ?? 0);
        const date = new Date(`${iso}T00:00:00Z`);
        const weekday = date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
        const month = MONTHS[Number(iso.slice(5, 7)) - 1]?.name ?? '';
        tooltip.replaceChildren();
        const heading = document.createElement('strong');
        heading.textContent = `${weekday}, ${month} ${Number(iso.slice(8, 10))} · ${count} ${count === 1 ? 'entry' : 'entries'}`;
        tooltip.appendChild(heading);
        tooltip.hidden = false;
        tooltip.setAttribute('aria-hidden', 'false');
        const position = () => {
            const rect = cell.getBoundingClientRect();
            const parent = heatmap.getBoundingClientRect();
            const width = tooltip.getBoundingClientRect().width;
            const left = Math.min(
                Math.max(8, rect.left - parent.left),
                Math.max(8, parent.width - width - 8),
            );
            tooltip.style.left = `${left}px`;
            tooltip.style.top = `${rect.bottom - parent.top + 8}px`;
        };
        position();

        try {
            const payload = await calendarPayload(year);
            if (current !== cell) return;
            const { running, history } = eventsOnDay(payload.events, iso);
            const titles = [...history, ...running].slice(0, 3);
            for (const event of titles) {
                const title = document.createElement('span');
                title.textContent = event.title;
                tooltip.appendChild(title);
            }
        } catch {
            if (current !== cell) return;
        }

        if (current === cell) position();
    };

    for (const cell of cells) {
        cell.addEventListener('pointerenter', () => { void show(cell); });
        cell.addEventListener('pointerleave', () => {
            if (document.activeElement !== cell) hide();
        });
        cell.addEventListener('focus', () => { void show(cell); });
        cell.addEventListener('blur', () => { hide(); });
        cell.addEventListener('keydown', (event) => {
            const step = event.key === 'ArrowLeft' ? -7
                : event.key === 'ArrowRight' ? 7
                    : event.key === 'ArrowUp' ? -1
                        : event.key === 'ArrowDown' ? 1
                            : 0;
            if (!step) return;
            event.preventDefault();
            const currentIndex = cells.indexOf(cell);
            const targetIndex = Math.max(0, Math.min(cells.length - 1, currentIndex + step));
            const target = cells[targetIndex];
            if (!target) return;
            cell.tabIndex = -1;
            target.tabIndex = 0;
            target.focus();
        });
    }
}

interface MapPayload {
    pins: {
        city: string;
        region: string;
        entries: { id: string; title: string; entity: string; month: number; day: number; year: number | null; confidence: string }[];
    }[];
}

function initMap(root: HTMLElement): void {
    const map = root.querySelector<HTMLElement>('[data-year-map]');
    if (!map) return;
    const json = map.querySelector<HTMLScriptElement>('[data-map-pins]');
    const buttons = Array.from(map.querySelectorAll<HTMLButtonElement>('.cal-pin'));
    const slider = map.querySelector<HTMLInputElement>('[data-map-slider]');
    const monthOutput = map.querySelector<HTMLOutputElement>('[data-map-month]');
    const play = map.querySelector<HTMLButtonElement>('[data-map-play]');
    const status = map.querySelector<HTMLElement>('[data-map-status]');
    const panel = map.querySelector<HTMLElement>('[data-map-panel]');
    if (!json || !slider || !monthOutput || !play || !status || !panel) return;

    let payload: MapPayload = { pins: [] };
    try {
        payload = JSON.parse(json.textContent ?? '') as MapPayload;
    } catch {
        return;
    }
    const pins = new Map(payload.pins.map((pin) => [pin.city, pin]));
    let month = 0;
    let region = 'all';
    let activeCity: string | null = null;
    let playTimer = 0;

    const closePanel = (restoreFocus = false) => {
        const city = activeCity;
        activeCity = null;
        panel.hidden = true;
        panel.replaceChildren();
        if (restoreFocus && city) buttons.find((button) => button.dataset.city === city)?.focus();
    };
    const renderPanel = () => {
        if (!activeCity) return;
        const pin = pins.get(activeCity);
        if (!pin) return closePanel();
        const entries = pin.entries.filter((entry) => month === 0 || entry.month === month);
        if (!entries.length) return closePanel();
        panel.replaceChildren();
        const heading = document.createElement('h3');
        heading.id = 'cal-map-panel-title';
        heading.textContent = activeCity;
        const list = document.createElement('ul');
        for (const entry of entries) {
            const item = document.createElement('li');
            const link = document.createElement('a');
            const theme = MONTHS[entry.month - 1]!;
            link.href = `/calendar/${root.querySelector<HTMLElement>('[data-calendar-toolbar]')?.dataset.year ?? '2027'}/${theme.slug}#day-${entry.day}`;
            link.textContent = `${theme.short} ${entry.day} · ${entry.title}${entry.year ? ` · ${entry.year}` : ''} · ${entry.entity}`;
            item.appendChild(link);
            list.appendChild(item);
        }
        panel.appendChild(heading);
        panel.appendChild(list);
        panel.hidden = false;
    };
    const update = () => {
        const eligible = buttons.map((button) => {
            const counts = (button.dataset.counts ?? '').split(',').map(Number);
            const count = month === 0 ? counts.reduce((sum, value) => sum + value, 0) : counts[month - 1] ?? 0;
            return { button, count };
        });
        let total = 0;
        let cities = 0;
        for (const { button, count } of eligible) {
            const outsideRegion = region !== 'all' && button.dataset.region !== region;
            const zero = count === 0;
            button.classList.toggle('is-dim', outsideRegion);
            button.classList.toggle('is-zero', zero);
            button.disabled = zero;
            button.setAttribute('aria-hidden', String(zero));
            button.tabIndex = zero ? -1 : 0;
            button.setAttribute('aria-pressed', String(button.dataset.city === activeCity));
            button.style.setProperty('--pin-color', month ? MONTHS[month - 1]!.color : 'var(--cal-ink)');
            button.classList.toggle('is-month-color', Boolean(month));
            button.style.setProperty('--pin-size', `${Math.round(10 + Math.sqrt(count) * 3)}px`);
            const city = button.dataset.city ?? '';
            button.textContent = String(count);
            button.setAttribute('aria-label', `${city}: ${count} ${count === 1 ? 'entry' : 'entries'}`);
            if (!zero && !outsideRegion) {
                total += count;
                cities++;
            }
        }
        monthOutput.textContent = month ? MONTHS[month - 1]!.name : 'All year';
        slider.value = String(month);
        status.textContent = `Showing ${total} entries in ${cities} cities`;
        if (activeCity) renderPanel();
    };
    const stopPlaying = () => {
        if (playTimer) window.clearInterval(playTimer);
        playTimer = 0;
        play.textContent = 'Play';
        play.setAttribute('aria-pressed', 'false');
    };

    slider.addEventListener('input', () => {
        if (playTimer) stopPlaying();
        month = Number(slider.value);
        update();
    });
    for (const button of Array.from(map.querySelectorAll<HTMLButtonElement>('[data-map-regions] [data-region]'))) {
        button.addEventListener('click', () => {
            region = button.dataset.region ?? 'all';
            for (const option of Array.from(map.querySelectorAll<HTMLButtonElement>('[data-map-regions] [data-region]'))) {
                option.setAttribute('aria-pressed', String(option === button));
            }
            update();
        });
    }
    for (const button of buttons) {
        button.addEventListener('click', () => {
            if (activeCity === button.dataset.city) closePanel();
            else activeCity = button.dataset.city ?? null;
            update();
            if (activeCity) panel.scrollIntoView({ block: 'nearest' });
        });
    }
    play.addEventListener('click', () => {
        if (playTimer) return stopPlaying();
        month = 1;
        play.textContent = 'Pause';
        play.setAttribute('aria-pressed', 'true');
        update();
        playTimer = window.setInterval(() => {
            if (month >= 12) {
                month = 0;
                stopPlaying();
            } else {
                month++;
            }
            update();
        }, 1200);
    });
    map.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && activeCity) {
            event.preventDefault();
            closePanel(true);
        }
    });
    update();
}

function initTimeline(root: HTMLElement): void {
    const timeline = root.querySelector<HTMLElement>('[data-timeline]');
    const scroll = timeline?.querySelector<HTMLElement>('[data-timeline-scroll]');
    const scrubber = timeline?.querySelector<HTMLInputElement>('[data-timeline-scrubber]');
    const output = timeline?.querySelector<HTMLOutputElement>('[data-timeline-output]');
    const todayLine = timeline?.querySelector<HTMLElement>('[data-timeline-today]');
    if (!timeline || !scroll || !scrubber || !output || !todayLine) return;
    const years = Array.from(timeline.querySelectorAll<HTMLElement>('[data-tl-year]')).map((item) => ({
        year: Number(item.dataset.tlYear),
        x: Number(item.dataset.x),
        width: Number(item.dataset.width),
    }));
    const width = Number(timeline.dataset.timelineWidth ?? 0);
    const dots = Array.from(timeline.querySelectorAll<HTMLAnchorElement>('.cal-tl-dot'))
        .map((dot, index) => ({ dot, index, x: Number.parseFloat(dot.style.getPropertyValue('--x')) || 0 }))
        .sort((a, b) => a.x - b.x || a.index - b.index)
        .map(({ dot }) => dot);
    const updateControls = () => {
        const max = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
        scrubber.max = String(max);
        scrubber.value = String(Math.min(max, scroll.scrollLeft));
        const labelWidth = Number.parseFloat(getComputedStyle(scroll).getPropertyValue('--tl-label-width')) || 150;
        const center = Math.max(0, Math.min(width, scroll.scrollLeft + scroll.clientWidth / 2 - labelWidth));
        const activeYear = years.find((item) => center < item.x + item.width) ?? years.at(-1);
        output.textContent = String(activeYear?.year ?? 2014);
        if (!dots.includes(document.activeElement as HTMLAnchorElement)) {
            const target = dots.find((dot) =>
                (Number.parseFloat(dot.style.getPropertyValue('--x')) || 0) >= scroll.scrollLeft)
                ?? dots.at(-1);
            if (target) {
                const current = dots.find((dot) => dot.tabIndex === 0);
                if (current && current !== target) current.tabIndex = -1;
                target.tabIndex = 0;
            }
        }
    };
    scrubber.addEventListener('input', () => { scroll.scrollLeft = Number(scrubber.value); });
    scroll.addEventListener('scroll', updateControls, { passive: true });
    window.addEventListener('resize', updateControls);
    updateControls();

    const today = localIso(new Date());
    const year = Number(today.slice(0, 4));
    const yearLayout = years.find((item) => item.year === year);
    if (yearLayout) {
        const month = Number(today.slice(5, 7));
        const day = Number(today.slice(8, 10));
        const dayIndex = Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.UTC(year, 0, 1)) / 86_400_000) + 1;
        const days = new Date(Date.UTC(year, 1, 29)).getUTCDate() === 29 ? 366 : 365;
        const x = yearLayout.x + yearLayout.width * (dayIndex - 0.5) / days;
        todayLine.style.left = `calc(var(--tl-label-width) + ${x}px)`;
        todayLine.hidden = false;
        todayLine.title = `${MONTHS[month - 1]!.name} ${day}, ${year}`;
    }

    scroll.addEventListener('keydown', (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        if (!dots.length) return;
        const currentIndex = dots.indexOf(document.activeElement as HTMLAnchorElement);
        let targetIndex: number;
        if (event.key === 'ArrowRight') targetIndex = Math.min(currentIndex < 0 ? 0 : currentIndex + 1, dots.length - 1);
        else if (event.key === 'ArrowLeft') targetIndex = currentIndex < 0 ? dots.length - 1 : Math.max(0, currentIndex - 1);
        else if (event.key === 'Home') targetIndex = 0;
        else if (event.key === 'End') targetIndex = dots.length - 1;
        else return;
        event.preventDefault();
        const oldDot = dots[currentIndex] ?? dots.find((dot) => dot.tabIndex === 0);
        const target = dots[targetIndex]!;
        if (oldDot && oldDot !== target) oldDot.tabIndex = -1;
        target.tabIndex = 0;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'nearest', inline: 'center' });
    });

    let drag: { x: number; scrollLeft: number; moved: boolean } | null = null;
    let ignoreClick = false;
    scroll.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        drag = { x: event.clientX, scrollLeft: scroll.scrollLeft, moved: false };
    });
    scroll.addEventListener('pointermove', (event) => {
        if (!drag || event.pointerType !== 'mouse' || event.buttons !== 1) return;
        const delta = event.clientX - drag.x;
        if (Math.abs(delta) > 3 && !drag.moved) {
            drag.moved = true;
            scroll.setPointerCapture(event.pointerId);
        }
        if (drag.moved) {
            event.preventDefault();
            scroll.scrollLeft = drag.scrollLeft - delta;
        }
    });
    scroll.addEventListener('pointerup', () => {
        ignoreClick = Boolean(drag?.moved);
        drag = null;
        window.setTimeout(() => { ignoreClick = false; }, 0);
    });
    scroll.addEventListener('pointercancel', () => { drag = null; });
    scroll.addEventListener('click', (event) => {
        if (!ignoreClick) return;
        event.preventDefault();
        event.stopPropagation();
        ignoreClick = false;
    }, true);
    observeOnce(timeline, 'is-in');
}

function initCategoryChart(root: HTMLElement): void {
    const chart = root.querySelector<HTMLElement>('[data-category-chart]');
    if (!chart) return;
    let selected: string | null = null;
    const segments = Array.from(chart.querySelectorAll<HTMLAnchorElement>('[data-chart-segment]'));
    const months = Array.from(chart.querySelectorAll<HTMLElement>('[data-chart-month]'));
    const buttons = Array.from(chart.querySelectorAll<HTMLButtonElement>('[data-chart-category]'));
    const update = () => {
        chart.dataset.category = selected ?? 'all';
        for (const button of buttons) {
            button.setAttribute('aria-pressed', String(button.dataset.chartCategory === selected));
        }
        for (const segment of segments) {
            const matches = !selected || segment.dataset.chartSegment === selected;
            segment.classList.toggle('is-dim', !matches);
        }
        for (const month of months) {
            const output = month.querySelector<HTMLOutputElement>('[data-chart-count]');
            if (!output) continue;
            const segment = selected
                ? month.querySelector<HTMLElement>(`[data-chart-segment="${CSS.escape(selected)}"]`)
                : null;
            output.textContent = selected
                ? segment?.dataset.count ?? '0'
                : output.dataset.total ?? '0';
        }
    };
    for (const button of buttons) {
        button.addEventListener('click', () => {
            selected = selected === button.dataset.chartCategory ? null : button.dataset.chartCategory ?? null;
            update();
        });
    }
    update();
    observeOnce(chart, 'is-in');
}

export function initYearVisuals(root: HTMLElement): void {
    const toolbar = root.querySelector<HTMLElement>('[data-calendar-toolbar]');
    if (toolbar?.dataset.pageType !== 'year') return;
    const year = Number(toolbar.dataset.year);
    initHeatmap(root, year);
    initMap(root);
    initTimeline(root);
    initCategoryChart(root);
}
