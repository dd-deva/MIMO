const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const LOCAL_PROFILE_UUID = '00000000-0000-4000-8000-000000000001';

const LEGACY_ID_MAP: Record<string, string> = {
  'local-user': LOCAL_PROFILE_UUID,
  'alarm-morning-routine': '10000000-0000-4000-8000-000000000001',
  'alarm-weekend-stretch': '10000000-0000-4000-8000-000000000002',
  'rem-water': '20000000-0000-4000-8000-000000000001',
  'rem-study': '20000000-0000-4000-8000-000000000002',
  'rem-exercise': '20000000-0000-4000-8000-000000000003',
};

export function isValidUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Converts legacy non-UUID local IDs into deterministic RFC-4122-compatible UUIDs
 * so existing localStorage records migrate safely without losing identity.
 */
export function normalizeToUuid(id: string | null | undefined): string {
  if (!id) return generateUuid();
  if (isValidUuid(id)) return id;
  if (LEGACY_ID_MAP[id]) return LEGACY_ID_MAP[id];

  const source: string = id;

  // Deterministic 128-bit FNV-1a-derived hash formatted as UUID v4 variant
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < source.length; i++) {
    const c = source.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c << 1), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (c + 31), 0x27d4eb2f) >>> 0;
  }
  const hex =
    h1.toString(16).padStart(8, '0') +
    h2.toString(16).padStart(8, '0') +
    h3.toString(16).padStart(8, '0') +
    h4.toString(16).padStart(8, '0');
  const v4 = '4' + hex.slice(13, 16);
  const variant = ((parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(16) + hex.slice(17, 20);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${v4}-${variant}-${hex.slice(20, 32)}`;
}
