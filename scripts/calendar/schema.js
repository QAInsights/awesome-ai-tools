/**
 * Schema and validation rules for data/calendar/events.json, the single
 * source for the calendar web pages, PDF, JSON, CSV, ICS and share cards.
 */

export const REGIONS = [
  'North America',
  'Europe',
  'China and East Asia',
  'India and South Asia',
  'Middle East',
  'Africa',
  'Latin America',
  'Oceania',
  'Global',
];

export const CATEGORIES = [
  'model-release',
  'chips-compute',
  'agents',
  'evals',
  'dev-tools',
  'multimodal-devices',
  'safety-policy',
  'reasoning',
  'robotics',
  'research',
  'conference',
  'company',
];

export const TIERS = ['hero', 'standard', 'minor'];

/**
 * historical: happened in an earlier year, shown as "on this day".
 * confirmed:  happens in the calendar year, date published by the organiser.
 * announced:  publicly committed for the calendar year, exact date may move.
 * expected:   recurring anchor with no published date yet; always labeled "expected".
 * prediction: a published forecast by a named source; never pinned to a day.
 */
export const CONFIDENCES = ['historical', 'confirmed', 'announced', 'expected', 'prediction'];

export const SOURCE_TYPES = [
  'official-blog',
  'model-card',
  'paper',
  'github-release',
  'event-site',
  'government',
  'press-release',
  'report',
  'news',
];

/** Source types that count as an official primary source on their own. */
export const PRIMARY_SOURCE_TYPES = SOURCE_TYPES.filter((t) => t !== 'news');

export const LIMITS = { title: 48, summary: 100 };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function isHttpUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function host(url) {
  return new URL(url).hostname.replace(/^www\./, '');
}

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Every source of an event: the main one plus any extra_sources. */
export function eventSources(event) {
  const extra = Array.isArray(event.extra_sources) ? event.extra_sources : [];
  return [{ url: event.source_url, type: event.source_type }, ...extra];
}

/**
 * @param {{ data_as_of?: string, events?: object[] }} dataset
 * @param {{ year: number, today?: string }} options
 * @returns {string[]} one message per problem; empty when valid
 */
export function validateDataset(dataset, { year, today = new Date().toISOString().slice(0, 10) }) {
  const errors = [];
  if (!isIsoDate(dataset?.data_as_of)) errors.push('data_as_of must be an ISO date');
  if (!Array.isArray(dataset?.events)) return [...errors, 'events must be an array'];

  const seen = new Set();
  dataset.events.forEach((event, index) => {
    const label = nonEmpty(event?.id) ? event.id : `events[${index}]`;
    const fail = (message) => errors.push(`${label}: ${message}`);

    if (!nonEmpty(event.id) || !ID.test(event.id)) fail('id must be lowercase kebab-case');
    else if (seen.has(event.id)) fail('duplicate id');
    else seen.add(event.id);

    for (const field of ['title', 'summary', 'entity']) {
      if (!nonEmpty(event[field])) fail(`${field} is required`);
    }
    if (nonEmpty(event.title) && event.title.length > LIMITS.title) fail(`title is longer than ${LIMITS.title} characters`);
    if (nonEmpty(event.summary) && event.summary.length > LIMITS.summary) fail(`summary is longer than ${LIMITS.summary} characters`);
    if (event.model != null && !nonEmpty(event.model)) fail('model must be a non-empty string or null');
    if (event.location != null && !nonEmpty(event.location)) fail('location must be a non-empty string when present');
    if ((event.confidence === 'confirmed' || event.confidence === 'announced') && event.category === 'conference' && !nonEmpty(event.location)) {
      fail('confirmed or announced conferences need a location');
    }
    if (event.organizer_url != null && !isHttpUrl(event.organizer_url)) fail('organizer_url must be an http(s) URL when present');

    if (!REGIONS.includes(event.region)) fail(`region must be one of: ${REGIONS.join(', ')}`);
    if (!CATEGORIES.includes(event.category)) fail(`category must be one of: ${CATEGORIES.join(', ')}`);
    if (!TIERS.includes(event.tier)) fail(`tier must be one of: ${TIERS.join(', ')}`);
    if (!CONFIDENCES.includes(event.confidence)) fail(`confidence must be one of: ${CONFIDENCES.join(', ')}`);
    if (event.open_weights != null && typeof event.open_weights !== 'boolean') fail('open_weights must be true, false or null');
    if (event.open_weights === true && !nonEmpty(event.license)) fail('open_weights events need a license');

    if (!isIsoDate(event.last_verified)) fail('last_verified must be an ISO date');
    else if (event.last_verified > today) fail('last_verified is in the future');

    let sourcesOk = true;
    for (const [i, source] of eventSources(event).entries()) {
      const name = i === 0 ? 'source_url' : `extra_sources[${i - 1}].url`;
      if (!isHttpUrl(source?.url)) {
        fail(`${name} is missing or not an http(s) URL`);
        sourcesOk = false;
      }
      if (!SOURCE_TYPES.includes(source?.type)) {
        fail(`${i === 0 ? 'source_type' : `extra_sources[${i - 1}].type`} must be one of: ${SOURCE_TYPES.join(', ')}`);
        sourcesOk = false;
      }
    }

    const { confidence, date } = event;
    if (confidence === 'prediction') {
      if (date != null) fail('predictions are not pinned to a date; date must be null');
      if (!nonEmpty(event.attributed_to)) fail('predictions need attributed_to (who published the forecast)');
      return;
    }

    // An expected event may have no published date yet; it is listed as "date to be announced".
    if (confidence === 'expected' && date == null) return;

    if (!isIsoDate(date)) {
      fail('date must be a valid ISO date (YYYY-MM-DD)');
      return;
    }
    if (event.end_date != null && (!isIsoDate(event.end_date) || event.end_date < date)) {
      fail('end_date must be an ISO date on or after date');
    }

    if (confidence === 'historical') {
      if (date > today) fail('historical event is dated in the future');
      if (Number(date.slice(0, 4)) >= year) fail(`historical event must be before ${year}`);
    } else if (CONFIDENCES.includes(confidence) && Number(date.slice(0, 4)) !== year) {
      fail(`${confidence} event must be dated in ${year}`);
    }

    // historical and confirmed are both stated as fact, so both need
    // one official primary source or two independent ones.
    if (sourcesOk && (confidence === 'historical' || confidence === 'confirmed')) {
      const sources = eventSources(event);
      const hasPrimary = sources.some((s) => PRIMARY_SOURCE_TYPES.includes(s.type));
      const hosts = new Set(sources.map((s) => host(s.url)));
      if (!hasPrimary && hosts.size < 2) fail(`${confidence} needs one official primary source or two independent sources`);
    }
  });

  return errors;
}

/** Count of dated events per region, and of all events per confidence. */
export function coverage(events) {
  const byRegion = Object.fromEntries(REGIONS.map((r) => [r, 0]));
  const byConfidence = Object.fromEntries(CONFIDENCES.map((c) => [c, 0]));
  for (const event of events) {
    if (event.region in byRegion) byRegion[event.region] += 1;
    if (event.confidence in byConfidence) byConfidence[event.confidence] += 1;
  }
  return { byRegion, byConfidence };
}

/**
 * HEAD/GET a URL. 400/401/403/429 mean the host refused an automated client
 * (ai.meta.com answers 400 to any non-navigation request), not that the page
 * is gone, so they are reported as "blocked".
 * @returns {Promise<{ url: string, status: 'ok' | 'blocked' | 'unreachable', detail: string }>}
 */
export async function checkUrl(url, { fetchImpl = fetch, timeoutMs = 20000 } = {}) {
  const headers = {
    'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.9',
  };
  let detail = '';
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetchImpl(url, { method, headers, redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
      detail = `HTTP ${res.status}`;
      if (res.ok) return { url, status: 'ok', detail };
      if ([400, 401, 403, 429].includes(res.status)) return { url, status: 'blocked', detail };
    } catch (error) {
      detail = error?.cause?.code || error?.name || 'fetch failed';
    }
  }
  return { url, status: 'unreachable', detail };
}
