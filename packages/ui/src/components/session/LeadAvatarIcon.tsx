import React from 'react';
import { parseGuestIconRef } from '@openchamber/sdk';
import { Icon } from '@/components/icon/Icon';
import { useLeadIconPacks } from '@/lib/guests/lead-icon-packs';
import { derivedLeadAvatar, isLeadBotKey, leadColorValue } from '@/lib/leadAvatar';
import { leadIconCandidate, openChamberLeadIconPack, type LeadIconAsset, type LeadImageSource } from '@/lib/leadIconPack';
import { useRuntimeObjectUrl } from '@/lib/runtimeObjectUrl';
import type { SessionLeadAvatar } from '@/lib/sessionLead';
import { cn } from '@/lib/utils';
import { useShownLeadAvatar } from '@/sync/lead-avatar-picks';

type GlyphProps = Pick<React.HTMLAttributes<HTMLElement>, 'aria-hidden' | 'aria-label' | 'className' | 'role'> & {
  asset: LeadIconAsset;
  color?: string;
  tintImage?: boolean;
  fallback?: React.ReactNode;
};

export function LeadIconGlyph({ asset, color, tintImage, fallback, ...props }: GlyphProps): React.ReactNode {
  if (asset.kind === 'sprite') {
    return <Icon name={asset.name} style={color ? { color } : undefined} {...props} />;
  }
  return <LeadPngGlyph src={asset.src} details={tintImage ? asset.detailsSrc : undefined} color={color} tintImage={tintImage} fallback={fallback} {...props} />;
}

const useLeadImageUrl = (source: LeadImageSource | undefined) => {
  const remote = typeof source === 'object' ? source : null;
  const result = useRuntimeObjectUrl(remote?.path ?? null, remote?.query ?? '', remote?.load, true);
  return typeof source === 'string' ? source : result.url;
};

function LeadPngGlyph({ src, details, color, tintImage, fallback, ...props }: Omit<GlyphProps, 'asset'> & { src: LeadImageSource; details?: LeadImageSource }) {
  const image = useLeadImageUrl(src);
  const detail = useLeadImageUrl(details);
  if (!image) return fallback ?? null;
  if (tintImage) {
    return (
      <span
        aria-hidden="true"
        {...props}
        className={cn('relative inline-block', props.className)}
        style={{ color }}
      >
        <span
          className="absolute inset-0 bg-current"
          style={{ mask: `url(${JSON.stringify(image)}) center / contain no-repeat` }}
        />
        {detail ? <img alt="" src={detail} className="absolute inset-0 size-full object-contain" /> : null}
      </span>
    );
  }
  return (
    <img
      alt=""
      src={image}
      aria-hidden="true"
      {...props}
      className={cn('object-contain', props.className)}
    />
  );
}

type LeadAvatarIconProps = Omit<GlyphProps, 'asset' | 'color' | 'tintImage' | 'fallback'> & { sessionId: string; avatar: SessionLeadAvatar };

function ExtensionLeadAvatarIcon({ directory, icon, packId, fallback, ...props }: Omit<GlyphProps, 'asset' | 'tintImage'> & {
  directory: string;
  icon: string;
  packId: string;
}) {
  const pack = useLeadIconPacks(directory).get(packId);
  const asset = leadIconCandidate(pack, icon);
  return asset && pack ? <LeadIconGlyph
    {...props}
    asset={asset}
    color={pack.randomColor ? props.color : undefined}
    tintImage={pack.randomColor}
    fallback={fallback}
  /> : fallback;
}

export function LeadAvatarIcon({ sessionId, avatar: stored, className, ...rest }: LeadAvatarIconProps): React.ReactNode {
  const avatar = useShownLeadAvatar(sessionId, stored, stored.at, stored.directory);
  const builtin = isLeadBotKey(avatar.icon) ? openChamberLeadIconPack.icons.get(avatar.icon) : undefined;
  const fallbackAsset = builtin ?? openChamberLeadIconPack.icons.get(derivedLeadAvatar(stored.at).icon);
  const color = avatar.color ? leadColorValue(avatar.color) : undefined;
  const fallback = fallbackAsset ? (
    <LeadIconGlyph
      asset={fallbackAsset}
      className={cn(className, !color && 'text-muted-foreground')}
      color={color}
      {...rest}
    />
  ) : null;
  const ref = builtin ? null : parseGuestIconRef(avatar.icon);
  return ref ? <ExtensionLeadAvatarIcon
    {...rest}
    directory={stored.directory}
    icon={avatar.icon}
    packId={`${ref.extensionId}:${ref.packId}`}
    className={cn(className, !color && 'text-muted-foreground')}
    color={color}
    fallback={fallback}
  /> : fallback;
}
