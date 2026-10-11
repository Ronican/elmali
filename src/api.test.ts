import { expect, test } from 'vitest';
import { createApi } from './api';

test('local mutations establish session first and send same-origin credentials and CSRF', async () => {
  const requests: { path: string; options: RequestInit }[] = [];
  const api = createApi(async (input, options = {}) => {
    requests.push({ path: String(input), options });
    return Response.json(String(input) === '/api/session' ? { csrfToken: 'fixture-csrf' } : { id: 'created' });
  });
  const result = await api.create({ name: 'Seans', commandId: 'create-1' });
  expect(result).toMatchObject({ id: 'created' });
  expect(requests.map(item => item.path)).toEqual(['/api/session', '/api/projects']);
  expect(requests[1].options).toMatchObject({ credentials: 'same-origin', method: 'POST', headers: { 'X-CSRF-Token': 'fixture-csrf' } });
});

test('expired local session renews once while preserving mutation command identity and payload', async () => {
  let sessions = 0;
  const attempts: RequestInit[] = [];
  const api = createApi(async (input, options = {}) => {
    if (input === '/api/session') return Response.json({ csrfToken: `fixture-${++sessions}` });
    attempts.push({ ...options });
    return attempts.length === 1 ? Response.json({}, { status: 401 }) : Response.json({ code: 'local', version: 1 });
  });
  const result = await api.write('project', { commandId: 'same-command', code: 'local', expectedVersion: 0 });
  expect(result).toMatchObject({ code: 'local', version: 1 });
  expect(sessions).toBe(2);
  expect(attempts[0].body).toBe(attempts[1].body);
  expect(attempts[1].headers).toMatchObject({ 'X-CSRF-Token': 'fixture-2' });
});

test('network errors remain retryable to the caller with a Turkish message', async () => {
  let available = false;
  const api = createApi(async input => {
    if (!available) throw new TypeError('Failed to fetch');
    return Response.json(input === '/api/session' ? { csrfToken: 'fixture' } : []);
  });
  await expect(api.list()).rejects.toMatchObject({ status: 0, message: expect.stringContaining('Sunucuya ulaşılamadı') });
  available = true;
  await expect(api.list()).resolves.toEqual([]);
});
