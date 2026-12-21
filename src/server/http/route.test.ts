import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { notFound } from './errors';
import { route } from './route';

const call = (handler: ReturnType<typeof route>, init?: { method?: string; body?: unknown; params?: object }) =>
  handler(
    new NextRequest('http://localhost/api/test?page=2', {
      method: init?.method ?? 'GET',
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    }),
    { params: Promise.resolve(init?.params ?? {}) },
  );

describe('route()', () => {
  it('parses the query and returns the handler result as JSON', async () => {
    const pageQuery = z.object({ page: z.coerce.number() });
    const handler = route({ query: pageQuery }, ({ query }) => ({ page: query.page }));
    const res = await call(handler);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ page: 2 });
  });

  it('returns 204 when the handler returns nothing', async () => {
    const res = await call(
      route({}, () => undefined),
      { method: 'DELETE' },
    );
    expect(res.status).toBe(204);
  });

  it('turns a Zod error into 400 VALIDATION_ERROR with field issues', async () => {
    const handler = route({ body: z.object({ name: z.string().min(1, 'Give it a name.') }) }, ({ body }) => body);
    const res = await call(handler, { method: 'POST', body: { name: '' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      message: 'Give it a name.',
      code: 'VALIDATION_ERROR',
      issues: [{ path: ['name'], message: 'Give it a name.' }],
    });
  });

  it('maps an HttpError to its status and code', async () => {
    const res = await call(
      route({}, () => {
        throw notFound('Project');
      }),
    );
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'NOT_FOUND', message: 'Project not found.' });
  });

  it('hides unexpected errors behind a 500', async () => {
    const res = await call(
      route({}, () => {
        throw new Error('database password is wrong');
      }),
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ message: 'Something went wrong. Try again.', code: 'INTERNAL' });
  });
});
