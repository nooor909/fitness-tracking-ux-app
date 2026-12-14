import assert from 'node:assert/strict';
import { test } from 'node:test';
import { profile } from '../controllers/dashboardController.mjs';
import { completeOnboarding, editClientProfile } from '../controllers/clientProfileController.mjs';

const input = { display_name: '  Alex  ', height_cm: 170, weight_kg: 65,
  primary_goal: 'Build strength', app_focus: 'Both' };

function fixture(user = { id: 'client-a', email_confirmed_at: '2026-01-01' }) {
  let saved = null;
  const client = { from(table) {
    assert.equal(table, 'client_profiles');
    return {
      insert(row) {
        assert.equal(row.owner_id, user.id);
        assert.equal(row.display_name, 'Alex');
        assert.equal(row.bmi, undefined);
        assert.equal(row.app_role, undefined);
        const result = saved ? { error: { code: '23505' } } : { data: (saved = row) };
        return { select: () => ({ single: async () => result }) };
      },
      select() { return { eq(key, value) {
        assert.equal(key, 'owner_id'); assert.equal(value, user.id);
        return { maybeSingle: async () => ({ data: saved }) };
      } }; },
    };
  } };
  return { locals: { client, user }, statusCode: 200,
    status(value) { this.statusCode = value; return this; }, json(data) { this.body = data; } };
}

test('first login, saved profile, repeated completion, and returning login', async () => {
  const res = fixture();
  await profile({}, res);
  assert.equal(res.body.clientProfile, null);
  await completeOnboarding({ body: { ...input, owner_id: 'other', bmi: 1000, app_role: 'admin' } }, res);
  const saved = res.body;
  assert.equal(saved.owner_id, 'client-a');
  await completeOnboarding({ body: { ...input, app_focus: 'Workouts' } }, res);
  assert.deepEqual(res.body, saved);
  await profile({}, res);
  assert.deepEqual(res.body.clientProfile, saved);
});

test('invalid measurements, names, goals and preferences cannot complete onboarding', async () => {
  for (const change of [{ height_cm: 0 }, { weight_kg: '65' }, { weight_kg: 651 }, { display_name: ' ' },
    { display_name: 'a'.repeat(81) }, { primary_goal: '' }, { app_focus: 'invalid' }]) {
    const res = fixture();
    await completeOnboarding({ body: { ...input, ...change } }, res);
    assert.equal(res.statusCode, 400);
  }
});

test('unconfirmed accounts and staff cannot create a client profile', async () => {
  for (const user of [{ id: 'pending' }, { id: 'staff', email_confirmed_at: 'confirmed', app_metadata: { app_role: 'admin' } }]) {
    const res = fixture(user);
    await completeOnboarding({ body: input }, res);
    assert.equal(res.statusCode, 403);
  }
});

test('profile edits only change the chosen section for the verified owner', async () => {
  const res = fixture();
  res.locals.client = {
    from(table) {
      assert.equal(table, 'client_profiles');
      return {
        update(fields) {
          assert.deepEqual(fields, { display_name: 'Alex Rivera' });
          return { eq(column, owner) {
            assert.equal(column, 'owner_id');
            assert.equal(owner, 'client-a');
            return { select: () => ({ maybeSingle: async () => ({ data: fields }) }) };
          } };
        },
      };
    },
  };
  await editClientProfile({ body: {
    section: 'personal', display_name: ' Alex Rivera ', owner_id: 'other',
    height_cm: 150, bmi: 500, app_role: 'admin',
  } }, res);
  assert.deepEqual(res.body, { display_name: 'Alex Rivera' });

  await editClientProfile({ body: { section: 'notifications', session_reminders: 'false' } }, res);
  assert.equal(res.statusCode, 400);
});
