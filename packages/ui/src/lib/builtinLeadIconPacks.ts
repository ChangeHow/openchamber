import openChamberManifest from '@openchamber-icons/openchamber/manifest.json';
import { loadLeadIconPack, type LeadIconPack } from './leadIconPack';

const packs = new Map<string, LeadIconPack>();

const register = <Key extends string>(pack: LeadIconPack<Key>): LeadIconPack<Key> => {
  packs.set(pack.id, pack);
  return pack;
};

export const defaultLeadIconPack = register(loadLeadIconPack(openChamberManifest));

export const getBuiltInLeadIconPacks = (): ReadonlyMap<string, LeadIconPack> => packs;
