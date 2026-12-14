export const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const decimal = (value: string) =>
  /^\d+(?:[.,]\d+)?$/.test(value.trim()) ? Number(value.trim().replace(',', '.')) : NaN;

export type Input = {
  key: string;
  label: string;
  initial?: string;
  options?: string[];
  numeric?: boolean;
  optional?: boolean;
  multiline?: boolean;
  calendar?: 'date' | 'datetime';
  min?: number;
  max?: number;
  precision?: number;
  limit?: number;
};

export function validateInput(
  field: Input,
  value: string,
  values: Record<string, string>,
  today: string,
) {
  if (!value) return field.optional ? '' : 'This field is required.';
  if (field.key === 'email' && !validEmail(value)) return 'Enter a valid email address.';
  if (field.limit && value.length > field.limit) return 'Use at most ' + field.limit + ' characters.';
  if (field.numeric) {
    const amount = decimal(value);
    const precision = field.precision ?? 0;
    if (!Number.isFinite(amount) || (value.split(/[.,]/)[1]?.length ?? 0) > precision)
      return precision
        ? 'Use a number with up to ' + precision + ' decimal places.'
        : 'Enter a whole number.';
    const min = field.min ?? 0;
    const max = field.max ?? 2147483647;
    if (amount < min || amount > max) return 'Enter a value between ' + min + ' and ' + max + '.';
  }
  if (field.calendar === 'date') {
    const parsed = new Date(value + 'T00:00:00Z');
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value)
      return 'Choose a valid calendar date.';
  }
  if (field.calendar === 'date' && value !== field.initial && value < today)
    return 'Choose today or a later date.';
  if (field.calendar === 'datetime') {
    const time = new Date(value).getTime();
    if (!Number.isFinite(time) || time <= Date.now()) return 'Choose a future time.';
    if (field.key === 'end' && time <= new Date(values.start).getTime())
      return 'End time must be after start time.';
  }
  if (field.key === 'items') {
    for (const line of value.split('\n').filter((line) => line.trim())) {
      const [title, instructions, url, ...extra] = line.split('|').map((part) => part.trim());
      if (!title || title.length > 120 || !instructions || extra.length)
        return 'Give each item a name (up to 120 characters) and instructions separated by |.';
      if (url) {
        try {
          if (new URL(url).protocol === 'https:') continue;
        } catch {}
        return 'Use a complete HTTPS link for the video.';
      }
    }
  }
  return '';
}
