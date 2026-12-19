import { describe, expect, test } from 'bun:test';

import { defaultLeadIconPack, getBuiltInLeadIconPacks } from './builtinLeadIconPacks';
import { derivedLeadAvatar, LEAD_BOT_KEYS, LEAD_COLOR_KEYS, leadColorValue, resolveLeadAvatar, shuffledLeadAvatar } from './leadAvatar';
import { findLeadIconInPacks, loadLeadIconPack } from './leadIconPack';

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
      const next = shuffledLeadAvatar(current, () => (index + 0.5) / 119, defaultLeadIconPack);
      expect(next).not.toEqual(current);
      expect(LEAD_COLOR_KEYS).toContain(next.color);
      seen.add(`${next.icon}:${next.color}`);
    }
    expect(seen.size).toBe(119);
    const muted = { icon: 'cat', color: null } as const;
    expect(LEAD_COLOR_KEYS).toContain(shuffledLeadAvatar(muted, () => 0, defaultLeadIconPack).color);
  });

  test('a pack limits shuffle to its candidates and preserves color when disabled', () => {
    const files = new Map([
      ['icons/one.png', { path: '/assets/one.png', query: '' }],
      ['icons/two.png', { path: '/assets/two.png', query: '' }],
      ['icons/three.png', { path: '/assets/three.png', query: '' }],
      ['details/one.png', { path: '/assets/detail-one.png', query: '' }],
    ]);
    const pack = loadLeadIconPack({
      id: 'test-pack',
      name: 'Test pack',
      icons: { one: 'icons/one.png', two: 'icons/two.png', three: 'icons/three.png' },
      details: { one: 'details/one.png' },
      leadAppearance: { randomColor: false, icons: ['one', 'two'] },
    }, (path) => files.get(path));
    expect(pack.icons.get('one')).toEqual({
      kind: 'png',
      src: { path: '/assets/one.png', query: '' },
      detailsSrc: { path: '/assets/detail-one.png', query: '' },
    });
    expect(pack.icons.get('two')).toEqual({ kind: 'png', src: { path: '/assets/two.png', query: '' } });
    const current = { icon: 'one', color: '#334455' } as const;
    expect(shuffledLeadAvatar(current, () => 0.99, pack)).toEqual({ icon: 'two', color: '#334455' });
    expect(shuffledLeadAvatar(current, () => 0.99, { ...pack, candidates: ['one'] })).toEqual(current);
  });

  test('an image resolver cannot silently miss a resource', () => {
    const pack = { id: 'test-pack', name: 'Test pack', icons: { one: 'icons/one.png' }, leadAppearance: { randomColor: false } };
    const resolveImage = (path: string) => path === 'icons/one.png' ? { path: '/assets/one.png', query: '' } : undefined;
    expect(() => loadLeadIconPack({ ...pack, icons: { one: 'icons/missing.png' } }, resolveImage)).toThrow('Missing resource for test-pack/one: icons/missing.png');
    expect(() => loadLeadIconPack({ ...pack, details: { one: 'details/missing.png' } }, resolveImage)).toThrow('Missing detail resource for test-pack/one: details/missing.png');
  });

  test('pack lookup resolves built-in keys and qualified extension candidates only', () => {
    const extPack = loadLeadIconPack({
      id: 'ext:pixel',
      name: 'Pixel',
      icons: { 'ext:pixel:cat': 'cat.png', 'ext:pixel:hidden': 'hidden.png' },
      leadAppearance: { randomColor: false, icons: ['ext:pixel:cat'] },
    }, (path) => ({ path: `/api/guests/ext/${path}`, query: '' }));
    const packs = new Map([...getBuiltInLeadIconPacks(), [extPack.id, extPack]]);
    expect(findLeadIconInPacks(packs, 'cat')?.pack.id).toBe(defaultLeadIconPack.id);
    expect(findLeadIconInPacks(packs, 'ext:pixel:cat')?.pack.id).toBe('ext:pixel');
    expect(findLeadIconInPacks(packs, 'ext:pixel:hidden')).toBeNull();
    expect(findLeadIconInPacks(packs, 'other:pixel:cat')).toBeNull();
  });
});
