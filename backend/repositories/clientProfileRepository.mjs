const columns = 'display_name, primary_goal, height_cm, weight_kg, bmi, app_focus, completed_at, session_reminders';

export async function getClientProfile(client, ownerId) {
  const { data, error } = await client.from('client_profiles').select(columns)
    .eq('owner_id', ownerId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateClientProfile(client, ownerId, fields) {
  const { data, error } = await client.from('client_profiles').update(fields)
    .eq('owner_id', ownerId).select(columns).maybeSingle();
  if (error) throw error;
  return data;
}

export async function completeClientProfile(client, ownerId, fields) {
  const { data, error } = await client.from('client_profiles')
    .insert({ ...fields, owner_id: ownerId }).select(columns).single();
  // Two tabs or a retry after a lost response return the first completed profile.
  if (error?.code === '23505') return getClientProfile(client, ownerId);
  if (error) throw error;
  return data;
}
