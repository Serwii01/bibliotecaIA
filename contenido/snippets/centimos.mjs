export function parseCents(input) {
  if (typeof input !== 'string') throw new TypeError('Se esperaba texto');
  const parts = /^(\d+)(?:,(\d{1,2}))?$/.exec(input.trim());
  if (!parts) throw new RangeError('Usa un importe positivo o cero con hasta dos decimales');
  const [, euros, fraction = ''] = parts;
  const cents = BigInt(euros) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Importe demasiado grande');
  return Number(cents);
}
