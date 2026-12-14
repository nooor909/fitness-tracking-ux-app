import { profileFor } from '../models/profile.mjs';
import { completeClientProfile, updateClientProfile } from '../repositories/clientProfileRepository.mjs';

const goals = ['Build strength', 'Improve endurance', 'Eat more balanced meals', 'Build a routine'];
const focuses = ['Workouts', 'Nutrition', 'Both'];

function inRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

export async function editClientProfile(req, res) {
  const { client, user } = res.locals;
  if (profileFor(user).role !== 'client' || !user.email_confirmed_at)
    return res.status(403).json({ error: 'A confirmed client account is required.' });
  const { section, display_name, primary_goal, app_focus, height_cm, weight_kg, session_reminders } = req.body || {};
  const name = typeof display_name === 'string' ? display_name.trim() : '';
  let fields;
  if (section === 'personal' && name && name.length <= 80) {
    fields = { display_name: name };
  } else if (section === 'fitness' && goals.includes(primary_goal) && focuses.includes(app_focus)
      && inRange(height_cm, 50, 275) && inRange(weight_kg, 10, 650)) {
    fields = { primary_goal, app_focus, height_cm, weight_kg };
  } else if (section === 'notifications' && typeof session_reminders === 'boolean') {
    fields = { session_reminders };
  } else {
    return res.status(400).json({ error: 'Check the fields you entered and try again.' });
  }
  const updated = await updateClientProfile(client, user.id, fields);
  if (!updated) return res.status(404).json({ error: 'Complete profile setup first.' });
  res.json(updated);
}

export async function clientActivity(req, res) {
  const { client, user } = res.locals;
  const [workouts, meals, goals] = await Promise.all([
    client.from('tracking_entries').select('id', { count: 'exact', head: true }).eq('owner_id', user.id).eq('kind', 'workout'),
    client.from('tracking_entries').select('id', { count: 'exact', head: true }).eq('owner_id', user.id).eq('kind', 'meal'),
    client.from('goals').select('id', { count: 'exact', head: true }).eq('client_id', user.id).not('completed_at', 'is', null),
  ]);
  for (const result of [workouts, meals, goals]) if (result.error) throw result.error;
  res.json({ workouts: workouts.count, meals: meals.count, goals: goals.count });
}

export async function completeOnboarding(req, res) {
  const { client, user } = res.locals;
  if (profileFor(user).role !== 'client' || !user.email_confirmed_at)
    return res.status(403).json({ error: 'A confirmed client account is required.' });
  const { display_name, primary_goal, height_cm, weight_kg, app_focus } = req.body || {};
  const name = typeof display_name === 'string' ? display_name.trim() : '';
  if (!name || name.length > 80 || !goals.includes(primary_goal) || !focuses.includes(app_focus)
      || !inRange(height_cm, 50, 275) || !inRange(weight_kg, 10, 650)) {
    return res.status(400).json({ error: 'Check your name, goal, height, weight and preference.' });
  }
  const details = await completeClientProfile(client, user.id,
    { display_name: name, primary_goal, height_cm, weight_kg, app_focus });
  res.json(details);
}
