import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import { once } from 'node:events';
import { admin } from '../routes/admin.mjs';

async function withAdmin(t, role = 'admin') {
  const calls = [];
  const app = express().use(express.json()).use((req,res,next) => {
    res.locals.user = {id:'self',email_confirmed_at:'2026-01-01',app_metadata:{app_role:role}};
    res.locals.client = {
      rpc: async (name,args) => { calls.push({name,...args}); return {data:[]}; },
      functions: {invoke:async (name,{body}) => { calls.push({name,body}); return {data:{ok:true}}; }},
    };
    next();
  }).use(admin);
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  return {calls, send:(path,body) => fetch('http://127.0.0.1:' + server.address().port + path, {
    method:body ? 'POST':'GET',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  })};
}

test('admin sections use filtered reads and reject invalid dates and payment approvals',async t => {
  const {calls,send} = await withAdmin(t);
  assert.equal((await send('/payments?from=2026-02-30')).status,400);
  assert.equal((await send('/payments?from=2026-02-02&to=2026-02-01')).status,400);
  assert.equal((await send('/payments/1/approve',{})).status,404);
  for (const section of ['payments','logs','users'])
    assert.equal((await send('/'+section+'?offset=50')).status,200);
  assert.deepEqual(calls.map(c => c.action),['paymentReport','auditLog','accounts']);
  assert.equal(calls[1].p.offset,50);
});

test('account actions prevent self-deletion and bind the target to the route',async t => {
  const {calls,send} = await withAdmin(t);
  assert.equal((await send('/users/self/delete',{})).status,400);
  assert.equal((await send('/users/another/role',{id:'self',role:'nutritionist',action:'delete'})).status,200);
  assert.equal(calls.length,1);
  assert.equal(calls[0].body.id,'another');
  assert.equal(calls[0].body.action,'role');
});

test('non-admin accounts cannot read reports or manage users',async t => {
  for (const role of ['client','nutritionist','fitness_coach']) {
    const {calls,send} = await withAdmin(t,role);
    assert.equal((await send('/payments')).status,403);
    assert.equal((await send('/invite',{})).status,403);
    assert.equal(calls.length,0);
  }
});
