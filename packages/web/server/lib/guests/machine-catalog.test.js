import { expect, it } from 'vitest';
import { machineGuestCatalog } from './machine-catalog.js';

const row = { id: 'guest', name: 'Emoji 🎨', icon: 'image', enabled: true, path: null };
const pack = (id, name) => ({ id, name, icons: { cat: 'cat.png' }, leadAppearance: { randomColor: false } });

it('counts the final UTF-8 JSON and keeps a later pack that fits', () => {
  const oversized = pack('long', '🎨'.repeat(64));
  const small = pack('small', 'É');
  const guests = [{ ...row, iconPacks: [oversized, small] }];
  const omittedIconPacks = [{ guestId: row.id, packId: oversized.id }];
  const partial = JSON.stringify({ guests: [{ ...row, iconPacks: [small] }], omittedIconPacks });
  const limit = Buffer.byteLength(partial);
  expect(JSON.parse(machineGuestCatalog(guests, limit))).toEqual(JSON.parse(partial));
  expect(JSON.parse(machineGuestCatalog(guests, limit - 1))).toEqual({
    guests: [row], omittedIconPacks: [...omittedIconPacks, { guestId: row.id, packId: small.id }],
  });
  const full = JSON.stringify({ guests });
  expect(machineGuestCatalog(guests, Buffer.byteLength(full))).toBe(full);
  const longId = [{ ...row, id: 'a'.repeat(64), iconPacks: [small] }];
  const fullWithLongId = JSON.stringify({ guests: longId });
  expect(machineGuestCatalog(longId, Buffer.byteLength(fullWithLongId))).toBe(fullWithLongId);
});

it('reports a base catalog over budget as unavailable', () => {
  const body = JSON.stringify({ guests: [row] });
  const limit = Buffer.byteLength(body);
  expect(machineGuestCatalog([row], limit)).toBe(body);
  expect(machineGuestCatalog([row], limit - 1)).toBeNull();
});
