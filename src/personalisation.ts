// What the customer may choose, and the rules for names and dedications.

export const HAIR = ['short', 'long', 'curly', 'afro', 'ponytail', 'pigtails', 'buns', 'braids', 'headscarf', 'shaved'] as const;
export const GLASSES = ['none', 'round', 'square'] as const;
export const OUTFITS = ['t-shirt', 'dress', 'dungarees', 'hoodie'] as const;

export type Hair = (typeof HAIR)[number];
export type Glasses = (typeof GLASSES)[number];
export type Outfit = (typeof OUTFITS)[number];

export interface Personalisation {
  childName: string;
  hair: Hair;
  glasses: Glasses;
  outfit: Outfit;
  dedication: string;
}

export const MAX_NAME_LENGTH = 20;
export const MAX_DEDICATION_LENGTH = 160;

export class InputError extends Error {}

/** True when the embedded book font has a glyph for the code point. */
export type GlyphCheck = (codePoint: number) => boolean;

const UNSUPPORTED_SCRIPTS: Array<[RegExp, string]> = [
  [/\p{Script=Arabic}/u, 'Arabic/Urdu script (needs right-to-left joined shaping)'],
  [/\p{Script=Hebrew}/u, 'Hebrew script (needs right-to-left layout)'],
  [/[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Thai}]/u, 'Indic or Thai script (needs complex shaping)'],
  [/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u, 'Chinese, Japanese or Korean script (the book font has no glyphs for it)'],
  [/\p{Extended_Pictographic}/u, 'emoji'],
];

function checkCharacters(field: string, value: string, hasGlyph: GlyphCheck): void {
  for (const [pattern, label] of UNSUPPORTED_SCRIPTS) {
    if (pattern.test(value)) throw new InputError(`${field} uses ${label}, which this book cannot print`);
  }
  for (const char of value) {
    const code = char.codePointAt(0) as number;
    if (!hasGlyph(code)) {
      throw new InputError(`${field} has a character the book font cannot print (U+${code.toString(16).toUpperCase().padStart(4, '0')})`);
    }
  }
}

function clean(value: string): string {
  return value.normalize('NFC').replace(/\s+/gu, ' ').trim();
}

export function checkName(raw: string, hasGlyph: GlyphCheck): string {
  const name = clean(raw);
  if (!name) throw new InputError('Child name is empty');
  if ([...name].length > MAX_NAME_LENGTH) {
    throw new InputError(`Child name is longer than ${MAX_NAME_LENGTH} characters and would not fit the page`);
  }
  checkCharacters('Child name', name, hasGlyph);
  if (!/^\p{L}[\p{L}\p{M} .'’-]*$/u.test(name)) {
    throw new InputError('Child name may only contain letters, spaces, hyphens, apostrophes and full stops');
  }
  return name;
}

export function checkDedication(raw: string, hasGlyph: GlyphCheck): string {
  const text = clean(raw);
  if ([...text].length > MAX_DEDICATION_LENGTH) {
    throw new InputError(`Dedication is longer than ${MAX_DEDICATION_LENGTH} characters`);
  }
  checkCharacters('Dedication', text, hasGlyph);
  return text;
}

function choice<T extends string>(field: string, raw: string | undefined, allowed: readonly T[], fallback?: T): T {
  const value = raw?.trim().toLowerCase();
  if (!value) {
    if (fallback !== undefined) return fallback;
    throw new InputError(`${field} is missing`);
  }
  const found = allowed.find((a) => a === value);
  if (!found) throw new InputError(`${field} must be one of: ${allowed.join(', ')}`);
  return found;
}

export interface Property {
  name: string;
  value: unknown;
}

/** Reads Shopify line-item properties. Names are matched without regard to case. */
export function fromProperties(properties: readonly Property[], hasGlyph: GlyphCheck): Personalisation {
  const map = new Map<string, string>();
  for (const p of properties) {
    if (typeof p?.name !== 'string' || p.name.startsWith('_')) continue;
    if (p.value === null || p.value === undefined) continue;
    map.set(p.name.trim().toLowerCase(), String(p.value));
  }
  return {
    childName: checkName(map.get('child name') ?? '', hasGlyph),
    hair: choice('Hair', map.get('hair'), HAIR),
    glasses: choice('Glasses', map.get('glasses'), GLASSES, 'none'),
    outfit: choice('Outfit', map.get('outfit'), OUTFITS),
    dedication: checkDedication(map.get('dedication') ?? '', hasGlyph),
  };
}
