const { createApp } = require('../src/app');

describe('TraceMain Express API Server', () => {
  let server;
  let baseUrl;

  beforeEach(async () => {
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      server = null;
    }
  });

  test('GET / returns 200 with status ok', async () => {
    const res = await fetch(`${baseUrl}/`);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ status: 'ok' });
  });

  test('GET /health returns 200 with status ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ status: 'ok' });
  });

  test('GET /api/items returns seeded in-memory items', async () => {
    const res = await fetch(`${baseUrl}/api/items`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(2);
    expect(Array.isArray(body.items)).toBe(true);
    expect(body.items[0]).toMatchObject({ id: 1, name: 'Widget Alpha' });
  });

  test('GET /api/stats returns aggregated inventory and uptime stats', async () => {
    const initialRes = await fetch(`${baseUrl}/api/stats`);
    expect(initialRes.status).toBe(200);
    const initialBody = await initialRes.json();
    expect(initialBody).toMatchObject({
      itemCount: 2,
      totalValue: 69.49,
      averagePrice: 34.75,
    });
    expect(typeof initialBody.uptimeSeconds).toBe('number');
    expect(typeof initialBody.timestamp).toBe('string');

    await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Widget Gamma', price: 20.51 }),
    });

    const updatedRes = await fetch(`${baseUrl}/api/stats`);
    expect(updatedRes.status).toBe(200);
    const updatedBody = await updatedRes.json();
    expect(updatedBody).toMatchObject({
      itemCount: 3,
      totalValue: 90,
      averagePrice: 30,
    });
  });

  test('GET /api/items/:id returns item by id and 404 for missing id', async () => {
    const found = await fetch(`${baseUrl}/api/items/1`);
    expect(found.status).toBe(200);
    const foundBody = await found.json();
    expect(foundBody.item).toMatchObject({ id: 1, name: 'Widget Alpha' });

    const missing = await fetch(`${baseUrl}/api/items/999`);
    expect(missing.status).toBe(404);
    await expect(missing.json()).resolves.toEqual({ error: 'Item not found' });

    const invalid = await fetch(`${baseUrl}/api/items/abc`);
    expect(invalid.status).toBe(400);
    await expect(invalid.json()).resolves.toEqual({ error: 'Invalid item id' });
  });

  test('POST /api/items creates a new item and persists it in memory', async () => {
    const createRes = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Widget Gamma',
        description: 'New test item',
        price: 12.5,
      }),
    });

    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.item).toMatchObject({
      id: 3,
      name: 'Widget Gamma',
      description: 'New test item',
      price: 12.5,
    });
    expect(typeof created.item.createdAt).toBe('string');

    const getRes = await fetch(`${baseUrl}/api/items/3`);
    expect(getRes.status).toBe(200);
    const fetched = await getRes.json();
    expect(fetched.item.name).toBe('Widget Gamma');
  });

  test('POST /api/items rejects invalid payloads with 400', async () => {
    const res = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '   ' }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/name/i);
  });

  test('POST /api/calculate supports add, subtract, multiply, divide', async () => {
    const cases = [
      { operation: 'add', a: 10, b: 5, expected: 15 },
      { operation: 'subtract', a: 10, b: 5, expected: 5 },
      { operation: 'multiply', a: 10, b: 5, expected: 50 },
      { operation: 'divide', a: 10, b: 5, expected: 2 },
    ];

    for (const { operation, a, b, expected } of cases) {
      const res = await fetch(`${baseUrl}/api/calculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation, a, b }),
      });

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({
        operation,
        a,
        b,
        result: expected,
      });
    }
  });

  test('POST /api/calculate rejects division by zero and invalid inputs', async () => {
    const divZero = await fetch(`${baseUrl}/api/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation: 'divide', a: 10, b: 0 }),
    });
    expect(divZero.status).toBe(400);
    await expect(divZero.json()).resolves.toEqual({
      error: 'Division by zero is not allowed',
    });

    const badOp = await fetch(`${baseUrl}/api/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation: 'modulo', a: 10, b: 3 }),
    });
    expect(badOp.status).toBe(400);

    const badNum = await fetch(`${baseUrl}/api/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation: 'add', a: '10', b: 3 }),
    });
    expect(badNum.status).toBe(400);
  });

  test('returns 404 JSON for unknown routes and 400 for malformed JSON', async () => {
    const notFound = await fetch(`${baseUrl}/api/unknown`);
    expect(notFound.status).toBe(404);
    await expect(notFound.json()).resolves.toEqual({ error: 'Not found' });

    const malformed = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    expect(malformed.status).toBe(400);
    await expect(malformed.json()).resolves.toEqual({ error: 'Invalid JSON payload' });
  });
});
