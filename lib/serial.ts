import { randomBytes, randomInt } from 'node:crypto';

// Crockford base32 without I, L, O, U: easy to read out and type by hand.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function newSerial(): string {
  let s = '';
  for (let i = 0; i < 10; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export function newAuthToken(): string {
  return randomBytes(24).toString('hex');
}

/** Accepts what staff type or what the QR holds: case, spaces, dashes, O/I/L slips. */
export function normalizeSerial(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

export function formatSerial(serial: string): string {
  return serial.replace(/(.{5})(?=.)/g, '$1-');
}
