import { z } from 'zod';

import {
  GUEST_ICON_PACKS_MAX,
  GUEST_ICON_PACK_ICONS_MAX,
  GUEST_PROVIDER_LOGOS_MAX,
  ICON_PACK_KEY,
  isGuestProviderLogoPath,
  isOpenCodeProviderId,
  isSafeAssetPath,
  type GuestIconPack,
} from './manifest.ts';

export const guestProviderLogosSchema = z.record(z.string().refine(isOpenCodeProviderId), z.string().trim().refine(isGuestProviderLogoPath))
  .refine((logos) => {
    const count = Object.keys(logos).length;
    return count >= 1 && count <= GUEST_PROVIDER_LOGOS_MAX;
  });

const uniqueNames = (names: string[]) => new Set(names).size === names.length;
export const iconPackPath = z.string().max(500).refine((path) => (
  isSafeAssetPath(path) && path.split('/').length <= 17 && !path.includes('/.')
), 'Expected a package file with at most 16 directories and no hidden names');
const iconKey = z.string().regex(ICON_PACK_KEY);
const iconImages = z.unknown()
  .refine((value) => !value || !Object.hasOwn(value, '__proto__'), 'Invalid icon key')
  .pipe(z.record(iconKey, iconPackPath.regex(/\.png$/i)))
  .refine((images) => Object.keys(images).length <= GUEST_ICON_PACK_ICONS_MAX, 'Too many images');

export const guestIconPackSchema = z.strictObject({
  id: iconKey,
  name: z.string().trim().min(1).max(128),
  icons: iconImages.refine((images) => Object.keys(images).length > 0, 'Declare at least one icon'),
  details: iconImages.optional(),
  leadAppearance: z.strictObject({
    randomColor: z.boolean(),
    icons: z.array(iconKey).min(1).max(GUEST_ICON_PACK_ICONS_MAX).refine(uniqueNames, 'Duplicate icon').optional(),
  }),
}).superRefine((pack, ctx) => {
  for (const key of Object.keys(pack.details ?? {})) {
    if (!Object.hasOwn(pack.icons, key)) ctx.addIssue({ code: 'custom', path: ['details', key], message: 'Unknown icon' });
  }
  pack.leadAppearance.icons?.forEach((key, index) => {
    if (!Object.hasOwn(pack.icons, key)) ctx.addIssue({ code: 'custom', path: ['leadAppearance', 'icons', index], message: `Unknown icon ${key}` });
  });
}) satisfies z.ZodType<GuestIconPack>;

export const guestIconPacksSchema = z.array(guestIconPackSchema).min(1).max(GUEST_ICON_PACKS_MAX)
  .refine((packs) => uniqueNames(packs.map((pack) => pack.id)), 'Duplicate icon pack id');
