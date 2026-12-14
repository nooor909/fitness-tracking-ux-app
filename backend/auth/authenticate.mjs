export function authenticate(supabase) {
  return async (req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get('authorization') || '')?.[1];
    if (!token) return res.status(401).json({ error: 'Please sign in.' });

    const client = supabase(token);
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) {
      if (error?.status >= 500) throw error;
      return res.status(401).json({ error: 'Please sign in again.' });
    }
    res.locals.client = client;
    res.locals.user = data.user;
    next();
  };
}
