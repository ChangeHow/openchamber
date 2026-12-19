import fs from 'node:fs/promises';
import path from 'node:path';

import { GUEST_ICON_PACK_IMAGE_BYTES_MAX, GUEST_ICON_PACK_MANIFEST_BYTES_MAX } from '@openchamber/sdk';
import type { GuestIconPack } from '@openchamber/sdk';
import { guestIconPackSchema, guestIconPacksSchema } from '@openchamber/sdk/schemas';

import { isString } from './input-guards.js';

const MIME_BY_EXT = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
};
const isGuestAssetExtension = (extension: string): extension is keyof typeof MIME_BY_EXT => extension in MIME_BY_EXT;

export const resolveGuestAssetPath = async (packageRoot: string, relativePath: string | undefined) => {
  if (!isString(relativePath) || relativePath.includes('\0') || relativePath.includes('\\')) {
    return null;
  }
  const segments = relativePath.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    return null;
  }
  if (relativePath.startsWith('/') || relativePath.includes('://')) {
    return null;
  }

  const rootReal = await fs.realpath(packageRoot);
  const candidate = path.resolve(rootReal, ...segments);
  if (candidate !== rootReal && !candidate.startsWith(rootReal + path.sep)) {
    return null;
  }

  try {
    const resolved = await fs.realpath(candidate);
    if (resolved !== rootReal && !resolved.startsWith(rootReal + path.sep)) {
      return null;
    }
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) {
      return null;
    }
    return resolved;
  } catch {
    return null;
  }
};

export const guestAssetContentType = (filePath: string) => {
  const extension = path.extname(filePath).toLowerCase();
  return isGuestAssetExtension(extension) ? MIME_BY_EXT[extension] ?? null : null;
};

const isGuestFrameContentType = (contentType: string) => (
  contentType.startsWith('text/html') || contentType.startsWith('text/javascript')
);

export const resolveGuestServedFile = async (packageRoot: string, relativePath: string, { hasRuntime = true } = {}) => {
  const filePath = await resolveGuestAssetPath(packageRoot, relativePath);
  const contentType = filePath ? guestAssetContentType(filePath) : null;
  if (contentType && !hasRuntime && isGuestFrameContentType(contentType)) {
    return null;
  }
  return filePath && contentType ? { filePath, contentType } : null;
};

export const readGuestIconPackManifest = async (packageRoot: string, manifestPath: string): Promise<GuestIconPack | null> => {
  const resolved = await resolveGuestAssetPath(packageRoot, manifestPath).catch(() => null);
  if (!resolved) return null;
  try {
    const file = await fs.open(resolved);
    try {
      const { size } = await file.stat();
      if (size === 0 || size > GUEST_ICON_PACK_MANIFEST_BYTES_MAX) return null;
      const bytes = Buffer.alloc(size + 1);
      let length = 0;
      while (length < bytes.length) {
        const { bytesRead } = await file.read(bytes, length, bytes.length - length, length);
        if (bytesRead === 0) break;
        length += bytesRead;
      }
      if (length !== size) return null;
      const parsed = guestIconPackSchema.safeParse(JSON.parse(bytes.toString('utf8', 0, length)));
      if (!parsed.success) return null;
      const pack = parsed.data;
      const folder = path.posix.dirname(manifestPath);
      const fromPackageRoot = (images: Record<string, string>) => Object.fromEntries(
        Object.entries(images).map(([key, image]) => [key, path.posix.join(folder, image)]),
      );
      return { ...pack, icons: fromPackageRoot(pack.icons), ...(pack.details && { details: fromPackageRoot(pack.details) }) };
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
};

const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');

const isGuestIconPackImage = async (packageRoot: string, relativePath: string) => {
  const resolved = await resolveGuestAssetPath(packageRoot, relativePath).catch(() => null);
  if (!resolved || guestAssetContentType(resolved) !== 'image/png') return false;
  try {
    const file = await fs.open(resolved);
    try {
      const { size } = await file.stat();
      if (size <= PNG_SIGNATURE.length || size > GUEST_ICON_PACK_IMAGE_BYTES_MAX) return false;
      const signature = Buffer.alloc(PNG_SIGNATURE.length);
      const { bytesRead } = await file.read(signature, 0, signature.length, 0);
      return bytesRead === signature.length && signature.equals(PNG_SIGNATURE);
    } finally {
      await file.close();
    }
  } catch {
    return false;
  }
};

type IconPackInspection = { ok: true; packs: GuestIconPack[] } | { ok: false; code: 'invalid-manifest'; reason: string };

export const inspectGuestIconPacks = async (packageRoot: string, paths: string[]): Promise<IconPackInspection> => {
  const manifests = await Promise.all(paths.map((file) => readGuestIconPackManifest(packageRoot, file)));
  const packs = guestIconPacksSchema.safeParse(manifests);
  if (!packs.success) {
    return { ok: false, code: 'invalid-manifest', reason: 'Invalid or duplicate icon pack manifest.' };
  }
  const images = new Set(packs.data.flatMap((pack) => [...Object.values(pack.icons), ...Object.values(pack.details ?? {})]));
  for (const image of images) {
    if (!await isGuestIconPackImage(packageRoot, image)) {
      return { ok: false, code: 'invalid-manifest', reason: 'An icon pack image is missing, invalid or too large.' };
    }
  }
  return { ok: true, packs: packs.data };
};
