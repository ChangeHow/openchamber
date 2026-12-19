import { isHexColor } from '@/lib/colorPresets';
import { openChamberLeadIconPack, type LeadIconPack } from '@/lib/leadIconPack';

export const LEAD_BOT_KEYS = openChamberLeadIconPack.candidates;

type LeadBotKey = (typeof LEAD_BOT_KEYS)[number];

export const LEAD_COLOR_KEYS = ['keyword', 'string', 'number', 'function', 'type'] as const;

export type LeadColorKey = (typeof LEAD_COLOR_KEYS)[number];

export const LEAD_NO_COLOR = 'none';

const isLeadColorKey = (value: string): value is LeadColorKey => LEAD_COLOR_KEYS.some((key) => key === value);

const isLeadColor = (value: string): boolean => isLeadColorKey(value) || isHexColor(value);

export const leadColorValue = (color: string): string => (isLeadColorKey(color) ? `var(--syntax-${color})` : color);

export type LeadAvatar<Key extends string = LeadBotKey> = { icon: Key; color: string | null };

type StoredLeadAvatar = { icon: string; color?: string };

export const isLeadBotKey = (value: string): value is LeadBotKey => LEAD_BOT_KEYS.some((key) => key === value);

const markHash = (at: number): number => {
  const text = String(at);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

export const derivedLeadAvatar = (at: number): LeadAvatar => {
  const hash = markHash(at);
  return {
    icon: LEAD_BOT_KEYS[hash % LEAD_BOT_KEYS.length],
    color: LEAD_COLOR_KEYS[Math.floor(hash / LEAD_BOT_KEYS.length) % LEAD_COLOR_KEYS.length],
  };
};

const storedColor = (color: string | undefined, derived: string | null): string | null => {
  if (color === undefined || color === LEAD_NO_COLOR) return null;
  return isLeadColor(color) ? color.toLowerCase() : derived;
};

export const resolveLeadAvatar = (at: number, stored: StoredLeadAvatar | undefined): LeadAvatar => {
  const derived = derivedLeadAvatar(at);
  if (!stored) return derived;
  return {
    icon: isLeadBotKey(stored.icon) ? stored.icon : derived.icon,
    color: storedColor(stored.color, derived.color),
  };
};

export const shuffledLeadAvatar = <Key extends string>(current: LeadAvatar<Key>, random: () => number, pack: LeadIconPack<Key>): LeadAvatar<Key> => {
  const { candidates, randomColor } = pack;
  const colors = randomColor ? LEAD_COLOR_KEYS : [current.color];
  const iconIndex = candidates.indexOf(current.icon);
  const colorIndex = colors.findIndex((color) => color === current.color);
  const currentPair = iconIndex < 0 || colorIndex < 0 ? -1 : colorIndex * candidates.length + iconIndex;
  const others = candidates.length * colors.length - (currentPair < 0 ? 0 : 1);
  if (others === 0) return current;
  let pick = Math.min(others - 1, Math.floor(random() * others));
  if (currentPair >= 0 && pick >= currentPair) pick += 1;
  return { icon: candidates[pick % candidates.length], color: colors[Math.floor(pick / candidates.length)] };
};
