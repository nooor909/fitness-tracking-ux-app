const columns = 'id, kind, title, created_at';

export function trackingRepository(client) {
  return {
    async list(ownerId) {
      const { data, error } = await client.from('tracking_entries').select(columns)
        .eq('owner_id', ownerId).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
    async add(ownerId, entry) {
      const { data, error } = await client.from('tracking_entries')
        .insert({ ...entry, owner_id: ownerId }).select(columns).single();
      if (error) throw error;
      return data;
    }
  };
}
