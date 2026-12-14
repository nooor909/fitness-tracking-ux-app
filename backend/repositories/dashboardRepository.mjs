export function dashboardRepository(client) {
  return {
    async sessions() {
      const { data, error } = await client.from('sessions').select('id, title, starts_at')
        .gte('starts_at', new Date().toISOString()).order('starts_at').limit(50);
      if (error) throw error;
      return data;
    },
    async plans() {
      const { data, error } = await client.from('plans').select('id, kind, title')
        .order('title').limit(50);
      if (error) throw error;
      return data;
    }
  };
}
