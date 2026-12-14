export function adminRepository(client) {
  return {
    async read(action, filters) {
      const { data, error } = await client.rpc('dashboard_command', { action, p: filters });
      if (error) throw error;
      return data;
    },
    async manage(body) {
      const { data, error } = await client.functions.invoke('manage-accounts', { body });
      if (!error) return data;
      const detail = await error.context?.json?.().catch(() => null);
      throw Object.assign(new Error(detail?.error || 'Account operation unavailable.'), { status: 400 });
    },
  };
}
