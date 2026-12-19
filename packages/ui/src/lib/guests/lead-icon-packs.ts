import { GUEST_ICON_PACK_IMAGE_BYTES_MAX } from '@openchamber/sdk';

import { runBackgroundNetworkTask } from '@/lib/background-network';
import { isVSCodeRuntime } from '@/lib/desktop';
import { nodeIdOfLocation } from '@/lib/locations/location';
import { loadLeadIconPack, openChamberLeadIconPack, type LeadIconPack, type LeadImageSource } from '@/lib/leadIconPack';
import { readAssetBlob } from '@/lib/runtime-asset';
import { runtimeFetch } from '@/lib/runtime-fetch';

import { isGuestActive } from './capabilities.ts';
import { loadMachineGuestAsset } from './machine-client.ts';
import { useReachableGuestCatalog } from './machine-store.ts';
import type { InstalledGuest } from './types.ts';

const leadImageAt = (guest: InstalledGuest, file: string, nodeId: string | null): LeadImageSource => {
  const path = `/api/guests/${guest.id}/${file.split('/').map(encodeURIComponent).join('/')}`;
  const version = `${guest.version ?? ''}.${guest.revision ?? 0}`;
  const query = new URLSearchParams({ v: version, ...(nodeId && { node: nodeId }) }).toString();
  return {
    path, query,
    load: async (consumerSignal: AbortSignal) => {
      const blob = await runBackgroundNetworkTask(async () => {
        const signal = AbortSignal.any([consumerSignal, AbortSignal.timeout(15_000)]);
        const response = nodeId
          ? await loadMachineGuestAsset(nodeId, guest.id, file, signal)
          : await runtimeFetch(path, { signal, query: { v: version } });
        if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'image/png') return null;
        return readAssetBlob(response, GUEST_ICON_PACK_IMAGE_BYTES_MAX, signal);
      }, 'normal', consumerSignal);
      return blob?.size ? new Response(blob) : new Response(null, { status: 404 });
    },
  };
};

export const compileLeadIconPacks = (guests: readonly InstalledGuest[], nodeId: string | null): ReadonlyMap<string, LeadIconPack> => {
  const packs = new Map<string, LeadIconPack>([[openChamberLeadIconPack.id, openChamberLeadIconPack]]);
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

const builtinOnly = compileLeadIconPacks([], null);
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
