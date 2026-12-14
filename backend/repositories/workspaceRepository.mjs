const collections = {
  goals: ['goals', '*', 'created_at'],
  entries: ['tracking_entries', '*', 'created_at'],
  measurements: ['measurements', '*', 'measured_at'],
  plans: ['plans', '*,workout_items(*),nutrition_items(*)', 'created_at'],
  sessions: ['sessions', '*', 'starts_at'],
  messages: ['dashboard_messages', '*', 'created_at'],
  payments: ['payments', 'id,appointment_id,payment_status,amount,currency,method', 'created_at'],
  settings: ['app_settings', 'motivation', 'id'],
};

export function workspaceRepository(client) {
  async function unwrap(query) {
    const { data, error } = await query;
    if (error) throw error;
    return data;
  }
  function command(action, p) {
    return unwrap(client.rpc('dashboard_command', { action, p }));
  }
  return {
    command,
    async goalDeadline(id) {
      const goal = await unwrap(client.from('goals').select('due_on').eq('id', id).maybeSingle());
      return goal?.due_on;
    },
    async snapshot({ role, id }) {
      const instructor = ['fitness_coach', 'nutritionist'].includes(role);
      const [directory, clients] = await Promise.all([
        command('directory', {}), instructor ? command('myClients', {}) : [],
      ]);
      const pairs = await Promise.all(
        Object.entries(collections).map(async ([key, [table, columns, order]]) => {
          const rows = [];
          if (instructor && !['plans', 'sessions', 'messages'].includes(key)) return [key, rows];
          for (let offset = 0; ; offset += 500) {
            const query = client.from(table).select(columns);
            if (instructor && key === "plans") query.eq("author_id", id).neq("client_id", id);
            if (instructor && key === "sessions") query.eq("coach_id", id);
            const batch = await unwrap(
              query
                .order(order, { ascending: false })
                .order('id')
                .range(offset, offset + 499),
            );
            rows.push(...batch);
            if (batch.length < 500) break;
          }
          return [key, rows];
        }),
      );
      return { ...Object.fromEntries(pairs), directory, clients };
    },
    message(id, remove) {
      const query = remove
        ? client.from('dashboard_messages').delete()
        : client.from('dashboard_messages').update({ seen: true });
      return unwrap(query.eq('id', id).select('id').single());
    },
  };
}
