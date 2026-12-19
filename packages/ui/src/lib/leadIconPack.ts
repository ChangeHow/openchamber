import { parseGuestIconRef } from '@openchamber/sdk';
import type { GuestIconPack } from '@openchamber/sdk';
import type { IconName } from '@/components/icon/icons';
import { iconSpriteData } from '@/components/icon/sprite';

type LeadIconManifest<Key extends string> = Omit<GuestIconPack, 'icons' | 'details' | 'leadAppearance'> & {
  icons: Record<Key, string>;
  details?: Partial<Record<NoInfer<Key>, string>>;
  leadAppearance: Omit<GuestIconPack['leadAppearance'], 'icons'> & { icons?: readonly NoInfer<Key>[] };
};

export type LeadImageSource = { path: string; query: string; load?: () => Promise<Response> };

export type LeadIconAsset = { kind: 'sprite'; name: IconName } | { kind: 'png'; src: LeadImageSource; detailsSrc?: LeadImageSource };

export type LeadIconPack<Key extends string = string> = {
  id: string;
  name: string;
  icons: ReadonlyMap<Key, LeadIconAsset>;
  candidates: readonly Key[];
  randomColor: boolean;
};

const isSpriteIcon = (name: string): name is IconName => Object.hasOwn(iconSpriteData, name);

export function loadLeadIconPack<Key extends string>(
  manifest: LeadIconManifest<Key>,
  resolveImage?: (path: string) => LeadImageSource | undefined,
): LeadIconPack<Key> {
  const icons = new Map<Key, LeadIconAsset>();
  for (const key in manifest.icons) {
    if (!Object.hasOwn(manifest.icons, key)) continue;
    const resource = manifest.icons[key];
    if (!resolveImage && isSpriteIcon(resource)) {
      icons.set(key, { kind: 'sprite', name: resource });
      continue;
    }
    const src = resolveImage?.(resource);
    if (!src) throw new Error(`Missing resource for ${manifest.id}/${key}: ${resource}`);
    const detail = manifest.details?.[key];
    const detailsSrc = detail === undefined ? undefined : resolveImage?.(detail);
    if (detail !== undefined && !detailsSrc) throw new Error(`Missing detail resource for ${manifest.id}/${key}: ${detail}`);
    icons.set(key, { kind: 'png', src, detailsSrc });
  }
  const candidates = [...new Set(manifest.leadAppearance.icons ?? icons.keys())];
  if (candidates.some((key) => !icons.has(key))) {
    throw new Error(`Unknown Lead appearance icon in ${manifest.id}`);
  }
  return { id: manifest.id, name: manifest.name, icons, candidates, randomColor: manifest.leadAppearance.randomColor };
}

const leadIconCandidate = (pack: LeadIconPack | undefined, key: string): LeadIconAsset | undefined => (
  pack?.candidates.includes(key) ? pack.icons.get(key) : undefined
);

export const findLeadIconInPacks = (
  packs: ReadonlyMap<string, LeadIconPack>,
  icon: string,
): { pack: LeadIconPack; asset: LeadIconAsset } | null => {
  const ref = parseGuestIconRef(icon);
  if (ref) {
    const pack = packs.get(`${ref.extensionId}:${ref.packId}`);
    const asset = leadIconCandidate(pack, icon);
    return pack && asset ? { pack, asset } : null;
  }
  for (const pack of packs.values()) {
    const asset = leadIconCandidate(pack, icon);
    if (asset) return { pack, asset };
  }
  return null;
};
