export function parseTrackingEntry(input) {
  const title = typeof input?.title === 'string' ? input.title.trim() : '';
  if (!['workout', 'meal'].includes(input?.kind) || !title || [...title].length > 120) {
    throw Object.assign(new Error('Choose workout or meal and enter a title of 1 to 120 characters.'), { status: 400 });
  }
  return { kind: input.kind, title };
}
