import { CONFIDENCE_LABEL, type CalendarEvent } from './data';
import {
    canShift,
    eventDayInYear,
    eventsOnDay,
    parseViewState,
    SEARCH_RESULT_LIMIT,
    searchCalendarWithTotal,
    scheduleGroups,
    shiftDate,
    todayInYear,
    viewHref,
    viewTitle,
    weekDays,
    weekPanelDate,
    type CalView,
    type ScheduleEntry,
    type SearchHit,
    type SearchScope,
    type ViewState,
} from './nav';
import { MONTHS } from './tokens';
import { confettiPieces } from './motion';
import { calendarCopy } from './seo';
import { countdown, pickSurprise, swipeDirection, tickParts, yearProgress } from './live';
import { calendarPayload } from './payload';
import { initThemeToggle } from './theme';
import { initPredictionFlips } from './prediction-flips';
import { initCrewMotion } from './crew-motion';

interface FilterState {
    region: string;
    open: 'all' | 'open';
    category: string;
    entity: string;
}

interface SearchOption {
    element: HTMLAnchorElement;
    href: string;
}

interface SearchSession {
    query: string;
    total: number | null;
    scope: SearchScope;
    closed: boolean;
    outcomeSent: boolean;
}

function makeElement<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function appendNodes(parent: Node, ...nodes: Node[]): void {
    for (const node of nodes) parent.appendChild(node);
}

function setText(element: HTMLElement | null, value: string): void {
    if (element) element.textContent = value;
}

function normalise(value: string): string {
    return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function addHighlightedText(parent: HTMLElement, value: string, query: string): void {
    const chars = Array.from(value);
    const indexMap: { start: number; end: number }[] = [];
    let normalized = '';
    let offset = 0;
    for (const char of chars) {
        const folded = normalise(char);
        for (const unit of folded) {
            normalized += unit;
            indexMap.push({ start: offset, end: offset + char.length });
        }
        offset += char.length;
    }

    const terms = normalise(query).split(/\s+/).filter(Boolean);
    const ranges: { start: number; end: number }[] = [];
    for (const term of terms) {
        let index = normalized.indexOf(term);
        while (index !== -1) {
            const start = indexMap[index]?.start;
            const end = indexMap[index + term.length - 1]?.end;
            if (start !== undefined && end !== undefined) ranges.push({ start, end });
            index = normalized.indexOf(term, index + term.length);
        }
    }

    ranges.sort((a, b) => a.start - b.start || a.end - b.end);
    const merged: { start: number; end: number }[] = [];
    for (const range of ranges) {
        const last = merged.at(-1);
        if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
        else merged.push({ ...range });
    }

    let cursor = 0;
    for (const range of merged) {
        if (range.start > cursor) appendNodes(parent, document.createTextNode(value.slice(cursor, range.start)));
        const mark = makeElement('mark');
        mark.textContent = value.slice(range.start, range.end);
        appendNodes(parent, mark);
        cursor = range.end;
    }
    if (cursor < value.length || !merged.length) appendNodes(parent, document.createTextNode(value.slice(cursor)));
}

function shortDate(iso: string): string {
    const [, month, day] = iso.split('-').map(Number);
    return `${MONTHS[month! - 1]!.short} ${day}`;
}

function eventDateLabel(event: CalendarEvent, year: number): string {
    const date = eventDayInYear(event, year);
    if (event.confidence === 'prediction') return '2027 prediction';
    if (!date) return 'Date to be announced';
    if (event.confidence === 'historical' || !event.end_date || event.end_date === event.date) return shortDate(date);
    return event.end_date.slice(5, 7) === date.slice(5, 7)
        ? `${shortDate(date)} to ${Number(event.end_date.slice(8, 10))}`
        : `${shortDate(date)} to ${shortDate(event.end_date)}`;
}

function eventMonth(event: CalendarEvent, year: number): number | null {
    const date = eventDayInYear(event, year);
    if (date) return Number(date.slice(5, 7));
    return event.confidence === 'prediction' ? 12 : null;
}

function createArtTile(month: number | null): HTMLElement {
    const tile = makeElement('span', 'cal-search-art');
    const theme = month ? MONTHS[month - 1] : undefined;
    if (theme) tile.style.setProperty('--search-month', theme.color);
    const label = makeElement('span', undefined, theme ? theme.short.slice(0, 3).toUpperCase() : 'TBA');
    appendNodes(tile, label);
    return tile;
}

function createEventOption(hit: SearchHit, query: string, year: number, id: string): SearchOption | null {
    const event = hit.event;
    if (!event) return null;
    const date = eventDayInYear(event, year);
    const month = eventMonth(event, year);
    const option = makeElement('a', 'cal-search-hit');
    option.id = id;
    option.href = hit.href;
    option.dataset.eventRegion = event.region;
    option.dataset.eventOpen = String(event.open_weights === true);
    option.dataset.eventCategory = event.category;
    option.dataset.eventEntity = calendarCopy(event.entity);
    option.tabIndex = -1;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    appendNodes(option, createArtTile(month));

    const content = makeElement('span', 'cal-search-hit-content');
    const title = makeElement('span', 'cal-search-hit-title');
    addHighlightedText(title, event.title, query);
    appendNodes(content, title);

    const details = makeElement('span', 'cal-search-hit-details');
    const entity = makeElement('span');
    addHighlightedText(entity, event.entity, query);
    appendNodes(details, entity, document.createTextNode(' · '));
    const dateText = makeElement('span', undefined, date ? shortDate(date) : 'Date to be announced');
    appendNodes(details, dateText, document.createTextNode(' · '));
    const region = makeElement('span');
    addHighlightedText(region, event.region, query);
    appendNodes(details, region);
    if (event.open_weights === true) appendNodes(details, document.createTextNode(' · Open weights'));
    appendNodes(content, details);

    if (event.summary) {
        const summary = makeElement('span', 'cal-search-hit-summary');
        addHighlightedText(summary, event.summary, query);
        appendNodes(content, summary);
    }

    appendNodes(option, content);
    const datePill = makeElement('span', 'cal-search-date', eventDateLabel(event, year));
    appendNodes(option, datePill);
    return { element: option, href: hit.href };
}

function createMonthOption(hit: SearchHit, query: string, year: number, id: string): SearchOption | null {
    if (!hit.month) return null;
    const theme = MONTHS[hit.month - 1];
    if (!theme) return null;
    const option = makeElement('a', 'cal-search-hit cal-search-month-hit');
    option.id = id;
    option.href = hit.href;
    option.tabIndex = -1;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    appendNodes(option, createArtTile(hit.month));
    const content = makeElement('span', 'cal-search-hit-content');
    const title = makeElement('span', 'cal-search-hit-title');
    addHighlightedText(title, `${theme.name} ${year}`, query);
    appendNodes(content, title);
    const details = makeElement('span', 'cal-search-hit-details');
    addHighlightedText(details, theme.theme, query);
    appendNodes(content, details);
    appendNodes(option, content);
    const datePill = makeElement('span', 'cal-search-date', `${theme.index + 1} month`);
    appendNodes(option, datePill);
    return { element: option, href: hit.href };
}

function formatWeekday(iso: string, style: 'long' | 'short' = 'long'): string {
    const [year, month, day] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', { weekday: style, timeZone: 'UTC' })
        .format(new Date(Date.UTC(year!, month! - 1, day!)));
}

function formatLongDate(iso: string): string {
    const [year, month, day] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(Date.UTC(year!, month! - 1, day!)));
}

function matchesFilters(event: CalendarEvent, filters: FilterState): boolean {
    return (filters.region === 'all' || event.region === filters.region) &&
        (filters.open === 'all' || event.open_weights === true);
}

function eventDayHref(event: CalendarEvent, iso: string, year: number): string {
    const date = eventDayInYear(event, year) ?? iso;
    return viewHref({ view: 'day', date }, year);
}

function createTodayPill(): HTMLElement {
    return makeElement('span', 'cal-today-pill', 'Today');
}

function createWeekCard(event: CalendarEvent, date: string): HTMLElement {
    const card = makeElement('article', `cal-week-card is-${event.tier}`);
    card.dataset.region = event.region;
    card.dataset.open = String(event.open_weights === true);
    card.dataset.category = event.category;
    card.dataset.entity = calendarCopy(event.entity);
    const title = makeElement('h4');
    const titleLink = makeElement('a', undefined, event.title);
    titleLink.href = event.source_url;
    titleLink.target = '_blank';
    titleLink.rel = 'noopener';
    appendNodes(title, titleLink);
    appendNodes(card, title);
    const summary = makeElement('p', undefined, event.summary);
    appendNodes(card, summary);
    const meta = makeElement('p', 'cal-week-card-meta', `${event.entity} · ${shortDate(date)}`);
    appendNodes(card, meta);
    return card;
}

interface RunningBar {
    event: CalendarEvent;
    from: string;
    to: string;
    startIndex: number;
    endIndex: number;
    lane: number;
}

function runningBars(events: CalendarEvent[], days: string[], filters: FilterState): RunningBar[] {
    const first = days[0]!;
    const last = days.at(-1)!;
    const running = events
        .filter((event) =>
            event.confidence !== 'historical' &&
            event.date !== null &&
            event.date <= last &&
            (event.end_date ?? event.date) >= first &&
            matchesFilters(event, filters),
        )
        .sort((a, b) =>
            a.date!.localeCompare(b.date!) ||
            (b.end_date ?? b.date!).localeCompare(a.end_date ?? a.date!),
        );
    const laneEnds: string[] = [];
    const bars: RunningBar[] = [];
    for (const event of running) {
        const from = event.date! < first ? first : event.date!;
        const eventEnd = event.end_date ?? event.date!;
        const to = eventEnd > last ? last : eventEnd;
        const startIndex = days.indexOf(from);
        const endIndex = days.indexOf(to);
        if (startIndex < 0 || endIndex < 0) continue;
        let lane = laneEnds.findIndex((end) => end < from);
        if (lane < 0) lane = laneEnds.length;
        laneEnds[lane] = to;
        bars.push({ event, from, to, startIndex, endIndex, lane });
    }
    return bars;
}

function createWeekBar(bar: RunningBar, year: number): HTMLAnchorElement {
    const event = bar.event;
    const element = makeElement('a', `cal-week-bar is-${event.confidence}`);
    element.href = eventDayHref(event, bar.from, year);
    element.style.gridColumn = `${bar.startIndex + 1} / ${bar.endIndex + 2}`;
    element.style.gridRow = String(bar.lane + 1);
    element.dataset.region = event.region;
    element.dataset.open = String(event.open_weights === true);
    element.dataset.category = event.category;
    element.dataset.entity = calendarCopy(event.entity);
    element.setAttribute('aria-label', `${event.title}, ${shortDate(bar.from)} to ${shortDate(bar.to)}, ${event.region}`);
    const title = makeElement('span', 'cal-week-bar-title', event.title);
    const region = makeElement('span', 'cal-week-bar-region', event.region);
    appendNodes(element, title, region);
    return element;
}

function createRunningChip(event: CalendarEvent, iso: string, year: number): HTMLAnchorElement {
    const chip = makeElement('a', 'cal-week-chip');
    chip.href = eventDayHref(event, iso, year);
    chip.dataset.region = event.region;
    chip.dataset.open = String(event.open_weights === true);
    chip.dataset.category = event.category;
    chip.dataset.entity = calendarCopy(event.entity);
    chip.textContent = event.title;
    return chip;
}

function createWeekView(
    events: CalendarEvent[],
    state: ViewState,
    today: string,
    pageMonth: number,
    filters: FilterState,
    year: number,
): HTMLElement {
    const days = weekDays(state.date);
    const bars = runningBars(events, days, filters);
    const byDay = days.map((iso) => eventsOnDay(events, iso));
    const week = makeElement('section', 'cal-week');
    week.setAttribute('aria-label', `Week of ${shortDate(days[0]!)}`);

    const header = makeElement('div', 'cal-week-head');
    for (const iso of days) {
        const cell = makeElement('div', `cal-week-heading${Number(iso.slice(5, 7)) === pageMonth ? '' : ' is-outside'}${iso === today ? ' is-today' : ''}`);
        appendNodes(cell, makeElement('span', 'cal-week-dow', formatWeekday(iso, 'short')));
        const number = makeElement('span', 'cal-week-number', String(Number(iso.slice(8, 10))));
        appendNodes(cell, number);
        if (iso === today) appendNodes(cell, createTodayPill());
        appendNodes(header, cell);
    }
    appendNodes(week, header);

    const laneRow = makeElement('div', 'cal-week-lanes');
    laneRow.style.gridTemplateRows = `repeat(${Math.max(1, bars.length ? Math.max(...bars.map(({ lane }) => lane)) + 1 : 1)}, minmax(30px, auto))`;
    for (const bar of bars) appendNodes(laneRow, createWeekBar(bar, year));
    appendNodes(week, laneRow);

    const dayRows = makeElement('div', 'cal-week-days');
    days.forEach((iso, index) => {
        const cellData = byDay[index]!;
        const running = cellData.running.filter((event) => matchesFilters(event, filters));
        const history = cellData.history.filter((event) => matchesFilters(event, filters));
        const cell = makeElement('section', `cal-week-day${Number(iso.slice(5, 7)) === pageMonth ? '' : ' is-outside'}`);
        const heading = makeElement('h3', 'cal-week-day-head cal-sr');
        appendNodes(heading,
            makeElement('span', 'cal-week-day-name', formatWeekday(iso, 'short')),
            makeElement('span', 'cal-week-day-num', String(Number(iso.slice(8, 10)))),
        );
        if (iso === today) appendNodes(heading, createTodayPill());
        appendNodes(cell, heading);

        const chips = makeElement('div', 'cal-week-day-runs');
        for (const event of running) appendNodes(chips, createRunningChip(event, iso, year));
        appendNodes(cell, chips);

        const cards = makeElement('div', 'cal-week-day-cards');
        for (const event of history) appendNodes(cards, createWeekCard(event, iso));
        appendNodes(cell, cards);
        appendNodes(dayRows, cell);
    });
    appendNodes(week, dayRows);
    return week;
}

function createScheduleRow(entry: ScheduleEntry, iso: string, year: number, running: boolean): HTMLLIElement {
    const { event } = entry;
    const row = makeElement('li', `cal-schedule-row${running ? ' is-running' : ' is-history'}`);
    row.dataset.region = event.region;
    row.dataset.open = String(event.open_weights === true);
    row.dataset.category = event.category;
    row.dataset.entity = calendarCopy(event.entity);
    const kicker = running
        ? `${entry.continues ? `Continues to ${shortDate(event.end_date ?? event.date!)}` : eventDateLabel(event, year)} · ${CONFIDENCE_LABEL[event.confidence]}`
        : `On this day in ${event.date!.slice(0, 4)}`;
    appendNodes(row, makeElement('span', 'd', kicker));
    const content = makeElement('span');
    const title = makeElement('a', 't', event.title);
    title.href = event.source_url;
    title.target = '_blank';
    title.rel = 'noopener';
    appendNodes(content, title, makeElement('span', 's', `${event.summary} · ${event.entity} · ${shortDate(iso)}`));
    appendNodes(row, content);
    const source = makeElement('a', 'src', 'Source');
    source.href = event.source_url;
    source.target = '_blank';
    source.rel = 'noopener';
    source.setAttribute('aria-label', `Source for ${event.title}`);
    appendNodes(row, source);
    return row;
}

function createScheduleView(
    events: CalendarEvent[],
    state: ViewState,
    today: string,
    filters: FilterState,
    year: number,
): HTMLElement {
    const schedule = makeElement('section', 'cal-schedule');
    schedule.setAttribute('aria-label', 'Calendar schedule');
    const filteredEvents = events.filter((event) => matchesFilters(event, filters));
    const days = scheduleGroups(filteredEvents, state.date, Number.MAX_SAFE_INTEGER);

    const groupList = makeElement('div', 'cal-schedule-groups');
    appendNodes(schedule, groupList);
    const showMore = makeElement('button', 'cal-schedule-more', 'Show more');
    showMore.type = 'button';
    let rendered = 0;
    const appendNext = () => {
        const next = days.slice(rendered, rendered + 30);
        for (const day of next) {
            const group = makeElement('section', 'cal-schedule-day');
            const heading = makeElement('h3', 'cal-schedule-date', formatLongDate(day.iso));
            if (day.iso === today) appendNodes(heading, createTodayPill());
            appendNodes(group, heading);
            const list = makeElement('ol', 'cal-schedule-list');
            for (const entry of day.running) appendNodes(list, createScheduleRow(entry, day.iso, year, true));
            for (const event of day.history) {
                appendNodes(list, createScheduleRow({ event, continues: false }, day.iso, year, false));
            }
            appendNodes(group, list);
            for (const element of Array.from(group.querySelectorAll<HTMLElement>('[data-category]'))) {
                element.classList.toggle('is-dim', isDimmed(element, filters));
            }
            appendNodes(groupList, group);
        }
        rendered += next.length;
        showMore.hidden = rendered >= days.length;
    };
    appendNext();
    showMore.addEventListener('click', appendNext);
    if (days.length) appendNodes(schedule, showMore);
    else appendNodes(groupList, makeElement('p', 'cal-schedule-empty', 'No entries on record from this date forward.'));
    return schedule;
}

function searchDialog(
    root: HTMLElement,
    year: number,
    initialMonth: number,
): () => void {
    const dialog = root.querySelector<HTMLDialogElement>('[data-calendar-search-dialog]');
    const input = dialog?.querySelector<HTMLInputElement>('[data-calendar-search-input]');
    const entryList = dialog?.querySelector<HTMLElement>('[data-calendar-search-entries]');
    const monthList = dialog?.querySelector<HTMLElement>('[data-calendar-search-months]');
    const monthSection = dialog?.querySelector<HTMLElement>('[data-calendar-search-month-section]');
    const empty = dialog?.querySelector<HTMLElement>('[data-calendar-search-empty]');
    const count = dialog?.querySelector<HTMLElement>('[data-calendar-search-count]');
    if (!dialog || !input || !entryList || !monthList || !monthSection || !empty || !count) return () => {};
    const triggers = Array.from(root.querySelectorAll<HTMLElement>('[data-calendar-search-open]'));

    let scope: SearchScope = 'all';
    let options: SearchOption[] = [];
    let activeIndex = -1;
    let session: SearchSession | null = null;

    const dispatchOutcome = (activeSession: SearchSession, outcome: 'results' | 'no_results' | 'selected') => {
        if (activeSession.outcomeSent) return;
        activeSession.outcomeSent = true;
        document.dispatchEvent(new CustomEvent('calendar:search', { detail: { outcome } }));
    };

    const setActive = (index: number) => {
        activeIndex = options.length ? (index + options.length) % options.length : -1;
        for (const [optionIndex, option] of options.entries()) {
            option.element.setAttribute('aria-selected', String(optionIndex === activeIndex));
        }
        if (activeIndex < 0) input.removeAttribute('aria-activedescendant');
        else {
            const active = options[activeIndex]!.element;
            input.setAttribute('aria-activedescendant', active.id);
            active.scrollIntoView({ block: 'nearest' });
        }
    };

    const render = (events: CalendarEvent[], pageMonth: number) => {
        const query = input.value.trim();
        entryList.replaceChildren();
        monthList.replaceChildren();
        options = [];
        activeIndex = -1;
        input.removeAttribute('aria-activedescendant');
        input.setAttribute('aria-expanded', 'false');
        empty.hidden = true;
        monthSection.hidden = true;
        if (!query) {
            if (session) {
                session.query = '';
                session.total = 0;
                session.scope = scope;
            }
            count.textContent = '';
            return;
        }
        const { hits, total, eventResultsCapped } = searchCalendarWithTotal(events, query, { scope, pageMonth, year });
        if (session) {
            session.query = query;
            session.total = total;
            session.scope = scope;
        }
        let eventIndex = 0;
        let monthIndex = 0;
        for (const hit of hits) {
            const option = hit.kind === 'event'
                ? createEventOption(hit, query, year, `cal-search-event-${eventIndex++}`)
                : createMonthOption(hit, query, year, `cal-search-month-${monthIndex++}`);
            if (!option) continue;
            appendNodes(hit.kind === 'event' ? entryList : monthList, option.element);
            options.push(option);
        }
        const eventCount = hits.filter((hit) => hit.kind === 'event').length;
        const monthCount = hits.filter((hit) => hit.kind === 'month').length;
        monthSection.hidden = monthCount === 0;
        if (eventCount === 0) {
            empty.hidden = false;
            empty.textContent = `No entries match “${query}”.`;
        }
        count.textContent = `${total} ${total === 1 ? 'match' : 'matches'}${
            eventResultsCapped ? ` · Showing first ${SEARCH_RESULT_LIMIT}` : ''
        }`;
        input.setAttribute('aria-expanded', String(options.length > 0));
        setActive(0);
    };

    const getCurrentEvents = () => calendarPayload(year).then(({ events }) => events);
    let pageMonth = initialMonth;
    let updateTimer = 0;
    const toolbar = root.querySelector<HTMLElement>('[data-calendar-toolbar]');
    if (toolbar) pageMonth = Number(toolbar.dataset.pageMonth) || initialMonth;

    const updateResults = () => {
        window.clearTimeout(updateTimer);
        if (session) {
            session.query = input.value.trim();
            session.total = session.query ? null : 0;
            session.scope = scope;
        }
        options = [];
        activeIndex = -1;
        input.removeAttribute('aria-activedescendant');
        input.setAttribute('aria-expanded', 'false');
        count.textContent = '';
        entryList.replaceChildren();
        monthList.replaceChildren();
        monthSection.hidden = true;
        empty.hidden = true;
        updateTimer = window.setTimeout(() => {
            getCurrentEvents()
                .then((events) => {
                    if (dialog.open) render(events, pageMonth);
                })
                .catch(() => {
                    if (!dialog.open) return;
                    entryList.replaceChildren();
                    monthList.replaceChildren();
                    monthSection.hidden = true;
                    empty.hidden = false;
                    empty.textContent = 'Calendar search is unavailable right now.';
                    input.setAttribute('aria-expanded', 'false');
                    count.textContent = '';
                });
        }, 120);
    };

    const open = () => {
        if (!dialog.open) {
            session = { query: input.value.trim(), total: null, scope, closed: false, outcomeSent: false };
            dialog.showModal();
        }
        input.setAttribute('aria-expanded', 'false');
        triggers.forEach((trigger) => trigger.setAttribute('aria-expanded', 'true'));
        input.focus();
        updateResults();
    };

    const closeButton = dialog.querySelector<HTMLButtonElement>('[data-calendar-search-close]');
    closeButton?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
        input.setAttribute('aria-expanded', 'false');
        triggers.forEach((trigger) => trigger.setAttribute('aria-expanded', 'false'));
        const closedSession = session;
        if (!closedSession || !closedSession.query) return;
        closedSession.closed = true;
        if (closedSession.total !== null) {
            dispatchOutcome(closedSession, closedSession.total > 0 ? 'results' : 'no_results');
            return;
        }
        getCurrentEvents()
            .then((events) => {
                const { total } = searchCalendarWithTotal(events, closedSession.query, {
                    scope: closedSession.scope,
                    pageMonth,
                    year,
                });
                closedSession.total = total;
                if (closedSession.closed) {
                    dispatchOutcome(closedSession, total > 0 ? 'results' : 'no_results');
                }
            })
            .catch(() => {});
    });
    const selectSearchResult = (event: Event) => {
        if (!(event.target instanceof Element)) return;
        if (!event.target.closest('a.cal-search-hit')) return;
        if (session?.query) dispatchOutcome(session, 'selected');
    };
    dialog.addEventListener('click', selectSearchResult);
    dialog.addEventListener('auxclick', (event) => {
        if (event.button === 1) selectSearchResult(event);
    });

    if (!('closedBy' in HTMLDialogElement.prototype)) {
        const outside = (event: PointerEvent) => {
            const rect = dialog.getBoundingClientRect();
            return event.clientX < rect.left || event.clientX > rect.right ||
                event.clientY < rect.top || event.clientY > rect.bottom;
        };
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (event) => {
            pressedOutside = outside(event);
        });
        dialog.addEventListener('pointerup', (event) => {
            if (pressedOutside && outside(event)) dialog.close();
            pressedOutside = false;
        });
        dialog.addEventListener('pointercancel', () => {
            pressedOutside = false;
        });
    }

    dialog.querySelectorAll<HTMLButtonElement>('[data-calendar-search-scope]').forEach((button) => {
        button.addEventListener('click', () => {
            scope = button.dataset.calendarSearchScope as SearchScope;
            dialog.querySelectorAll<HTMLButtonElement>('[data-calendar-search-scope]').forEach((other) => {
                other.setAttribute('aria-pressed', String(other === button));
            });
            updateResults();
        });
    });
    input.addEventListener('input', updateResults);
    input.addEventListener('keydown', (event) => {
        if (event.isComposing) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            dialog.close();
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (!options.length) return;
            event.preventDefault();
            setActive(activeIndex + (event.key === 'ArrowDown' ? 1 : -1));
        } else if (event.key === 'Enter' && activeIndex >= 0) {
            event.preventDefault();
            options[activeIndex]!.element.click();
        }
    });

    triggers.forEach((trigger) => {
        trigger.addEventListener('click', open);
        trigger.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !event.repeat && !dialog.open) trigger.blur();
        });
    });

    return open;
}

function installToolbarFocus(root: HTMLElement): void {
    const toolbar = root.querySelector<HTMLElement>('[role="toolbar"][focusgroup]');
    if (!toolbar || 'focusGroup' in HTMLElement.prototype) return;
    const allControls = () => Array.from(toolbar.querySelectorAll<HTMLElement>('a[href], button'));
    const focusables = () =>
        allControls()
            .filter((item) => !item.closest('[hidden]') && item.getClientRects().length > 0);
    const setTabStop = (active: HTMLElement) => {
        for (const item of allControls()) item.tabIndex = item === active ? 0 : -1;
    };
    const first = focusables()[0];
    if (first) setTabStop(first);
    const mobileBreakpoint = window.matchMedia('(width < 680px)');
    mobileBreakpoint.addEventListener('change', () => {
        const visible = focusables();
        const current = allControls().find((item) => item.tabIndex === 0);
        if (visible.length && (!current || !visible.includes(current))) setTabStop(visible[0]!);
    });
    toolbar.addEventListener('focusin', (event) => {
        if (event.target instanceof HTMLElement && focusables().includes(event.target)) setTabStop(event.target);
    });
    toolbar.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const items = focusables();
        if (!items.length) return;
        const currentIndex = Math.max(0, items.indexOf(document.activeElement as HTMLElement));
        const rtl = getComputedStyle(toolbar).direction === 'rtl';
        const nextIndex = event.key === 'Home'
            ? 0
            : event.key === 'End'
                ? items.length - 1
                : (currentIndex + (event.key === 'ArrowRight' ? (rtl ? -1 : 1) : (rtl ? 1 : -1)) + items.length) % items.length;
        event.preventDefault();
        setTabStop(items[nextIndex]!);
        items[nextIndex]!.focus();
    });
}

function markToday(root: HTMLElement, year: number, pageMonth: number, today: string): void {
    for (const day of Array.from(root.querySelectorAll<HTMLElement>('.cal-day[data-day]'))) {
        const iso = `${year}-${String(pageMonth).padStart(2, '0')}-${String(day.dataset.day).padStart(2, '0')}`;
        const isToday = iso === today;
        day.classList.toggle('is-today', isToday);
        const link = day.querySelector<HTMLAnchorElement>('.cal-day-in');
        if (isToday) link?.setAttribute('aria-current', 'date');
        else link?.removeAttribute('aria-current');
    }
    for (const day of Array.from(root.querySelectorAll<HTMLElement>('.cal-mini-month [data-mini-iso]'))) {
        const isToday = day.dataset.miniIso === today;
        day.closest('.cal-mini-day')?.classList.toggle('is-today', isToday);
        if (isToday) day.setAttribute('aria-current', 'date');
        else day.removeAttribute('aria-current');
    }
}

function markYearToday(root: HTMLElement, today: string): void {
    for (const day of Array.from(root.querySelectorAll<HTMLElement>('.cal-year-mini-day[data-iso]'))) {
        const isToday = day.dataset.iso === today;
        day.classList.toggle('is-today', isToday);
        if (isToday) day.setAttribute('aria-current', 'date');
        else day.removeAttribute('aria-current');
    }
}

function isDimmed(element: HTMLElement, filters: FilterState): boolean {
    return (filters.category !== 'all' && element.dataset.category !== filters.category) ||
        (filters.entity !== 'all' && element.dataset.entity !== filters.entity);
}

function applyHighlight(root: HTMLElement, filters: FilterState): void {
    const active = filters.category !== 'all' || filters.entity !== 'all';
    for (const element of Array.from(root.querySelectorAll<HTMLElement>('[data-category]'))) {
        element.classList.toggle('is-dim', active && isDimmed(element, filters));
    }
    if (active) root.dataset.highlight = 'true';
    else delete root.dataset.highlight;
}

function updateFilterStatus(root: HTMLElement, filters: FilterState): void {
    const entries = Array.from(root.querySelectorAll<HTMLElement>('.cal-list li, .cal-prediction-card'));
    const passesRegionOpen = (item: HTMLElement) =>
        (filters.region === 'all' || item.dataset.region === filters.region) &&
        (filters.open === 'all' || item.dataset.open === 'true');
    const visible = entries.filter(passesRegionOpen).length;
    const highlighted = filters.category !== 'all' || filters.entity !== 'all';
    const labels = [
        filters.category !== 'all'
            ? Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-filter="category"]'))
                .find((button) => button.dataset.value === filters.category)?.dataset.label ?? filters.category
            : '',
        filters.entity !== 'all'
            ? Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-filter="entity"]'))
                .find((button) => button.dataset.value === filters.entity)?.dataset.label ?? filters.entity
            : '',
    ].filter(Boolean);
    const parts: string[] = [];
    if (highlighted) {
        const matches = entries.filter((item) =>
            passesRegionOpen(item) &&
            (filters.category === 'all' || item.dataset.category === filters.category) &&
            (filters.entity === 'all' || item.dataset.entity === filters.entity),
        ).length;
        parts.push(`Highlighting ${labels.join(' + ')}: ${matches} of ${entries.length} entries`);
    }
    if ((filters.region !== 'all' || filters.open !== 'all') && visible !== entries.length) {
        parts.push(`Showing ${visible} of ${entries.length} entries.`);
    }
    const status = root.querySelector<HTMLElement>('[data-status]');
    if (status) status.textContent = parts.join(' · ');
    const clear = root.querySelector<HTMLButtonElement>('[data-highlight-clear]');
    if (clear) clear.hidden = !highlighted;
}

function applyMonthFilters(root: HTMLElement, filters: FilterState, maxLanes: number): void {
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-region]'));
    for (const element of items) {
        const hidden = (filters.region !== 'all' && element.dataset.region !== filters.region) ||
            (filters.open === 'open' && element.dataset.open !== 'true');
        element.classList.toggle('is-out', hidden);
    }

    const spots = Array.from(root.querySelectorAll<HTMLElement>('.cal-spot'));
    for (const spot of spots) {
        if (!('originalColor' in spot.dataset)) {
            spot.dataset.originalColor = spot.style.getPropertyValue('--spot');
        }
        if (!('originalPastel' in spot.dataset)) {
            spot.dataset.originalPastel = String(spot.classList.contains('is-pastel'));
        }
        const entries = Array.from(spot.querySelectorAll<HTMLElement>('.cal-entry'));
        const empty = entries.length > 0 && entries.every((entry) => entry.classList.contains('is-out'));
        const message = spot.querySelector<HTMLElement>('.cal-spot-empty');
        if (message) message.hidden = !empty;
        const originalColor = spot.dataset.originalColor;
        if (empty) spot.style.setProperty('--spot', 'var(--cal-surface)');
        else if (originalColor) spot.style.setProperty('--spot', originalColor);
        else spot.style.removeProperty('--spot');
        spot.classList.toggle('is-pastel', !empty && spot.dataset.originalPastel === 'true');
    }

    const days = Array.from(root.querySelectorAll<HTMLElement>('.cal-day'));
    const weeks = new Map<number, HTMLElement[]>();
    for (const day of days) {
        const week = Number(day.dataset.week);
        const weekDaysForRow = weeks.get(week) ?? [];
        weekDaysForRow.push(day);
        weeks.set(week, weekDaysForRow);
    }
    for (const weekDaysForRow of weeks.values()) {
        const lanes = new Set<number>();
        for (const day of weekDaysForRow) {
            for (const strip of Array.from(day.querySelectorAll<HTMLElement>('.cal-strip:not(.is-blank):not(.is-out)'))) {
                const lane = Number(strip.dataset.lane);
                if (Number.isFinite(lane)) lanes.add(lane);
            }
        }
        const hasActiveFilter = filters.region !== 'all' || filters.open !== 'all';
        const visibleLanes = new Set(
            [...lanes]
                .sort((a, b) => a - b)
                .filter((lane) => hasActiveFilter || lane < maxLanes)
                .slice(0, maxLanes),
        );
        for (const day of weekDaysForRow) {
            for (const slot of Array.from(day.querySelectorAll<HTMLElement>('.cal-strip[data-lane]'))) {
                slot.classList.toggle('is-overflow', !visibleLanes.has(Number(slot.dataset.lane)));
            }
        }
    }

    for (const day of days) {
        const cards = Array.from(day.querySelectorAll<HTMLElement>('.cal-card:not(.is-out)'));
        const strips = Array.from(day.querySelectorAll<HTMLElement>('.cal-strip:not(.is-blank):not(.is-out)'));
        const hiddenStrips = strips.filter((strip) => strip.classList.contains('is-overflow')).length;
        const top = cards[0];
        day.classList.toggle('is-hero', top?.classList.contains('is-hero') ?? false);
        day.classList.toggle('is-empty-card', cards.length === 0);
        day.classList.toggle('is-quiet', cards.length === 0 && strips.length === 0);
        if (top) day.style.setProperty('--cell-bg', top.dataset.bg || '#fff');
        const more = day.querySelector<HTMLElement>('[data-more]');
        const extra = Math.max(cards.length - 1, 0) + hiddenStrips;
        if (more) more.textContent = extra > 0 ? `+${extra} more` : '';
    }

    for (const day of Array.from(root.querySelectorAll<HTMLElement>('.cal-mini-day[data-mini-events]'))) {
        const entries = JSON.parse(day.dataset.miniEvents ?? '[]') as {
            kind: 'card' | 'strip';
            region: string;
            open: boolean;
            tier: string;
        }[];
        const visible = entries.filter((entry) =>
            (filters.region === 'all' || entry.region === filters.region) &&
            (filters.open !== 'open' || entry.open),
        );
        const hasEntries = visible.length > 0;
        const topCard = visible.find((entry) => entry.kind === 'card');
        day.classList.toggle('has-entries', hasEntries);
        day.classList.toggle('is-hero', topCard?.tier === 'hero');
        day.classList.toggle('is-empty', !hasEntries);
        const link = day.querySelector<HTMLAnchorElement>('a[data-mini-iso]');
        if (link) {
            link.tabIndex = hasEntries ? 0 : -1;
            if (hasEntries) link.removeAttribute('aria-disabled');
            else link.setAttribute('aria-disabled', 'true');
        }
        const dot = day.querySelector<HTMLElement>('.cal-mini-dot');
        if (dot) dot.hidden = !hasEntries;
    }

    updateFilterStatus(root, filters);
}

const LIST_PREVIEW = 5;

function foldMonthList(root: HTMLElement): void {
    const list = root.querySelector<HTMLElement>('[data-list-fold]');
    const button = list?.querySelector<HTMLButtonElement>('[data-list-more]');
    if (!list || !button) return;
    const expanded = list.dataset.listFold === 'open';
    let shown = 0;
    for (const row of Array.from(list.querySelectorAll<HTMLElement>('ol > li'))) {
        const visible = !row.classList.contains('is-out');
        if (visible && !expanded && shown >= LIST_PREVIEW) row.setAttribute('hidden', 'until-found');
        else row.removeAttribute('hidden');
        if (visible) shown++;
    }
    button.hidden = shown <= LIST_PREVIEW;
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? 'Show fewer' : `Show all ${shown} entries`;
}

function initDisclosures(root: HTMLElement): void {
    const list = root.querySelector<HTMLElement>('[data-list-fold]');
    if (list) {
        list.addEventListener('beforematch', () => {
            list.dataset.listFold = 'open';
            foldMonthList(root);
        });
        list.querySelector<HTMLButtonElement>('[data-list-more]')?.addEventListener('click', (event) => {
            const collapsing = list.dataset.listFold === 'open';
            list.dataset.listFold = collapsing ? '' : 'open';
            foldMonthList(root);
            if (collapsing) (event.currentTarget as HTMLElement).scrollIntoView({ block: 'nearest' });
        });
        foldMonthList(root);
    }
    for (const faq of Array.from(root.querySelectorAll<HTMLElement>('[data-faq]'))) {
        faq.addEventListener('click', (event) => {
            const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-faq-toggle]') : null;
            const answer = button ? document.getElementById(button.getAttribute('aria-controls') ?? '') : null;
            if (!button || !answer) return;
            const opening = button.getAttribute('aria-expanded') !== 'true';
            if (opening) answer.removeAttribute('hidden');
            else answer.setAttribute('hidden', 'until-found');
            button.setAttribute('aria-expanded', String(opening));
        });
        faq.addEventListener('beforematch', (event) => {
            if (!(event.target instanceof HTMLElement) || !event.target.id) return;
            faq.querySelector(`[aria-controls="${CSS.escape(event.target.id)}"]`)?.setAttribute('aria-expanded', 'true');
        });
    }
}

function initCountdowns(root: HTMLElement): void {
    const refresh = () => {
        const now = new Date();
        for (const element of Array.from(root.querySelectorAll<HTMLElement>('[data-countdown]'))) {
            const start = element.dataset.start;
            if (!start) continue;
            const result = countdown(start, element.dataset.end, now);
            element.textContent = result.label;
            element.dataset.state = result.state;
            element.hidden = false;
        }
    };
    if (!root.querySelector('[data-countdown]')) return;
    refresh();
    window.setInterval(refresh, 60_000);
}

function initEventShare(root: HTMLElement): void {
    for (const group of Array.from(root.querySelectorAll<HTMLElement>('[data-share-controls]'))) {
        if (group.dataset.shareInitialized === 'true') continue;
        group.dataset.shareInitialized = 'true';
        const status = group.querySelector<HTMLElement>('[data-share-status]');
        const fallback = group.querySelector<HTMLInputElement>('[data-share-fallback]');
        const shareUrl = (button: HTMLButtonElement): string =>
            new URL(button.dataset.shareUrl || window.location.href, window.location.origin).href;
        const copyLink = async (button: HTMLButtonElement): Promise<void> => {
            const url = shareUrl(button);
            try {
                if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable');
                await navigator.clipboard.writeText(url);
                if (fallback) fallback.hidden = true;
                setText(status, 'Link copied');
            } catch {
                if (!fallback) {
                    setText(status, 'Unable to copy link');
                    return;
                }
                fallback.value = url;
                fallback.hidden = false;
                fallback.focus();
                fallback.select();
                setText(status, 'Select the link and copy it');
            }
        };

        for (const button of Array.from(group.querySelectorAll<HTMLButtonElement>('[data-event-copy]'))) {
            button.addEventListener('click', () => { void copyLink(button); });
        }
        for (const button of Array.from(group.querySelectorAll<HTMLButtonElement>('[data-event-share]'))) {
            button.addEventListener('click', async () => {
                const data = {
                    title: button.dataset.shareTitle || document.title,
                    text: button.dataset.shareText || '',
                    url: shareUrl(button),
                };
                if (typeof navigator.share !== 'function') {
                    await copyLink(button);
                    return;
                }
                try {
                    await navigator.share(data);
                    setText(status, '');
                } catch (error) {
                    if (error instanceof DOMException && error.name === 'AbortError') return;
                    await copyLink(button);
                }
            });
        }
    }
}

export function initCalendarPage(root: HTMLElement): void {
    initThemeToggle(root);
    initPredictionFlips(root);
    initCrewMotion(root);
    initDownloadMenus(root);
    initFeedCopy(root);
    initCountdowns(root);
    initEventShare(root);
    const toolbar = root.querySelector<HTMLElement>('[data-calendar-toolbar]');
    if (!toolbar) return;
    initDisclosures(root);
    const year = Number(toolbar.dataset.year);
    const pageType = toolbar.dataset.pageType === 'year' ? 'year' : 'month';
    let pageMonth = Number(toolbar.dataset.pageMonth);
    const today = todayInYear(year);
    for (const button of Array.from(root.querySelectorAll<HTMLElement>('[data-calendar-today]'))) {
        button.dataset.dateTarget = today;
    }
    if (pageType === 'year') {
        pageMonth = Number(today.slice(5, 7));
        toolbar.dataset.pageMonth = String(pageMonth);
        const dialog = root.querySelector<HTMLElement>('[data-calendar-search-dialog]');
        if (dialog) dialog.dataset.pageMonth = String(pageMonth);
    }
    const monthNav = root.querySelector<HTMLElement>('.cal-months');
    const currentMonth = monthNav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (monthNav && currentMonth) {
        if (monthNav.scrollWidth > monthNav.clientWidth) {
            const navRect = monthNav.getBoundingClientRect();
            const itemRect = currentMonth.getBoundingClientRect();
            if (itemRect.left < navRect.left || itemRect.right > navRect.right) {
                const itemStart = monthNav.scrollLeft + itemRect.left - navRect.left;
                const centered = itemStart - (monthNav.clientWidth - itemRect.width) / 2;
                monthNav.scrollLeft = Math.max(0, Math.min(monthNav.scrollWidth - monthNav.clientWidth, centered));
            }
        }
    }

    const openSearch = searchDialog(root, year, pageMonth);
    installToolbarFocus(root);
    if (pageType === 'year') {
        markYearToday(root, today);
        void import('./year-visuals').then(({ initYearVisuals }) => initYearVisuals(root));
    }

    const filters: FilterState = { region: 'all', open: 'all', category: 'all', entity: 'all' };
    const grid = root.querySelector<HTMLElement>('.cal-grid');
    const maxLanes = Number(grid?.dataset.maxLanes ?? 0);
    let state: ViewState = { view: 'month', date: today };
    let hasMonthState = pageType === 'month';
    const monthHistoryDate = () => {
        const value = (window.history.state as { calendarDate?: unknown } | null)?.calendarDate;
        if (typeof value !== 'string' || Number(value.slice(5, 7)) !== pageMonth) return null;
        return parseViewState(new URLSearchParams({ date: value }).toString(), pageMonth, year, today).date === value
            ? value
            : null;
    };
    const historyStateForDate = (date: string) => {
        const current = window.history.state;
        return {
            ...(current && typeof current === 'object' ? current : {}),
            calendarDate: date,
        };
    };
    const viewRoot = root.querySelector<HTMLElement>('[data-view-root]');
    const spotsRoot = root.querySelector<HTMLElement>('.cal-spots');
    let loadedEvents: CalendarEvent[] | null = null;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hoverAvailable = window.matchMedia('(hover: hover)').matches;
    const refreshYearProgress = (now: Date) => {
        const progressElement = root.querySelector<HTMLElement>('[data-year-progress]');
        const label = progressElement?.querySelector<HTMLElement>('[data-year-progress-label]');
        if (!progressElement || !label) return;
        const progress = yearProgress(year, now);
        progressElement.style.setProperty('--progress', `${progress.percent}%`);
        label.textContent = progress.state === 'before'
            ? `${year} starts in ${progress.daysUntil} days`
            : progress.state === 'during'
                ? `Day ${progress.dayOfYear} of ${progress.totalDays} · ${progress.percent.toFixed(1)}% of ${year} done`
                : `${year} is complete`;
        const marker = progressElement.querySelector<HTMLElement>('[data-progress-marker]');
        if (marker) marker.hidden = progress.state !== 'during';
    };
    const refreshNextUp = (now: Date) => {
        const items = Array.from(root.querySelectorAll<HTMLElement>('[data-next-up] > li'));
        let shown = 0;
        for (const item of items) {
            const start = item.dataset.start;
            if (!start) {
                item.hidden = true;
                continue;
            }
            const result = countdown(start, item.dataset.end, now);
            item.hidden = result.state === 'past' || shown >= 5;
            if (!item.hidden) shown++;
        }
    };
    const refreshNextTicker = (now: Date) => {
        const items = Array.from(root.querySelectorAll<HTMLElement>('[data-next-up] > li'));
        const first = items.find((item) => !item.hidden);
        for (const item of items) {
            const ticker = item.querySelector<HTMLElement>('[data-ticker]');
            if (!ticker) continue;
            ticker.hidden = item !== first;
            if (item !== first) continue;
            const start = item.dataset.start;
            if (!start) continue;
            const result = countdown(start, item.dataset.end, now);
            if (result.state === 'live') {
                ticker.textContent = 'Happening now';
                continue;
            }
            const parts = tickParts(start, now);
            ticker.textContent = parts
                ? `${parts.d}d ${String(parts.h).padStart(2, '0')}h ${String(parts.m).padStart(2, '0')}m ${String(parts.s).padStart(2, '0')}s`
                : '';
        }
    };
    const refreshLiveContent = () => {
        const now = new Date();
        refreshYearProgress(now);
        refreshNextUp(now);
        refreshNextTicker(now);
    };
    refreshLiveContent();
    window.setInterval(refreshLiveContent, 60_000);
    if (root.querySelector('[data-next-up]')) {
        window.setInterval(() => refreshNextTicker(new Date()), 1000);
    }
    if (pageType === 'month') {
        for (const surface of [grid, viewRoot, root.querySelector<HTMLElement>('.cal-spots')]) {
            if (!surface) continue;
            let pointerStart: { id: number; x: number; y: number; time: number } | null = null;
            surface.addEventListener('pointerdown', (event) => {
                if (event.pointerType !== 'touch') return;
                if (event.target instanceof Element && event.target.closest('.cal-chips, .cal-months')) {
                    pointerStart = null;
                    return;
                }
                pointerStart = {
                    id: event.pointerId,
                    x: event.clientX,
                    y: event.clientY,
                    time: window.performance.now(),
                };
            });
            surface.addEventListener('pointerup', (event) => {
                if (!pointerStart || event.pointerType !== 'touch' || pointerStart.id !== event.pointerId) {
                    pointerStart = null;
                    return;
                }
                const direction = swipeDirection(
                    event.clientX - pointerStart.x,
                    event.clientY - pointerStart.y,
                    window.performance.now() - pointerStart.time,
                );
                pointerStart = null;
                if (!direction) return;
                const shift = root.querySelector<HTMLAnchorElement>(`a[data-calendar-shift="${direction}"]`);
                if (!shift || shift.getAttribute('aria-disabled') === 'true') return;
                event.preventDefault();
                shift.click();
            });
            surface.addEventListener('pointercancel', () => { pointerStart = null; });
        }
    }

    const setViewLinks = () => {
        const baseDate = pageType === 'year' ? today : state.date;
        for (const link of Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-calendar-view-link]'))) {
            const view = link.dataset.calendarViewLink as CalView | 'year';
            if (view === 'year') {
                link.href = `/calendar/${year}`;
                if (pageType === 'year') link.setAttribute('aria-current', 'page');
                else link.removeAttribute('aria-current');
                continue;
            }
            const target: ViewState = { view, date: baseDate };
            link.href = viewHref(target, year);
            const active = pageType === 'month' && state.view === view;
            if (active) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        }
    };

    const setToolbar = () => {
        const title = viewTitle(state);
        setText(toolbar.querySelector<HTMLElement>('[data-toolbar-title]'), title.title);
        const sub = toolbar.querySelector<HTMLElement>('[data-toolbar-sub]');
        setText(sub, title.sub ?? '');
        if (sub) sub.hidden = !title.sub;
        for (const arrow of Array.from(toolbar.querySelectorAll<HTMLAnchorElement>('[data-calendar-shift]'))) {
            const dir = Number(arrow.dataset.calendarShift) as -1 | 1;
            const enabled = canShift(state, dir, year);
            const target = { ...state, date: shiftDate(state, dir) };
            const label = state.view === 'day'
                ? ` ${dir < 0 ? 'Previous' : 'Next'} day`
                : state.view === 'month'
                    ? ` ${dir < 0 ? 'Previous' : 'Next'} month`
                    : ` ${dir < 0 ? 'Previous' : 'Next'} week`;
            arrow.href = enabled ? viewHref(target, year) : '#';
            arrow.setAttribute('aria-label', label.trim());
            arrow.title = label.trim();
            arrow.setAttribute('aria-disabled', String(!enabled));
        }
        setViewLinks();
    };

    const setSpotlight = (date: string | null, dayView: boolean) => {
        if (!spotsRoot) return false;
        const selected = date ? spotsRoot.querySelector<HTMLElement>(`#day-${Number(date.slice(8, 10))}`) : null;
        spotsRoot.classList.toggle('is-day-view', dayView);
        for (const spot of Array.from(spotsRoot.querySelectorAll<HTMLElement>('.cal-spot'))) {
            spot.classList.toggle('is-view-day', dayView && spot === selected);
            const pill = spot.querySelector<HTMLElement>('[data-spot-today]');
            if (pill) pill.hidden = !dayView || spot !== selected || date !== today;
        }
        return Boolean(selected);
    };

    const spotlightDates = () => {
        if (!spotsRoot) return [];
        return Array.from(spotsRoot.querySelectorAll<HTMLElement>('.cal-spot')).map((spot) => {
            const day = Number(spot.id.slice(4));
            return `${year}-${String(pageMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        });
    };

    const syncSelectedDay = () => {
        if (pageType !== 'month') return;
        const hashMatch = window.location.hash.match(/^#day-(\d+)$/);
        const hashDay = hashMatch ? Number(hashMatch[1]) : null;
        const stateDay = Number(state.date.slice(8, 10));
        const selectedDay = hashDay && root.querySelector(`.cal-day[data-day="${hashDay}"]`)
            ? hashDay
            : Number(state.date.slice(5, 7)) === pageMonth
                ? stateDay
                : null;
        for (const day of Array.from(root.querySelectorAll<HTMLElement>('.cal-day[data-day]'))) {
            day.classList.toggle('is-selected', Number(day.dataset.day) === selectedDay);
        }
    };

    const syncSpotlightMascots = () => {
        if (!spotsRoot) return;
        for (const spot of Array.from(spotsRoot.querySelectorAll<HTMLElement>('.cal-spot'))) {
            const active = getComputedStyle(spot).display !== 'none';
            for (const mascot of Array.from(spot.querySelectorAll<SVGElement>('[data-wf-motion="hover"]'))) {
                if (active) mascot.dataset.wfActive = 'true';
                else mascot.removeAttribute('data-wf-active');
            }
        }
    };

    const popover = pageType === 'month' && grid ? makeElement('div', 'cal-popover') : null;
    let popoverTimer = 0;
    let visibleStrip: HTMLElement | null = null;
    let pointerMoveFrame = 0;
    let latestPointer: { x: number; y: number } | null = null;
    const cancelPointerMove = () => {
        latestPointer = null;
        if (pointerMoveFrame) window.cancelAnimationFrame(pointerMoveFrame);
        pointerMoveFrame = 0;
    };
    if (popover) {
        popover.setAttribute('aria-hidden', 'true');
        popover.hidden = true;
        grid!.appendChild(popover);
    }

    const hidePopover = () => {
        if (!popover) return;
        cancelPointerMove();
        visibleStrip = null;
        window.clearTimeout(popoverTimer);
        popover.classList.remove('is-visible');
        for (const strip of Array.from(root.querySelectorAll<HTMLElement>('.cal-strip.is-bar.is-linked'))) {
            strip.classList.remove('is-linked');
        }
        if (reducedMotion.matches) popover.hidden = true;
        else popoverTimer = window.setTimeout(() => { popover.hidden = true; }, 160);
    };

    const applyFilters = () => {
        hidePopover();
        applyMonthFilters(root, filters, maxLanes);
        applyHighlight(root, filters);
        foldMonthList(root);
    };

    const resetHighlights = () => {
        filters.category = 'all';
        filters.entity = 'all';
        for (const button of Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-filter="category"], button[data-filter="entity"]'))) {
            button.setAttribute('aria-pressed', String(button.dataset.filter === 'category' && button.dataset.value === 'all'));
            delete button.dataset.wfActive;
            for (const mascot of Array.from(button.querySelectorAll<SVGElement>('[data-wf-motion="hover"]'))) {
                delete mascot.dataset.wfActive;
            }
        }
        applyFilters();
    };

    const showPopover = (strip: HTMLElement) => {
        if (!popover || !grid || state.view !== 'month') return;
        const eventId = strip.dataset.eventId;
        if (!eventId) return;
        if (visibleStrip === strip && !popover.hidden) return;
        visibleStrip = strip;
        window.clearTimeout(popoverTimer);
        for (const segment of Array.from(root.querySelectorAll<HTMLElement>('.cal-strip.is-bar[data-event-id]'))) {
            segment.classList.toggle('is-linked', segment.dataset.eventId === eventId);
        }

        const status = strip.dataset.eventStatus ?? '';
        const range = strip.dataset.eventRange ?? '';
        const title = strip.dataset.eventTitle ?? '';
        const summary = strip.dataset.eventSummary ?? '';
        const entity = strip.dataset.eventEntity ?? '';
        const where = strip.dataset.eventWhere ?? '';
        const start = strip.dataset.eventStart;
        const end = strip.dataset.eventEnd;
        const meta = makeElement('p', 'cal-popover-meta', `${status}${status && range ? ' · ' : ''}${range}`);
        const heading = makeElement('h3', 'cal-popover-title', title);
        const details = makeElement('p', 'cal-popover-summary', summary);
        const attribution = makeElement('p', 'cal-popover-attribution', `${entity}${entity && where ? ' · ' : ''}${where}`);
        const countdownLine = start
            ? makeElement('p', 'cal-popover-countdown', countdown(start, end, new Date()).label)
            : null;
        popover.replaceChildren(...[meta, heading, details, attribution, ...(countdownLine ? [countdownLine] : [])]);
        popover.hidden = false;
        popover.classList.add('is-visible');

        const gridRect = grid.getBoundingClientRect();
        const stripRect = strip.getBoundingClientRect();
        const popoverRect = popover.getBoundingClientRect();
        const left = Math.max(8, Math.min(
            stripRect.left - gridRect.left,
            grid.clientWidth - popoverRect.width - 8,
        ));
        const below = stripRect.bottom - gridRect.top + 8;
        const top = stripRect.bottom + popoverRect.height + 8 > window.innerHeight
            ? stripRect.top - gridRect.top - popoverRect.height - 8
            : below;
        popover.style.left = `${left}px`;
        popover.style.top = `${Math.max(8, top)}px`;
    };

    if (pageType === 'month' && hoverAvailable && grid) {
        const barAtPoint = (x: number, y: number) => {
            const target = document.elementFromPoint(x, y)?.closest<HTMLElement>('.cal-strip.is-bar[data-event-id]');
            if (target && !target.classList.contains('is-out') && grid.contains(target)) return target;
            return Array.from(root.querySelectorAll<HTMLElement>('.cal-strip.is-bar[data-event-id]')).find((strip) => {
                if (strip.classList.contains('is-out')) return false;
                const rect = strip.getBoundingClientRect();
                return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
            }) ?? null;
        };
        for (const strip of Array.from(root.querySelectorAll<HTMLElement>('.cal-strip.is-bar[data-event-id]'))) {
            strip.addEventListener('pointerenter', () => showPopover(strip));
            strip.addEventListener('pointerleave', (event) => {
                const next = barAtPoint(event.clientX, event.clientY);
                if (next) showPopover(next);
                else hidePopover();
            });
        }
        grid.addEventListener('pointermove', (event) => {
            latestPointer = { x: event.clientX, y: event.clientY };
            if (pointerMoveFrame) return;
            pointerMoveFrame = window.requestAnimationFrame(() => {
                pointerMoveFrame = 0;
                const point = latestPointer;
                if (!point || state.view !== 'month' || grid.hidden) return;
                const strip = barAtPoint(point.x, point.y);
                if (strip) showPopover(strip);
                else if (visibleStrip) hidePopover();
            });
        });
        grid.addEventListener('pointerleave', hidePopover);
        window.addEventListener('scroll', hidePopover, true);
        window.addEventListener('resize', hidePopover);
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') hidePopover();
        });
    }

    if (pageType === 'month') {
        for (const link of Array.from(root.querySelectorAll<HTMLElement>('.cal-day-in'))) {
            const syncMascot = () => {
                const active = link.matches(':hover, :focus-within');
                for (const mascot of Array.from(link.querySelectorAll<SVGElement>('[data-wf-motion="hover"]'))) {
                    if (active) mascot.dataset.wfActive = 'true';
                    else mascot.removeAttribute('data-wf-active');
                }
            };
            link.addEventListener('pointerenter', syncMascot);
            link.addEventListener('pointerleave', syncMascot);
            link.addEventListener('focusin', syncMascot);
            link.addEventListener('focusout', syncMascot);
        }
    }

    const isInViewport = (rect: DOMRect) =>
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right > 0 &&
        rect.bottom > 0 &&
        rect.left < window.innerWidth &&
        rect.top < window.innerHeight;

    const burstConfetti = (element: Element, fallback: Element, day: number) => {
        if (reducedMotion.matches) return;
        let rect = element.getBoundingClientRect();
        if (!isInViewport(rect)) {
            rect = fallback.getBoundingClientRect();
            if (!isInViewport(rect)) return;
        }
        const layer = makeElement('div', 'cal-confetti');
        const colors = ['var(--month)', 'var(--month-chip)', 'var(--cal-ink)', 'var(--cal-firefly)'];
        layer.setAttribute('aria-hidden', 'true');
        for (const piece of confettiPieces(18, day)) {
            const span = makeElement('span', 'cal-confetti-piece');
            span.style.left = `${rect.left + rect.width / 2}px`;
            span.style.top = `${rect.top + rect.height / 2}px`;
            span.style.setProperty('--dx', `${piece.dx}px`);
            span.style.setProperty('--dy', `${piece.dy}px`);
            span.style.setProperty('--rot', `${piece.rotate}deg`);
            span.style.setProperty('--delay', `${piece.delay}ms`);
            span.style.setProperty('--confetti-color', colors[piece.color]!);
            layer.appendChild(span);
        }
        document.body.appendChild(layer);
        window.setTimeout(() => layer.remove(), 800);
    };

    const revealSurprise = (day: number) => {
        if (reducedMotion.matches) return;
        const cell = root.querySelector<HTMLElement>(`.cal-day[data-day="${day}"]`);
        const spot = root.querySelector<HTMLElement>(`.cal-spot#day-${day}`);
        if (!cell || !spot) return;
        const animation = spot.animate(
            [{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0deg)' }],
            { duration: 450, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        );
        void animation.finished.then(() => {
            if (!cell.classList.contains('is-hero')) return;
            const mascot = spot.querySelector<HTMLElement>('.cal-spot-mascot');
            burstConfetti(mascot ?? spot, spot, day);
        }, () => {});
    };

    const syncViewVisuals = () => {
        syncSelectedDay();
        syncSpotlightMascots();
        applyHighlight(root, filters);
        if (state.view !== 'month') hidePopover();
    };

    const updateView = (events?: CalendarEvent[]) => {
        if (pageType !== 'month' || !viewRoot || !grid) return;
        if (events) loadedEvents = events;
        root.dataset.currentView = state.view;
        markToday(root, year, pageMonth, today);
        for (const button of Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-filter="region"]'))) {
            button.disabled = state.view === 'month' && button.dataset.monthDisabled === 'true';
        }
        const panelDate = state.view === 'week'
            ? weekPanelDate(weekDays(state.date), state.date, spotlightDates())
            : state.date;
        const dayHasSpot = setSpotlight(panelDate, state.view === 'day' || state.view === 'week');
        if (state.view === 'month') {
            grid.hidden = false;
            viewRoot.hidden = true;
            viewRoot.replaceChildren();
            syncViewVisuals();
            return;
        }
        grid.hidden = true;
        if (state.view === 'day') {
            if (dayHasSpot) {
                viewRoot.hidden = true;
                viewRoot.replaceChildren();
                syncViewVisuals();
                return;
            }
            const quiet = makeElement('p', 'cal-view-quiet', `Nothing on record for ${formatLongDate(state.date)}.`);
            viewRoot.replaceChildren(quiet);
            viewRoot.hidden = false;
            syncViewVisuals();
            return;
        }
        const records = events ?? loadedEvents;
        if (!records) {
            viewRoot.replaceChildren(makeElement('p', 'cal-view-loading', 'Loading calendar entries.'));
            viewRoot.hidden = false;
            calendarPayload(year)
                .then((payload) => {
                    loadedEvents = payload.events;
                    if (state.view === 'week' || state.view === 'schedule') updateView(payload.events);
                })
                .catch(() => {
                    if (state.view === 'week' || state.view === 'schedule') {
                        viewRoot.replaceChildren(makeElement('p', 'cal-view-error', "Couldn't load entries. Try again."));
                    }
                });
            syncViewVisuals();
            return;
        }
        const rendered = state.view === 'week'
            ? createWeekView(records, state, today, pageMonth, filters, year)
            : createScheduleView(records, state, today, filters, year);
        viewRoot.replaceChildren(rendered);
        viewRoot.hidden = false;
        syncViewVisuals();
    };

    const setState = (next: ViewState, replace = false) => {
        state = next;
        const href = viewHref(state, year);
        const url = new URL(href, window.location.origin);
        const nextRouteMonth = Number(state.date.slice(5, 7));
        if (pageType !== 'month' || nextRouteMonth !== pageMonth) {
            window.location.assign(`${url.pathname}${url.search}`);
            return;
        }
        if (hasMonthState && replace) window.history.replaceState(historyStateForDate(state.date), '', `${url.pathname}${url.search}`);
        else if (hasMonthState) window.history.pushState(historyStateForDate(state.date), '', `${url.pathname}${url.search}`);
        hasMonthState = true;
        setToolbar();
        updateView();
    };

    const scrollCalendarDate = (date: string, view: 'day' | 'month') => {
        if (pageType !== 'month' || Number(date.slice(5, 7)) !== pageMonth) return;
        const day = Number(date.slice(8, 10));
        const target = view === 'day'
            ? root.querySelector<HTMLElement>(`#day-${day}`) ?? viewRoot
            : root.querySelector<HTMLElement>(`.cal-day[data-day="${day}"]`);
        target?.scrollIntoView({
            block: 'center',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        });
    };

    const goToToday = () => {
        const view = state.view;
        setState({ ...state, date: today });
        if (view === 'day' || view === 'month') scrollCalendarDate(today, view);
    };

    const selectDayFromHash = (day: number, focus = false) => {
        if (pageType !== 'month') return false;
        if (state.view === 'month') {
            const spot = root.querySelector<HTMLElement>(`#day-${day}`);
            if (!spot) return false;
            const date = `${year}-${String(pageMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            if (state.date !== date) {
                state = { view: 'month', date };
                window.history.replaceState(historyStateForDate(date), '', window.location.href);
                setToolbar();
            }
            return false;
        }
        if (state.view !== 'day' && state.view !== 'week') return false;
        const spot = root.querySelector<HTMLElement>(`#day-${day}`);
        if (!spot) return false;
        const date = `${year}-${String(pageMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        if (state.date !== date) setState({ view: state.view, date });
        spot.scrollIntoView({ block: 'center', behavior: 'auto' });
        if (focus) {
            if (!spot.hasAttribute('tabindex')) spot.setAttribute('tabindex', '-1');
            spot.focus({ preventScroll: true });
        }
        return true;
    };

    const selectHashDay = () => {
        const match = window.location.hash.match(/^#day-(\d+)$/);
        if (match) selectDayFromHash(Number(match[1]));
        syncSelectedDay();
        syncSpotlightMascots();
    };

    if (pageType === 'month') {
        const pageSlug = MONTHS[pageMonth - 1]?.slug;
        state = parseViewState(window.location.search, pageMonth, year, today);
        const stateSlug = MONTHS[Number(state.date.slice(5, 7)) - 1]?.slug;
        if (stateSlug !== pageSlug) {
            const url = new URL(viewHref(state, year), window.location.origin);
            window.location.replace(`${url.pathname}${url.search}`);
            return;
        }
        if (state.view === 'month' && !new URLSearchParams(window.location.search).has('date')) {
            const date = monthHistoryDate();
            if (date) state = { ...state, date };
        }
        window.history.replaceState(historyStateForDate(state.date), '', window.location.href);
        setToolbar();
        updateView();
    } else {
        setViewLinks();
    }

    window.addEventListener('hashchange', selectHashDay);
    selectHashDay();

    for (const button of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-calendar-surprise]'))) {
        button.addEventListener('click', async () => {
            if (button.disabled) return;
            button.disabled = true;
            try {
                let excludeId: string | null = null;
                try {
                    excludeId = window.sessionStorage.getItem('cal-surprise-last');
                } catch {}
                const { events } = await calendarPayload(year);
                const surprise = pickSurprise(events, year, excludeId);
                if (!surprise) return;
                const pickedEvent = events.find((event) => event.id === surprise.id);
                const month = MONTHS[surprise.month - 1];
                if (!month) return;
                const day = String(surprise.day).padStart(2, '0');
                const date = `${year}-${String(surprise.month).padStart(2, '0')}-${day}`;
                try {
                    window.sessionStorage.setItem('cal-surprise-last', surprise.id);
                    window.sessionStorage.setItem('cal-surprise-reveal', '1');
                } catch {}
                if (pageType === 'month' && surprise.month === pageMonth) {
                    if (pickedEvent && !matchesFilters(pickedEvent, filters)) {
                        root.querySelector<HTMLButtonElement>('button[data-filter="region"][data-value="all"]')?.click();
                        root.querySelector<HTMLButtonElement>('button[data-filter="open"][data-value="all"]')?.click();
                    }
                    if (pickedEvent && (
                        filters.category !== 'all' && pickedEvent.category !== filters.category ||
                        filters.entity !== 'all' && calendarCopy(pickedEvent.entity) !== filters.entity
                    )) {
                        resetHighlights();
                    }
                    if (state.view !== 'month') setState({ view: 'month', date });
                    window.location.hash = `#day-${surprise.day}`;
                    selectHashDay();
                    try {
                        window.sessionStorage.removeItem('cal-surprise-reveal');
                    } catch {}
                    revealSurprise(surprise.day);
                } else {
                    window.location.assign(`/calendar/${year}/${month.slug}#day-${surprise.day}`);
                }
            } catch {
                return;
            } finally {
                button.disabled = false;
            }
        });
    }

    let revealOnLoad = false;
    try {
        revealOnLoad = window.sessionStorage.getItem('cal-surprise-reveal') === '1';
        if (revealOnLoad) window.sessionStorage.removeItem('cal-surprise-reveal');
    } catch {}
    if (revealOnLoad && pageType === 'month') {
        const match = window.location.hash.match(/^#day-(\d+)$/);
        if (match) revealSurprise(Number(match[1]));
    }

    const dateControls = root.querySelectorAll<HTMLElement>('[data-calendar-today]');
    dateControls.forEach((button) => {
        button.addEventListener('click', () => {
            if (pageType === 'year') {
                root.querySelector<HTMLElement>(`[data-year-month="${pageMonth}"]`)?.scrollIntoView({ block: 'start' });
                return;
            }
            goToToday();
        });
    });

    root.addEventListener('click', (event) => {
        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) return;
        if (!(event.target instanceof Element)) return;
        const searchHit = event.target.closest<HTMLAnchorElement>('a.cal-search-hit');
        if (searchHit) {
            const target = new URL(searchHit.href, window.location.href);
            const targetPath = target.pathname.replace(/\/+$/, '') || '/';
            const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
            if (targetPath === currentPath) {
                const dialog = root.querySelector<HTMLDialogElement>('[data-calendar-search-dialog]');
                if (pageType === 'month' && target.search) {
                    const next = parseViewState(target.search, pageMonth, year, today);
                    if (Number(next.date.slice(5, 7)) === pageMonth) {
                        event.preventDefault();
                        dialog?.close();
                        const eventRegion = searchHit.dataset.eventRegion;
                        const matchesFilters = (filters.region === 'all' || eventRegion === filters.region) &&
                            (filters.open !== 'open' || searchHit.dataset.eventOpen === 'true') &&
                            (filters.category === 'all' || searchHit.dataset.eventCategory === filters.category) &&
                            (filters.entity === 'all' || searchHit.dataset.eventEntity === filters.entity);
                        if (eventRegion !== undefined && !matchesFilters) {
                            root.querySelector<HTMLButtonElement>('button[data-filter="region"][data-value="all"]')?.click();
                            root.querySelector<HTMLButtonElement>('button[data-filter="open"][data-value="all"]')?.click();
                            resetHighlights();
                        }
                        setState(next);
                        return;
                    }
                }
                dialog?.close();
            }
            return;
        }
        const dayLink = event.target.closest<HTMLAnchorElement>('a[href^="#day-"]');
        const dayMatch = dayLink?.hash.match(/^#day-(\d+)$/);
        if (
            pageType === 'month' &&
            state.view === 'month' &&
            dayLink &&
            dayMatch
        ) {
            const day = Number(dayMatch[1]);
            const cell = root.querySelector<HTMLElement>(`.cal-day[data-day="${day}"]`);
            const spot = root.querySelector<HTMLElement>(`.cal-spot#day-${day}`);
            if (cell && spot) {
                const hero = cell.classList.contains('is-hero');
                const burstAtSpot = () => {
                    const mascot = spot.querySelector<HTMLElement>('.cal-spot-mascot');
                    burstConfetti(mascot ?? spot, spot, day);
                };
                const canExpand = dayLink.matches('a.cal-day-in[href^="#day-"]') &&
                    cell.contains(dayLink) &&
                    !reducedMotion.matches &&
                    window.matchMedia('(min-width: 900px)').matches &&
                    typeof document.startViewTransition === 'function';
                if (canExpand) {
                    event.preventDefault();
                    cell.style.viewTransitionName = 'cal-expand';
                    try {
                        const transition = document.startViewTransition(() => {
                            cell.style.viewTransitionName = '';
                            spot.style.viewTransitionName = 'cal-expand';
                            window.location.hash = dayLink.hash;
                        });
                        const finish = () => {
                            spot.style.viewTransitionName = '';
                            if (hero) burstAtSpot();
                        };
                        void transition.finished.then(finish, finish);
                    } catch {
                        cell.style.viewTransitionName = '';
                        spot.style.viewTransitionName = '';
                        window.location.hash = dayLink.hash;
                        if (hero) burstAtSpot();
                    }
                    return;
                }
                if (hero && !reducedMotion.matches) {
                    window.requestAnimationFrame(() => {
                        window.requestAnimationFrame(burstAtSpot);
                    });
                }
            }
        }
        if (dayMatch && state.view !== 'month' && selectDayFromHash(Number(dayMatch[1]), true)) {
            event.preventDefault();
            return;
        }
        const clearHighlight = event.target.closest<HTMLButtonElement>('[data-highlight-clear]');
        if (clearHighlight) {
            resetHighlights();
            if (state.view === 'week' || state.view === 'schedule') updateView();
            return;
        }
        const filterButton = event.target.closest<HTMLButtonElement>('button[data-filter]');
        if (filterButton) {
            const key = filterButton.dataset.filter;
            if (key === 'region') filters.region = filterButton.dataset.value ?? 'all';
            if (key === 'open') filters.open = (filterButton.dataset.value === 'open' ? 'open' : 'all');
            if (key === 'category') filters.category = filterButton.dataset.value ?? 'all';
            if (key === 'entity') {
                filters.entity = filterButton.getAttribute('aria-pressed') === 'true'
                    ? 'all'
                    : filterButton.dataset.value ?? 'all';
            }
            for (const button of Array.from(root.querySelectorAll<HTMLButtonElement>(`button[data-filter="${key}"]`))) {
                const pressed = key === 'entity'
                    ? filters.entity !== 'all' && button.dataset.value === filters.entity
                    : button === filterButton;
                button.setAttribute('aria-pressed', String(pressed));
                if (key === 'entity') {
                    if (pressed) button.dataset.wfActive = 'true';
                    else delete button.dataset.wfActive;
                    for (const mascot of Array.from(button.querySelectorAll<SVGElement>('[data-wf-motion="hover"]'))) {
                        if (pressed) mascot.dataset.wfActive = 'true';
                        else delete mascot.dataset.wfActive;
                    }
                }
            }
            applyFilters();
            if (state.view === 'week' || state.view === 'schedule') updateView();
            return;
        }

        const shift = event.target.closest<HTMLAnchorElement>('a[data-calendar-shift]');
        if (shift) {
            const dir = Number(shift.dataset.calendarShift) as -1 | 1;
            if (shift.getAttribute('aria-disabled') === 'true') {
                event.preventDefault();
                return;
            }
            const next = { ...state, date: shiftDate(state, dir) };
            if (pageType === 'month' && Number(next.date.slice(5, 7)) === pageMonth) {
                event.preventDefault();
                setState(next);
            }
            return;
        }

        const viewLink = event.target.closest<HTMLAnchorElement>('a[data-calendar-view-link]');
        if (viewLink) {
            const view = viewLink.dataset.calendarViewLink;
            if (view === 'year') return;
            const nextView = view as CalView;
            const nextDate = pageType === 'year' ? today : state.date;
            if (pageType === 'month' && Number(nextDate.slice(5, 7)) === pageMonth) {
                event.preventDefault();
                setState({ view: nextView, date: nextDate });
            }
        }
    });

    window.addEventListener('popstate', () => {
        if (pageType !== 'month') return;
        let next = parseViewState(window.location.search, pageMonth, year, today);
        if (next.view === 'month' && !new URLSearchParams(window.location.search).has('date')) {
            const date = monthHistoryDate();
            if (date) next = { ...next, date };
        }
        if (Number(next.date.slice(5, 7)) !== pageMonth) {
            const url = new URL(viewHref(next, year), window.location.origin);
            window.location.replace(`${url.pathname}${url.search}`);
            return;
        }
        state = next;
        setToolbar();
        updateView();
    });

    if (reducedMotion.matches) root.dataset.entered = '';
    else window.setTimeout(() => { root.dataset.entered = ''; }, 1600);

    document.addEventListener('keydown', (event) => {
        if (event.isComposing) return;
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        if (
            target.matches('input, textarea, select') ||
            target.isContentEditable ||
            target.closest('[contenteditable="true"]') ||
            target.closest('dialog[open]')
        ) return;
        if (root.querySelector('[data-calendar-search-dialog][open]')) return;

        if (
            pageType === 'month' &&
            state.view === 'month' &&
            !event.shiftKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey
        ) {
            const dayLink = target.closest<HTMLAnchorElement>('.cal-grid a.cal-day-in[href^="#day-"]');
            const day = dayLink?.closest<HTMLElement>('.cal-day[data-day]');
            const dayNumber = Number(day?.dataset.day);
            const days = Array.from(root.querySelectorAll<HTMLElement>('.cal-grid .cal-day[data-day]'));
            let targetDay: number | null = null;
            let step = 0;
            if (dayLink && day && Number.isInteger(dayNumber)) {
                if (event.key === 'ArrowLeft') step = -1;
                else if (event.key === 'ArrowRight') step = 1;
                else if (event.key === 'ArrowUp') step = -7;
                else if (event.key === 'ArrowDown') step = 7;
                if (step) targetDay = dayNumber + step;
                else if (event.key === 'Home' || event.key === 'End') {
                    const week = day.dataset.week;
                    const row = days.filter((item) => item.dataset.week === week);
                    const visibleRow = row.filter((item) =>
                        item.querySelector<HTMLAnchorElement>('a.cal-day-in')?.getClientRects().length,
                    );
                    if (visibleRow.length) {
                        targetDay = Number((event.key === 'Home' ? visibleRow[0] : visibleRow.at(-1))?.dataset.day);
                    }
                }
            }
            if (targetDay !== null) {
                let next: HTMLAnchorElement | null = null;
                for (let candidate = targetDay; candidate >= 1 && candidate <= days.length; candidate += step || days.length) {
                    const link = root.querySelector<HTMLAnchorElement>(`.cal-grid .cal-day[data-day="${candidate}"] a.cal-day-in`);
                    if (link?.getClientRects().length) {
                        next = link;
                        break;
                    }
                    if (!step) break;
                }
                if (next && next !== dayLink) {
                    event.preventDefault();
                    next.focus();
                    return;
                }
            }
        }

        const key = event.key.toLowerCase();
        if ((event.ctrlKey || event.metaKey) && !event.altKey && key === 'k') {
            event.preventDefault();
            openSearch();
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === '/' || (event.shiftKey && event.code === 'Slash')) {
            event.preventDefault();
            openSearch();
            return;
        }
        if (event.shiftKey) return;

        if (key === 'y') {
            event.preventDefault();
            if (pageType !== 'year') window.location.assign(`/calendar/${year}`);
            return;
        }
        if (key === 't') {
            event.preventDefault();
            if (pageType === 'year') {
                root.querySelector<HTMLElement>(`[data-year-month="${pageMonth}"]`)?.scrollIntoView({ block: 'start' });
            } else {
                goToToday();
            }
            return;
        }
        if (key === 'd' || key === 'w' || key === 'm') {
            event.preventDefault();
            const view: CalView = key === 'd' ? 'day' : key === 'w' ? 'week' : 'month';
            if (pageType === 'year') window.location.assign(viewHref({ view, date: today }, year));
            else setState({ ...state, view });
            return;
        }
        if (pageType === 'year') return;
        if (key === 'j' || key === 'k') {
            const dir = key === 'j' ? 1 : -1;
            if (!canShift(state, dir, year)) return;
            event.preventDefault();
            const next = { ...state, date: shiftDate(state, dir) };
            const href = viewHref(next, year);
            const url = new URL(href, window.location.origin);
            if (Number(next.date.slice(5, 7)) === pageMonth) setState(next);
            else window.location.assign(`${url.pathname}${url.search}`);
        }
    });

    if (pageType === 'month') {
        applyFilters();
        const topic = new URLSearchParams(window.location.search).get('topic');
        const category = topic
            ? root.querySelector<HTMLButtonElement>(`button[data-filter="category"][data-value="${CSS.escape(topic)}"]`)
            : null;
        if (category && !category.disabled) category.click();
    }
}

function initFeedCopy(root: HTMLElement): void {
    for (const button of Array.from(root.querySelectorAll<HTMLButtonElement>('[data-feed-copy]'))) {
        if (button.dataset.feedCopyInitialized === 'true') continue;
        button.dataset.feedCopyInitialized = 'true';
        const label = button.querySelector<HTMLElement>('[data-feed-copy-label]');
        const originalLabel = label?.textContent ?? 'Copy feed URL';

        button.addEventListener('click', async () => {
            const url = button.dataset.feedCopy;
            if (!url) return;
            try {
                await navigator.clipboard.writeText(url);
                if (label) label.textContent = 'Copied';
                window.setTimeout(() => {
                    if (label) label.textContent = originalLabel;
                }, 2000);
            } catch {
                let fallback = button.nextElementSibling;
                if (!(fallback instanceof HTMLInputElement) || !fallback.matches('[data-feed-copy-fallback]')) {
                    const input = document.createElement('input');
                    input.type = 'text';
                    input.readOnly = true;
                    input.className = 'cal-feed-copy-fallback';
                    input.setAttribute('data-feed-copy-fallback', '');
                    input.setAttribute('aria-label', 'Feed URL, selected for copying');
                    button.insertAdjacentElement('afterend', input);
                    fallback = input;
                }
                const input = fallback as HTMLInputElement;
                input.value = url;
                input.hidden = false;
                input.focus({ preventScroll: true });
                input.select();
            }
        });
    }
}

function initDownloadMenus(root: HTMLElement): void {
    const menus = Array.from(root.querySelectorAll<HTMLDetailsElement>('[data-download-menu]'));
    if (!menus.length || menus.every((menu) => menu.dataset.menuInitialized === 'true')) return;
    const markDownloadTipSeen = (): void => {
        document.documentElement.dataset.downloadTipSeen = '';
        try {
            window.localStorage.setItem('cal-download-tip-seen', '1');
        } catch {}
    };
    for (const menu of menus) {
        if (menu.dataset.menuInitialized === 'true') continue;
        menu.dataset.menuInitialized = 'true';
        menu.addEventListener('toggle', () => {
            if (menu.open) {
                markDownloadTipSeen();
                for (const other of menus) {
                    if (other !== menu) other.open = false;
                }
            }
        });
        for (const link of Array.from(menu.querySelectorAll<HTMLAnchorElement>('a[data-cal-download]'))) {
            link.addEventListener('click', () => { menu.open = false; });
        }
    }
    document.addEventListener('click', (event) => {
        if (!(event.target instanceof Node)) return;
        for (const menu of menus) {
            if (menu.open && !menu.contains(event.target)) menu.open = false;
        }
    });
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        const open = menus.find((menu) => menu.open);
        if (!open) return;
        event.preventDefault();
        for (const menu of menus) menu.open = false;
        open.querySelector<HTMLElement>('summary')?.focus();
    });
    if (window.location.hash === '#downloads') {
        const menu = menus.find((item) => item.id === 'downloads');
        if (menu) {
            menu.open = true;
            requestAnimationFrame(() => menu.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true }));
        }
    }
}
