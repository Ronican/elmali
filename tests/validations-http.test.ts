import { expect, it } from 'vitest';
import { registration, validationHttpFixture } from './validations-fixture.ts';
it('registers an authenticated runtime via the existing local-session guard', async () => {
  const f = await validationHttpFixture();
  try {
    const response = await f.app.inject({ method: 'POST', url: '/api/runtimes', headers: f.headers, payload: registration });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ runtimeEpoch: 1, engineVersion: 'engine', sampleManifestVersion: 'samples' });
  } finally { await f.close(); }
});
