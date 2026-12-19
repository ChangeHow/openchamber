import { GUEST_REQUEST_RESPONSE_MAX } from '@openchamber/sdk';
import type { PublicGuest } from './catalog.js';

export const MACHINE_GUEST_CATALOG_VIEW = 'machine';
export const MACHINE_GUEST_ACCESS_VIEW = 'machine-access';
export const MACHINE_GUEST_CATALOG_BYTES_MAX = 2 * GUEST_REQUEST_RESPONSE_MAX;

const PACK_FIELD_BYTES = Buffer.byteLength(',"iconPacks":[]');
const OMISSIONS_FIELD_BYTES = Buffer.byteLength(',"omittedIconPacks":[]');

export const machineGuestCatalog = (guests: PublicGuest[], maxBytes = MACHINE_GUEST_CATALOG_BYTES_MAX) => {
  const entries = guests.map((guest) => {
    const row = { ...guest };
    delete row.iconPacks;
    return { row, iconPacks: guest.iconPacks };
  });
  const response = { guests: entries.map(({ row }) => row) };
  const baseBytes = Buffer.byteLength(JSON.stringify(response));
  if (baseBytes > maxBytes) return null;
  const omitted = entries.flatMap(({ row, iconPacks }) => (iconPacks ?? []).map((pack, index) => ({
    row,
    pack,
    packBytes: Buffer.byteLength(JSON.stringify(pack)),
    fieldBytes: index === 0 ? PACK_FIELD_BYTES : 1,
    identity: { guestId: row.id, packId: pack.id },
  })));
  const fullBytes = omitted.reduce((bytes, pack) => bytes + pack.packBytes + pack.fieldBytes, baseBytes);
  if (fullBytes <= maxBytes) return JSON.stringify({ guests });
  let remainingOmissions = omitted.length;
  let bytes = Buffer.byteLength(JSON.stringify({ ...response, omittedIconPacks: omitted.map(({ identity }) => identity) }));
  const omittedIconPacks = [];
  for (const { row, pack, packBytes, identity } of omitted) {
    const added = packBytes + (row.iconPacks ? 1 : PACK_FIELD_BYTES);
    const removed = Buffer.byteLength(JSON.stringify(identity)) + (remainingOmissions === 1 ? OMISSIONS_FIELD_BYTES : 1);
    const nextBytes = bytes + added - removed;
    if (nextBytes > maxBytes && nextBytes >= bytes) {
      omittedIconPacks.push(identity);
      continue;
    }
    (row.iconPacks ??= []).push(pack);
    bytes = nextBytes;
    remainingOmissions--;
  }
  return bytes <= maxBytes ? JSON.stringify({ ...response, omittedIconPacks }) : null;
};
