import { describe, expect, test } from 'bun:test';

import { derivedLeadAvatar, LEAD_BOT_KEYS, LEAD_COLOR_KEYS, leadColorValue, resolveLeadAvatar, shuffledLeadAvatar } from './leadAvatar';
import { loadLeadIconPack, openChamberLeadIconPack } from './leadIconPack';

const marks = Array.from({ length: 2000 }, (_, index) => 1_764_000_000_000 + index * 7919);

describe('lead avatar', () => {
  test('the same mark time gives the same face on every call', () => {
    for (const at of marks.slice(0, 50)) expect(derivedLeadAvatar(at)).toEqual(derivedLeadAvatar(at));
  });

  test('derived faces spread over every bot and every theme color key', () => {
    const icons = new Set<string>();
    const colors = new Set<string | null>();
    for (const at of marks) {
      const { icon, color } = derivedLeadAvatar(at);
      icons.add(icon);
      colors.add(color);
    }
    expect(icons.size).toBe(LEAD_BOT_KEYS.length);
    expect([...colors].sort()).toEqual([...LEAD_COLOR_KEYS].sort());
  });

  test('a color key paints with the theme variable of the same name', () => {
    expect(leadColorValue('function')).toBe('var(--syntax-function)');
  });

  test('a stored pick wins: a theme key, a hex the user chose, or no color, stored as none or missing', () => {
    expect(resolveLeadAvatar(1, { icon: 'cat', color: 'string' })).toEqual({ icon: 'cat', color: 'string' });
    expect(resolveLeadAvatar(1, { icon: 'cat', color: '#E5484D' })).toEqual({ icon: 'cat', color: '#e5484d' });
    expect(leadColorValue('#e5484d')).toBe('#e5484d');
    expect(resolveLeadAvatar(1, { icon: 'cat', color: 'none' })).toEqual({ icon: 'cat', color: null });
    expect(resolveLeadAvatar(1, { icon: 'cat' })).toEqual({ icon: 'cat', color: null });
  });

  test('an unknown stored bot or color falls back to the derived one, keeping the rest of the pick', () => {
    const derived = derivedLeadAvatar(1);
    expect(resolveLeadAvatar(1, { icon: 'dragon', color: 'type' })).toEqual({ icon: derived.icon, color: 'type' });
    for (const color of ['#3e63', 'variable', 'red', '']) expect(resolveLeadAvatar(1, { icon: 'cat', color })).toEqual({ icon: 'cat', color: derived.color });
    expect(resolveLeadAvatar(1, undefined)).toEqual(derived);
  });

  test('built-in shuffle reaches each of the other 119 pairs', () => {
    const current = derivedLeadAvatar(42);
    const seen = new Set<string>();
    for (let index = 0; index < 119; index++) {
      const next = shuffledLeadAvatar(current, () => (index + 0.5) / 119, openChamberLeadIconPack);
      expect(next).not.toEqual(current);
      expect(LEAD_COLOR_KEYS).toContain(next.color);
      seen.add(`${next.icon}:${next.color}`);
    }
    expect(seen.size).toBe(119);
    const muted = { icon: 'cat', color: null } as const;
    expect(LEAD_COLOR_KEYS).toContain(shuffledLeadAvatar(muted, () => 0, openChamberLeadIconPack).color);
  });

  test('a pack limits shuffle to its candidates and preserves color when disabled', () => {
    const files = new Map([
      ['icons/one.png', '/assets/one.png'],
      ['icons/two.png', '/assets/two.png'],
      ['icons/three.png', '/assets/three.png'],
      ['details/one.png', '/assets/detail-one.png'],
    ]);
    const pack = loadLeadIconPack({
      id: 'test-pack',
      name: 'Test pack',
      icons: { one: 'icons/one.png', two: 'icons/two.png', three: 'icons/three.png' },
      details: { one: 'details/one.png' },
      leadAppearance: { randomColor: false, icons: ['one', 'two'] },
    }, (path) => files.get(path));
    expect(pack.icons.get('one')).toEqual({ kind: 'png', src: '/assets/one.png', detailsSrc: '/assets/detail-one.png' });
    expect(pack.icons.get('two')).toEqual({ kind: 'png', src: '/assets/two.png' });
    const current = { icon: 'one', color: '#334455' } as const;
    expect(shuffledLeadAvatar(current, () => 0.99, pack)).toEqual({ icon: 'two', color: '#334455' });
    expect(shuffledLeadAvatar(current, () => 0.99, { ...pack, candidates: ['one'] })).toEqual(current);
  });

  test('an image resolver receives only package-relative PNGs and cannot silently miss a resource', () => {
    const pack = { id: 'test-pack', name: 'Test pack', icons: { one: 'icons/one.png' }, leadAppearance: { randomColor: false } };
    const requested: string[] = [];
    const resolveImage = (path: string) => {
      requested.push(path);
      return path === 'icons/one.png' ? '/assets/one.png' : undefined;
    };
    for (const path of ['../one.png', 'icons/%2e%2e/one.png', '/one.png', 'https://example.com/one.png', 'lead-bot-cat']) {
      expect(() => loadLeadIconPack({ ...pack, icons: { one: path } }, resolveImage)).toThrow(`Missing resource for test-pack/one: ${path}`);
    }
    expect(() => loadLeadIconPack({ ...pack, icons: { one: 'icons/missing.png' } }, resolveImage)).toThrow('Missing resource for test-pack/one: icons/missing.png');
    expect(() => loadLeadIconPack({ ...pack, details: { one: '../detail.png' } }, resolveImage)).toThrow('Missing detail resource for test-pack/one: ../detail.png');
    expect(() => loadLeadIconPack({ ...pack, details: { one: 'details/missing.png' } }, resolveImage)).toThrow('Missing detail resource for test-pack/one: details/missing.png');
    expect(requested).toEqual(['icons/missing.png', 'icons/one.png', 'icons/one.png', 'details/missing.png']);
  });
});
