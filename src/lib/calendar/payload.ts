import type { CalendarEvent } from './data';

export interface CalendarPayload {
    year: number;
    data_as_of: string;
    events: CalendarEvent[];
}

const payloads = new Map<number, Promise<CalendarPayload>>();

export function calendarPayload(year: number): Promise<CalendarPayload> {
    const cached = payloads.get(year);
    if (cached) return cached;

    const request = fetch(`/calendar/${year}/events.json`, {
        headers: { accept: 'application/json' },
    }).then(async (response) => {
        if (!response.ok) throw new Error(`Calendar data request failed with status ${response.status}`);
        return response.json() as Promise<CalendarPayload>;
    }).catch((error: unknown) => {
        payloads.delete(year);
        throw error;
    });
    payloads.set(year, request);
    return request;
}
