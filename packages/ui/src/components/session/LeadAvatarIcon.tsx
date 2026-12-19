import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { leadColorValue, type LeadAvatar } from '@/lib/leadAvatar';
import { openChamberLeadIconPack, type LeadIconAsset } from '@/lib/leadIconPack';
import { cn } from '@/lib/utils';
import { useShownLeadAvatar } from '@/sync/lead-avatar-picks';

type GlyphProps = Pick<React.HTMLAttributes<HTMLElement>, 'aria-hidden' | 'aria-label' | 'className' | 'role'> & {
  asset: LeadIconAsset;
  color?: string;
  tintImage?: boolean;
};

export function LeadIconGlyph({ asset, color, tintImage, ...props }: GlyphProps): React.ReactNode {
  if (asset.kind === 'sprite') {
    return <Icon name={asset.name} style={color ? { color } : undefined} {...props} />;
  }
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
          style={{ mask: `url(${JSON.stringify(asset.src)}) center / contain no-repeat` }}
        />
        {asset.detailsSrc ? <img alt="" src={asset.detailsSrc} className="absolute inset-0 size-full object-contain" /> : null}
      </span>
    );
  }
  return (
    <img
      alt=""
      src={asset.src}
      aria-hidden="true"
      {...props}
      className={cn('object-contain', props.className)}
    />
  );
}

type LeadAvatarIconProps = Omit<GlyphProps, 'asset' | 'color' | 'tintImage'> & { sessionId: string; avatar: LeadAvatar };

export function LeadAvatarIcon({ sessionId, avatar: stored, className, ...rest }: LeadAvatarIconProps): React.ReactNode {
  const avatar = useShownLeadAvatar(sessionId, stored);
  const asset = openChamberLeadIconPack.icons.get(avatar.icon);
  return asset ? (
    <LeadIconGlyph
      asset={asset}
      className={cn(className, !avatar.color && 'text-muted-foreground')}
      color={avatar.color ? leadColorValue(avatar.color) : undefined}
      {...rest}
    />
  ) : null;
}
