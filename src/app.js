const express = require('express');

const VALID_OPERATIONS = new Set(['add', 'subtract', 'multiply', 'divide']);

function createDefaultItems() {
  const now = new Date().toISOString();
  return [
    {
      id: 1,
      name: 'Widget Alpha',
      description: 'Standard starter widget',
      price: 19.99,
      createdAt: now,
    },
    {
      id: 2,
      name: 'Widget Beta',
      description: 'Heavy-duty secondary widget',
      price: 49.5,
      createdAt: now,
    },
  ];
}

/**
 * Create a self-contained Express application backed by an in-memory store.
 */
function createApp() {
  const app = express();
  let items = createDefaultItems();
  let nextId = items.length + 1;

  app.use(express.json());

  app.get('/', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/items', (req, res) => {
    res.status(200).json({
      items,
      total: items.length,
    });
  });

  app.get('/api/stats', (req, res) => {
    const itemCount = items.length;
    const totalCents = items.reduce((sum, item) => sum + Math.round(item.price * 100), 0);
    const totalValue = totalCents / 100;
    const averagePrice = itemCount > 0 ? Math.round(totalCents / itemCount) / 100 : 0;

    res.status(200).json({
      itemCount,
      totalValue,
      averagePrice,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/items/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid item id' });
    }

    const item = items.find((entry) => entry.id === id);
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }

    return res.status(200).json({ item });
  });

  app.post('/api/items', (req, res) => {
    const { name, description = '', price = 0 } = req.body || {};

    if (typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: 'Field "name" must be a non-empty string' });
    }

    if (typeof description !== 'string') {
      return res.status(400).json({ error: 'Field "description" must be a string' });
    }

    if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
      return res.status(400).json({ error: 'Field "price" must be a non-negative finite number' });
    }

    const item = {
      id: nextId++,
      name: name.trim(),
      description: description.trim(),
      price,
      createdAt: new Date().toISOString(),
    };

    items.push(item);
    return res.status(201).json({ item });
  });

  app.post('/api/calculate', (req, res) => {
    const { operation, a, b } = req.body || {};

    if (!VALID_OPERATIONS.has(operation)) {
      return res.status(400).json({
        error: 'Field "operation" must be one of: add, subtract, multiply, divide',
      });
    }

    if (typeof a !== 'number' || !Number.isFinite(a) || typeof b !== 'number' || !Number.isFinite(b)) {
      return res.status(400).json({ error: 'Fields "a" and "b" must be finite numbers' });
    }

    if (operation === 'divide' && b === 0) {
      return res.status(400).json({ error: 'Division by zero is not allowed' });
    }

    let result;
    switch (operation) {
      case 'add':
        result = a + b;
        break;
      case 'subtract':
        result = a - b;
        break;
      case 'multiply':
        result = a * b;
        break;
      case 'divide':
        result = a / b;
        break;
    }

    return res.status(200).json({ operation, a, b, result });
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
