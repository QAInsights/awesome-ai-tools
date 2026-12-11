import { describe, expect, test } from 'bun:test';
import { buildOpenApiSpec } from './openapi-spec';
import { API_SCOPES } from './oauth-metadata';
import { DEFAULT_LIMIT, MAX_LIMIT, MAX_OFFSET } from './tool-query';

describe('openapi-spec', () => {
  const spec = buildOpenApiSpec();
  const params = spec.paths['/api/v1/tools'].get.parameters;
  const byName = (name: string) => params.find(p => p.name === name);

  test('is OpenAPI 3.1 and describes /api/v1/tools', () => {
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/api/v1/tools'].get.operationId).toBe('searchTools');
  });

  test('documents every query parameter the route reads', () => {
    expect(params.map(p => p.name).sort()).toEqual(
      ['category', 'limit', 'offset', 'pricing', 'q', 'slug', 'tag'],
    );
  });

  test('limit and offset bounds come from the enforced constants', () => {
    expect(byName('limit')?.schema).toMatchObject({ default: DEFAULT_LIMIT, minimum: 1, maximum: MAX_LIMIT });
    expect(byName('offset')?.schema).toMatchObject({ default: 0, minimum: 0, maximum: MAX_OFFSET });
  });

  test('response schema references defined CatalogTool and ApiError components', () => {
    expect(JSON.stringify(spec)).toContain('#/components/schemas/CatalogTool');
    expect(JSON.stringify(spec)).toContain('#/components/schemas/ApiError');
    expect(spec.components.schemas.CatalogTool.required).toContain('markdownUrl');
    expect(spec.components.schemas.ApiError.required).toEqual(['error', 'code', 'message', 'hint', 'docs']);
  });

  test('declares sessionCookie securityScheme with RFC 9728 scopes and accurate request/response contracts', () => {
    const scheme = spec.components.securitySchemes.sessionCookie;
    expect(scheme.type).toBe('apiKey');
    expect(scheme['x-scopes']).toEqual(API_SCOPES);
    expect(spec.paths['/api/v1/tools'].get.security).toEqual([{}]);
    expect(spec.paths['/api/v1/vote'].post.requestBody.required).toBe(true);
    expect(spec.paths['/api/stacks'].post.requestBody.required).toBe(true);
    expect(spec.paths['/api/favorites/{slug}'].put.responses).toHaveProperty('201');
    expect(spec.paths['/api/favorites/{slug}'].delete.responses).toHaveProperty('204');
    expect(spec.paths['/api/follows/{slug}'].put.responses).toHaveProperty('201');
  });

  test('documents prediction vote reads, writes, errors, and the vote result shape', () => {
    const predictions = spec.paths['/api/v1/predictions'];
    expect(predictions.get.operationId).toBe('getPredictionVotes');
    expect(predictions.get.security).toEqual([{}]);
    expect(predictions.get.responses).toHaveProperty('200');
    expect(predictions.post.operationId).toBe('setPredictionVote');
    expect(predictions.post.requestBody.required).toBe(true);
    expect(predictions.post.responses).toHaveProperty('400');
    expect(predictions.post.responses).toHaveProperty('403');
    expect(predictions.post.responses).toHaveProperty('429');
    expect(spec.components.schemas.PredictionVotes.required).toEqual(['counts', 'mine']);
  });
});
