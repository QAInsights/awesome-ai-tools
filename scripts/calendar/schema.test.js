import { describe, expect, test } from 'bun:test';
import { checkUrl, validateDataset } from './schema.js';

const OPTIONS = { year: 2027, today: '2026-12-09' };

function event(overrides = {}) {
  return {
    id: 'sample-event',
    date: '2024-02-21',
    title: 'Sample',
    summary: 'A sample event.',
    entity: 'Sample Lab',
    model: null,
    region: 'Europe',
    category: 'model-release',
    tier: 'standard',
    source_url: 'https://example.com/post',
    source_type: 'official-blog',
    confidence: 'historical',
    last_verified: '2026-12-09',
    ...overrides,
  };
}

function problems(...events) {
  return validateDataset({ data_as_of: '2026-12-09', events }, OPTIONS);
}

describe('validateDataset', () => {
  test('accepts a well-formed event', () => {
    expect(problems(event())).toEqual([]);
  });

  test('rejects a missing source', () => {
    expect(problems(event({ source_url: '' })).join()).toContain('source_url is missing');
  });

  test('rejects invalid dates', () => {
    expect(problems(event({ date: '2024-02-30' })).join()).toContain('valid ISO date');
    expect(problems(event({ date: '21/02/2024' })).join()).toContain('valid ISO date');
  });

  test('rejects duplicate ids', () => {
    expect(problems(event(), event()).join()).toContain('duplicate id');
  });

  test('rejects historical events dated in the future or in the calendar year', () => {
    expect(problems(event({ date: '2026-12-25' })).join()).toContain('dated in the future');
    expect(problems(event({ date: '2027-01-05' })).join()).toContain('must be before 2027');
  });

  test('requires one primary source or two independent sources for stated facts', () => {
    const one = event({ source_type: 'news' });
    expect(problems(one).join()).toContain('one official primary source or two independent');
    const sameHost = { ...one, extra_sources: [{ url: 'https://www.example.com/other', type: 'news' }] };
    expect(problems(sameHost).join()).toContain('two independent');
    const twoHosts = { ...one, extra_sources: [{ url: 'https://example.org/other', type: 'news' }] };
    expect(problems(twoHosts)).toEqual([]);
  });

  test('keeps future events inside the calendar year', () => {
    expect(problems(event({ confidence: 'confirmed', date: '2027-06-01', source_type: 'event-site' }))).toEqual([]);
    expect(problems(event({ confidence: 'expected', date: '2028-06-01' })).join()).toContain('must be dated in 2027');
  });

  test('predictions need attribution and no date', () => {
    const prediction = event({ confidence: 'prediction', date: null, attributed_to: 'Sample Report 2026', source_type: 'report' });
    expect(problems(prediction)).toEqual([]);
    expect(problems({ ...prediction, attributed_to: '' }).join()).toContain('attributed_to');
    expect(problems({ ...prediction, date: '2027-03-01' }).join()).toContain('date must be null');
  });

  test('open-weights events need a license', () => {
    expect(problems(event({ open_weights: true })).join()).toContain('need a license');
  });

  test('allows an optional non-empty location', () => {
    expect(problems(event({ location: 'Montreal, Canada' }))).toEqual([]);
    expect(problems(event({ location: '' })).join()).toContain('location must be a non-empty string');
    expect(problems(event({ location: '   ' })).join()).toContain('location must be a non-empty string');
    expect(problems(event({ location: 42 })).join()).toContain('location must be a non-empty string');
  });

  test('validates the optional organizer URL', () => {
    expect(problems(event({ organizer_url: 'https://example.com' }))).toEqual([]);
    expect(problems(event({ organizer_url: 'not a url' })).join()).toContain('organizer_url must be an http(s) URL');
  });

  test('requires locations for confirmed or announced conferences', () => {
    const conference = event({
      confidence: 'confirmed',
      date: '2027-06-01',
      category: 'conference',
      source_type: 'event-site',
    });
    expect(problems(conference).join()).toContain('conferences need a location');
    expect(problems({ ...conference, location: 'Montreal, Canada' })).toEqual([]);
  });
});

describe('expected events', () => {
  test('may have no date yet, but a date must be in the calendar year', () => {
    expect(problems(event({ confidence: 'expected', date: null }))).toEqual([]);
    expect(problems(event({ confidence: 'expected', date: '2026-12-01' })).join()).toContain('must be dated in 2027');
    expect(problems(event({ confidence: 'confirmed', date: null })).join()).toContain('valid ISO date');
  });
});

describe('checkUrl', () => {
  const respond = (status) => async () => ({ ok: status >= 200 && status < 300, status });

  test('classifies responses', async () => {
    expect((await checkUrl('https://a.test', { fetchImpl: respond(200) })).status).toBe('ok');
    expect((await checkUrl('https://a.test', { fetchImpl: respond(403) })).status).toBe('blocked');
    expect((await checkUrl('https://a.test', { fetchImpl: respond(400) })).status).toBe('blocked');
    expect((await checkUrl('https://a.test', { fetchImpl: respond(404) })).status).toBe('unreachable');
  });

  test('treats network failures as unreachable', async () => {
    const failing = async () => {
      throw new TypeError('fetch failed');
    };
    expect((await checkUrl('https://a.test', { fetchImpl: failing })).status).toBe('unreachable');
  });
});
