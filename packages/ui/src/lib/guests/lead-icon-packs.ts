import { isVSCodeRuntime } from '@/lib/desktop';
import { nodeIdOfLocation } from '@/lib/locations/location';
import { getBuiltInLeadIconPacks } from '@/lib/builtinLeadIconPacks';
import { loadLeadIconPack, type LeadIconPack, type LeadImageSource } from '@/lib/leadIconPack';

import { isGuestActive } from './capabilities.ts';
import { loadMachineGuestAsset } from './machine-client.ts';
import { useReachableGuestCatalog } from './machine-store.ts';
import type { InstalledGuest } from './types.ts';

const leadImageAt = (guest: InstalledGuest, file: string, nodeId: string | null): LeadImageSource => {
  const path = `/api/guests/${guest.id}/${file.split('/').map(encodeURIComponent).join('/')}`;
  const version = `${guest.version ?? ''}.${guest.revision ?? 0}`;
  const query = new URLSearchParams({ v: version, ...(nodeId && { node: nodeId }) }).toString();
  return nodeId
    ? { path, query, load: () => loadMachineGuestAsset(nodeId, guest.id, file) }
    : { path, query };
};

export const compileLeadIconPacks = (guests: readonly InstalledGuest[], nodeId: string | null): ReadonlyMap<string, LeadIconPack> => {
  const packs = new Map<string, LeadIconPack>(getBuiltInLeadIconPacks());
  for (const guest of guests) {
    if (!isGuestActive(guest)) continue;
    for (const manifest of guest.iconPacks ?? []) {
      const id = `${guest.id}:${manifest.id}`;
      const keyFor = (icon: string) => `${id}:${icon}`;
      const qualify = (files: Record<string, string>) => Object.fromEntries(
        Object.entries(files).map(([icon, file]) => [keyFor(icon), file]),
      );
      const pack = loadLeadIconPack({
        id,
        name: manifest.name,
        icons: qualify(manifest.icons),
        details: manifest.details && qualify(manifest.details),
        leadAppearance: { randomColor: manifest.leadAppearance.randomColor, icons: manifest.leadAppearance.icons?.map(keyFor) },
      }, (file) => leadImageAt(guest, file, nodeId));
      packs.set(id, pack);
    }
  }
  return packs;
};

const builtinOnly = getBuiltInLeadIconPacks();
const catalogs = new WeakMap<readonly InstalledGuest[], Map<string | null, ReadonlyMap<string, LeadIconPack>>>();

export const useLeadIconPacks = (directory: string): ReadonlyMap<string, LeadIconPack> => {
  const nodeId = nodeIdOfLocation(directory);
  const guests = useReachableGuestCatalog(nodeId, !isVSCodeRuntime());
  if (guests.length === 0) return builtinOnly;
  let machines = catalogs.get(guests);
  if (!machines) {
    machines = new Map();
    catalogs.set(guests, machines);
  }
  let packs = machines.get(nodeId);
  if (!packs) {
    packs = compileLeadIconPacks(guests, nodeId);
    machines.set(nodeId, packs);
  }
  return packs;
};
