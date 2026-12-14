export function trackingController(serviceFor) {
  return {
    async list(req, res) {
      res.json(await serviceFor(res.locals.client).list(res.locals.user.id));
    },
    async record(req, res) {
      const entry = await serviceFor(res.locals.client).record(res.locals.user.id, req.body);
      res.status(201).json(entry);
    }
  };
}
