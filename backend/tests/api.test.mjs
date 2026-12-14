import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import express from 'express';
import { authenticate } from '../auth/authenticate.mjs';
import { api } from '../routes/api.mjs';

test('tracking takes the owner from the verified session, even if the form supplies another', async () => {
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: 'verified-user' } } }) },
    from(table) {
      assert.equal(table, 'tracking_entries');
      return {
        insert(entry) {
          return { select: () => ({ single: async () => ({ data: entry }) }) };
        }
      };
    }
  };
  const app = express();
  app.use('/api', authenticate(() => client), express.json(), api);
  const server = createServer(app).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}/api/tracking`;
    assert.equal((await fetch(url)).status, 401);
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer test', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'meal', title: ' Lunch ', owner_id: 'another-user' })
    });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { kind: 'meal', title: 'Lunch', owner_id: 'verified-user' });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
