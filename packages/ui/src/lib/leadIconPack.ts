import openChamberManifest from '@openchamber-icons/openchamber/manifest.json';
import type { IconName } from '@/components/icon/icons';
import { iconSpriteData } from '@/components/icon/sprite';

type LeadIconManifest<Key extends string> = {
  id: string;
  name: string;
  icons: Record<Key, string>;
  details?: Partial<Record<NoInfer<Key>, string>>;
  leadAppearance: { randomColor: boolean; icons?: readonly NoInfer<Key>[] };
};

export type LeadIconAsset = { kind: 'sprite'; name: IconName } | { kind: 'png'; src: string; detailsSrc?: string };

export type LeadIconPack<Key extends string = string> = {
  id: string;
  name: string;
  icons: ReadonlyMap<Key, LeadIconAsset>;
  candidates: readonly Key[];
  randomColor: boolean;
};

const isSpriteIcon = (name: string): name is IconName => Object.hasOwn(iconSpriteData, name);

const relativePng = /^(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.png$/i;

export function loadLeadIconPack<Key extends string>(
  manifest: LeadIconManifest<Key>,
  imageUrls: Readonly<Record<string, string>> = {},
): LeadIconPack<Key> {
  const icons = new Map<Key, LeadIconAsset>();
  for (const key in manifest.icons) {
    if (!Object.hasOwn(manifest.icons, key)) continue;
    const resource = manifest.icons[key];
    if (isSpriteIcon(resource)) {
      icons.set(key, { kind: 'sprite', name: resource });
    } else if (relativePng.test(resource) && Object.hasOwn(imageUrls, resource) && imageUrls[resource]) {
      const detail = manifest.details?.[key];
      if (detail !== undefined && (!relativePng.test(detail) || !Object.hasOwn(imageUrls, detail) || !imageUrls[detail])) {
        throw new Error(`Missing detail resource for ${manifest.id}/${key}: ${detail}`);
      }
      icons.set(key, {
        kind: 'png',
        src: imageUrls[resource],
        detailsSrc: detail === undefined ? undefined : imageUrls[detail],
      });
    } else {
      throw new Error(`Missing resource for ${manifest.id}/${key}: ${resource}`);
    }
  }
  const candidates = [...new Set(manifest.leadAppearance.icons ?? icons.keys())];
  if (candidates.some((key) => !icons.has(key))) {
    throw new Error(`Unknown Lead appearance icon in ${manifest.id}`);
  }
  return { id: manifest.id, name: manifest.name, icons, candidates, randomColor: manifest.leadAppearance.randomColor };
}

export const openChamberLeadIconPack = loadLeadIconPack(openChamberManifest);
