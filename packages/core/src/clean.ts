// Text from the student's files passes through the model into the store and comes back inside
// instructions. Keep every stored value on one line, so a name cannot pose as a new instruction.

const BREAKS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g;

export function cleanText<T>(value: T): T {
  if (typeof value === 'string') return value.replace(BREAKS, ' ').trim() as T;
  if (Array.isArray(value)) return value.map(cleanText) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleanText(v)])) as T;
  }
  return value;
}
