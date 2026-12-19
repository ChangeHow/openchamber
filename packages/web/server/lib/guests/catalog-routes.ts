import fs from 'node:fs/promises';

import { guestToolLinkSettingIds, resolveOpenCodePluginEntry } from '@openchamber/sdk';

import type { Application } from '../shared/http-contracts.js';
import { readGuestAuthStore } from './auth-store.js';
import { listInstalledGuests, toPublicGuest, type InstalledGuest } from './catalog.js';
import { hasErrorMessage } from './input-guards.js';
import { MACHINE_GUEST_ACCESS_VIEW, MACHINE_GUEST_CATALOG_VIEW, machineGuestCatalog } from './machine-catalog.js';
import { toolLinkSettingsOf } from './oauth.js';
import { resolveOpenCodePluginFolder } from './opencode-plugin.js';
import { withGuestUpdate } from './updates.js';

type OpenCodePluginCatalog = {
  delivery: () => string;
  readGlobalEntries: () => { path: string; targets: string[] };
};

const describeOpenCodePlugins = async (guests: InstalledGuest[], opencodePlugins: OpenCodePluginCatalog) => {
  const delivery = opencodePlugins.delivery();
  const withPlugin = guests.filter((guest): guest is InstalledGuest & { opencodePlugin: NonNullable<InstalledGuest['opencodePlugin']> } => !!guest.opencodePlugin);
  if (withPlugin.length === 0) return { delivery, globalConfigPath: null, inGlobalConfig: [] };
  let globalEntries;
  try {
    globalEntries = opencodePlugins.readGlobalEntries();
  } catch (error) {
    console.warn('Could not read the global OpenCode config for the extension list:', (hasErrorMessage(error) ? error.message : undefined) ?? error);
    return { delivery, globalConfigPath: null, inGlobalConfig: [] };
  }
  const { path: globalConfigPath, targets } = globalEntries;
  const inGlobalConfig = [];
  for (const guest of withPlugin) {
    const entry = resolveOpenCodePluginEntry(guest.opencodePlugin);
    const directory = entry ? await resolveOpenCodePluginFolder(fs, guest.packageRoot, entry) : null;
    if (directory && targets.includes(directory)) inGlobalConfig.push(guest.id);
  }
  return { delivery, globalConfigPath, inGlobalConfig };
};

const storedLinkSettings = async (guests: InstalledGuest[], authPath: string) => {
  if (!guests.some((guest) => guestToolLinkSettingIds(guest.tools).length > 0)) return {};
  try {
    return (await readGuestAuthStore(authPath)).guests;
  } catch (error) {
    console.warn('Failed to read extension settings for card links:', (hasErrorMessage(error) ? error.message : undefined) ?? error);
    return {};
  }
};

type GuestCatalogRouteOptions = {
  persistPath: string;
  authPath: string;
  opencodePlugins: OpenCodePluginCatalog;
};

export const registerGuestCatalogRoute = (app: Application, { persistPath, authPath, opencodePlugins }: GuestCatalogRouteOptions) => {
  app.get('/api/guests', async (req, res) => {
    try {
      const guests = await listInstalledGuests({ persistPath });
      if (req.query.view === MACHINE_GUEST_ACCESS_VIEW) {
        const rows = guests.map((guest) => {
          const { id, storageId, enabled, capabilities } = toPublicGuest(guest);
          return { id, storageId, enabled, capabilities };
        });
        return res.json({ guests: rows });
      }
      const stored = await storedLinkSettings(guests, authPath);
      const rows = guests.map((guest) => toPublicGuest(withGuestUpdate(guest, persistPath), toolLinkSettingsOf(stored[guest.id], guest)));
      if (req.query.view === MACHINE_GUEST_CATALOG_VIEW) {
        const body = machineGuestCatalog(rows);
        if (body === null) return res.status(413).json({ error: 'Extension catalog exceeds the machine response limit.' });
        return res.type('application/json').send(body);
      }
      res.json({
        guests: rows,
        opencodePlugins: await describeOpenCodePlugins(guests, opencodePlugins),
      });
    } catch (error) {
      console.error('Failed to list guests:', error);
      res.status(500).json({ error: 'Failed to list guests' });
    }
  });
};
