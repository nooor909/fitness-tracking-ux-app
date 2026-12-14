import { parseTrackingEntry } from '../models/trackingEntry.mjs';

export function trackingService(repository) {
  return {
    list: ownerId => repository.list(ownerId),
    record: (ownerId, input) => repository.add(ownerId, parseTrackingEntry(input))
  };
}
