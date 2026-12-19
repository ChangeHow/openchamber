import React from 'react';
import { useLatestRef } from '@/hooks/useLatestRef';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { captureRuntimeInstance, subscribeRuntimeEndpointChanged, subscribeRuntimeEndpointWillChange } from '@/lib/runtime-switch';
import { toDataUrl } from '@/lib/guests/relay-document';

const CACHE_LIMIT = 200;

const RASTER_IMAGE = /^image\/(?:png|jpeg|webp|gif)\b/;

type CacheEntry = {
  consumers: number;
  controller: AbortController;
  url?: string;
  promise?: Promise<string | null>;
};

const cache = new Map<string, CacheEntry>();
let cacheGeneration = 0;
const assetGeneration = () => cacheGeneration;

const release = (entry: CacheEntry): void => {
  if (entry.promise) entry.controller.abort();
  if (entry.url) URL.revokeObjectURL?.(entry.url);
};

subscribeRuntimeEndpointWillChange(({ runtimeKey, previousRuntimeKey }) => {
  if (runtimeKey === previousRuntimeKey) return;
  cacheGeneration += 1;
  for (const entry of cache.values()) release(entry);
  cache.clear();
});

const trimCache = (): void => {
  if (cache.size <= CACHE_LIMIT) return;
  for (const [key, entry] of cache) {
    if (entry.consumers > 0 || entry.promise) continue;
    release(entry);
    cache.delete(key);
    if (cache.size <= CACHE_LIMIT) return;
  }
};

const acquireObjectUrl = (key: string, load: (signal: AbortSignal) => Promise<Response>): CacheEntry => {
  const existing = cache.get(key);
  if (existing) {
    existing.consumers += 1;
    return existing;
  }
  const isCurrent = captureRuntimeInstance();
  const controller = new AbortController();
  const entry: CacheEntry = { consumers: 1, controller };
  cache.set(key, entry);
  entry.promise = load(controller.signal)
    .then(async (response) => {
      if (!response.ok) return null;
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
      const blob = await response.blob();
      if (controller.signal.aborted || !isCurrent()) return null;
      const url = RASTER_IMAGE.test(blob.type) ? URL.createObjectURL(blob) : await toDataUrl(blob);
      if (controller.signal.aborted || !isCurrent()) return null;
      entry.url = url;
      return url;
    })
    .catch(() => null)
    .finally(() => {
      entry.promise = undefined;
      if (cache.get(key) === entry && !entry.url) cache.delete(key);
      trimCache();
    });
  return entry;
};

export type RuntimeObjectUrl = {
  url: string | null;
  failed: boolean;
};

const fetchImage = (path: string, query: string): Promise<Response> => runtimeFetch(path, {
  method: 'GET',
  headers: { Accept: 'image/*' },
  query: new URLSearchParams(query),
});

export const useRuntimeObjectUrl = (
  path: string | null, query: string, load?: (signal: AbortSignal) => Promise<Response>, releaseWhenUnused = false,
): RuntimeObjectUrl => {
  const generation = React.useSyncExternalStore(subscribeRuntimeEndpointChanged, assetGeneration, assetGeneration);
  const key = path ? JSON.stringify([generation, path, query, releaseWhenUnused]) : null;
  const loadRef = useLatestRef(load);
  const [state, setState] = React.useState<(RuntimeObjectUrl & { key: string | null }) | null>(null);

  React.useEffect(() => {
    const settle = (url: string | null, failed: boolean) => setState((previous) => (
      previous?.key === key && previous.url === url && previous.failed === failed ? previous : { key, url, failed }
    ));
    if (!key || !path) {
      settle(null, false);
      return;
    }

    const entry = acquireObjectUrl(key, loadRef.current ?? (() => fetchImage(path, query)));
    let cancelled = false;
    settle(entry.url ?? null, false);
    void entry.promise?.then((url) => {
      if (!cancelled) settle(url, url === null);
    });

    return () => {
      cancelled = true;
      entry.consumers -= 1;
      if (entry.consumers === 0 && releaseWhenUnused && cache.get(key) === entry) {
        cache.delete(key);
        release(entry);
      }
      trimCache();
    };
  }, [key, loadRef, path, query, releaseWhenUnused]);

  return state?.key === key ? state : { url: key ? cache.get(key)?.url ?? null : null, failed: false };
};
