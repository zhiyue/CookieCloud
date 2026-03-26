import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { describe, it, expect } from 'vitest';
import app from './index';

describe('CookieCloud Worker', () => {
  it('GET / returns hello', async () => {
    const res = await app.fetch(new Request('http://localhost/'), env);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('Hello World!');
  });

  it('GET /health returns OK', async () => {
    const res = await app.fetch(new Request('http://localhost/health'), env);
    expect(res.status).toBe(200);
    const json = await res.json() as { status: string };
    expect(json.status).toBe('OK');
  });
});

describe('update and get', () => {
  it('POST /update stores data and GET /get/:uuid retrieves it', async () => {
    const uuid = 'test-uuid-123';
    const encrypted = 'encrypted-data-abc';

    // Update
    const updateRes = await app.fetch(
      new Request('http://localhost/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uuid, encrypted }),
      }),
      env
    );
    expect(updateRes.status).toBe(200);
    const updateJson = await updateRes.json() as { action: string };
    expect(updateJson.action).toBe('done');

    // Get
    const getRes = await app.fetch(
      new Request(`http://localhost/get/${uuid}`),
      env
    );
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json() as { encrypted: string; crypto_type: string };
    expect(getJson.encrypted).toBe(encrypted);
    expect(getJson.crypto_type).toBe('legacy');
  });

  it('POST /update returns 400 when missing fields', async () => {
    const res = await app.fetch(
      new Request('http://localhost/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uuid: 'only-uuid' }),
      }),
      env
    );
    expect(res.status).toBe(400);
  });

  it('GET /get/:uuid returns 404 for unknown uuid', async () => {
    const res = await app.fetch(
      new Request('http://localhost/get/nonexistent'),
      env
    );
    expect(res.status).toBe(404);
  });
});
