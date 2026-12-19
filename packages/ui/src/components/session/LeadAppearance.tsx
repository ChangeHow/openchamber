import React from 'react';
import { Popover } from '@base-ui/react/popover';
import { parseGuestIconRef } from '@openchamber/sdk';
import { Icon } from '@/components/icon/Icon';
import { SETTINGS_FIELD_LABEL_CLASS } from '@/components/sections/shared/SettingsSection';
import { toast } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { dropdownMenuPopupClass } from '@/components/ui/dropdown-menu.styles';
import { GlassRedrawGuard } from '@/components/ui/glass-redraw-guard';
import { SettingsColorField } from '@/components/sections/shared/SettingsColorField';
import { MobileOverlayPanel } from '@/components/ui/MobileOverlayPanel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useIntersectionRows } from '@/hooks/useIntersectionRows';
import { useDeviceInfo } from '@/lib/device';
import { useLeadIconPacks } from '@/lib/guests/lead-icon-packs';
import { useI18n, type I18nKey } from '@/lib/i18n';
import { derivedLeadAvatar, isLeadBotKey, LEAD_COLOR_KEYS, leadColorValue, leadIconForPack, shuffledLeadAvatar, type LeadAvatar, type LeadColorKey } from '@/lib/leadAvatar';
import { leadIconCandidate, openChamberLeadIconPack, type LeadIconPack } from '@/lib/leadIconPack';
import type { Session } from '@/lib/opencode/model';
import { getLeadAvatar, getLeadMarkAt } from '@/lib/sessionLead';
import { useHeightMorph } from '@/lib/motion/useSizeMorph';
import { cn } from '@/lib/utils';
import { useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useShownLeadAvatar } from '@/sync/lead-avatar-picks';
import { pickLeadAvatar } from '@/sync/session-lead';
import { LeadIconGlyph } from './LeadAvatarIcon';
import { closeLeadAppearance, useLeadAppearanceRequest, type LeadAppearanceRequest } from './leadAppearanceRequest';

const colorLabelKey = (key: LeadColorKey): I18nKey => `sessions.leadAppearance.colorToken.${key}` as const;

const BOT_CELL_CLASS = 'flex h-8 w-8 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--interactive-focus-ring)]';

function LeadAppearancePicker<Key extends string>({ avatar, pack, onPick, colorEditable = true }: {
  avatar: LeadAvatar<Key>;
  pack: LeadIconPack<Key>;
  onPick: (next: LeadAvatar<Key>) => void;
  colorEditable?: boolean;
}): React.ReactNode {
  const { t } = useI18n();
  const presets = LEAD_COLOR_KEYS.map((key) => ({ value: key, paint: leadColorValue(key), title: t(colorLabelKey(key)), label: t(colorLabelKey(key)) }));
  const iconPaint = pack.randomColor && avatar.color ? leadColorValue(avatar.color) : undefined;
  const isExternal = pack.id !== openChamberLeadIconPack.id;
  const gridScroll = React.useRef<HTMLDivElement>(null);
  const observe = useIntersectionRows(gridScroll, isExternal, 32);
  return (
    <div className="space-y-4">
      {pack.randomColor && colorEditable ? <div className="space-y-2">
        <div className={SETTINGS_FIELD_LABEL_CLASS}>{t('sessions.leadAppearance.color')}</div>
        <SettingsColorField
          value={avatar.color ?? ''}
          onChange={(color) => onPick({ icon: avatar.icon, color: color || null })}
          presets={presets}
          hexAlways
          labels={{
            empty: t('sessions.leadAppearance.colorNone'),
            swatch: (color) => color,
            custom: t('sessions.leadAppearance.colorCustomAria'),
            hex: t('sessions.leadAppearance.colorHexAria'),
          }}
        />
      </div> : null}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className={SETTINGS_FIELD_LABEL_CLASS}>{t('sessions.leadAppearance.symbol')}</div>
          <Button type="button" size="xs" variant="ghost" onClick={() => onPick(shuffledLeadAvatar(avatar, Math.random, pack))}>
            <Icon name="shuffle" className="size-3.5" />
            {t('sessions.leadAppearance.shuffle')}
          </Button>
        </div>
        <div ref={gridScroll} className={cn('grid grid-cols-8 gap-1', isExternal && 'max-h-48 overflow-y-auto [scrollbar-gutter:stable]')}>
          {pack.candidates.map((key) => {
            const asset = pack.icons.get(key);
            if (!asset) return null;
            const selected = key === avatar.icon;
            const label = !isExternal && isLeadBotKey(key)
              ? t(`sessions.leadAppearance.bot.${key}`)
              : parseGuestIconRef(key)?.iconId ?? key;
            return (
              <Tooltip key={key}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onPick({ icon: key, color: avatar.color })}
                    aria-pressed={selected}
                    aria-label={label}
                    className={cn(BOT_CELL_CLASS, selected ? 'bg-interactive-selection text-interactive-selection-foreground' : 'text-foreground hover:bg-[var(--interactive-hover)]')}
                  >
                    <LeadPickerGlyph
                      asset={asset}
                      tintImage={pack.randomColor}
                      color={asset.kind !== 'sprite' ? iconPaint : undefined}
                      observe={isExternal ? observe : undefined}
                    />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>{label}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function LeadPickerGlyph({ observe, asset, ...props }: Pick<React.ComponentProps<typeof LeadIconGlyph>, 'asset' | 'color' | 'tintImage'> & {
  observe?: ReturnType<typeof useIntersectionRows>;
}) {
  const [visible, setVisible] = React.useState(false);
  const marker = React.useCallback((node: HTMLSpanElement | null) => {
    if (node && observe) return observe(node, setVisible);
  }, [observe]);
  return observe ? (
    <span ref={marker} className="flex size-[80%] items-center justify-center">
      {visible ? <LeadIconGlyph asset={asset} {...props} className="size-full" /> : null}
    </span>
  ) : <LeadIconGlyph asset={asset} {...props} className="h-4 w-4" />;
}

function SessionLeadAppearancePicker({ session, at, stored }: { session: Session; at: number; stored: LeadAvatar }): React.ReactNode {
  const { t } = useI18n();
  const avatar = useShownLeadAvatar(session.id, stored, at, session.directory);
  const packs = useLeadIconPacks(session.directory);
  const ref = parseGuestIconRef(avatar.icon);
  const savedPack = ref ? packs.get(`${ref.extensionId}:${ref.packId}`) : openChamberLeadIconPack;
  const available = leadIconCandidate(savedPack, avatar.icon) !== undefined;
  const pack = available && savedPack ? savedPack : openChamberLeadIconPack;
  const shown = available ? avatar : { ...avatar, icon: derivedLeadAvatar(at).icon };
  const save = (next: LeadAvatar) => {
    if (avatar.icon === next.icon && avatar.color === next.color) return;
    pickLeadAvatar(session.id, { at, avatar: next, directory: session.directory }, () => toast.error(t('sessions.leadAppearance.failed')));
  };
  return (
    <div className="space-y-4">
      {packs.size > 1 ? (
        <Select value={pack.id} onValueChange={(id) => {
          const nextPack = packs.get(id);
          const icon = nextPack && leadIconForPack(avatar.icon, nextPack);
          if (icon) save({ icon, color: avatar.color });
        }}>
          <SelectTrigger aria-label={t('sessions.leadAppearance.pack')} className="max-w-full">
            <SelectValue><bdi className="truncate">{pack.name}</bdi></SelectValue>
          </SelectTrigger>
          <SelectContent>
            {[...packs.values()].map((choice) => <SelectItem key={choice.id} value={choice.id}><bdi>{choice.name}</bdi></SelectItem>)}
          </SelectContent>
        </Select>
      ) : null}
      <LeadAppearancePicker key={pack.id} avatar={shown} pack={pack} colorEditable={available} onPick={save} />
    </div>
  );
}

type FocusHandoff = { request: LeadAppearanceRequest | null; interacted: boolean; handedOff: boolean; returnTo: HTMLElement | null };

const outsideMenus = (target: EventTarget | null): HTMLElement | null => (
  target instanceof HTMLElement && !target.closest('[role="menu"]') ? target : null
);

export function LeadAppearanceHost(): React.ReactNode {
  const { t } = useI18n();
  const { isMobile } = useDeviceInfo();
  const request = useLeadAppearanceRequest((state) => state.request);
  const current = request?.isCurrent() ? request : null;
  const held = useGlobalSessionsStore((state) => (request ? state.entityById.get(request.session.id) : undefined));
  const session = current ? held ?? current.session : null;
  const avatar = getLeadAvatar(session);
  const at = getLeadMarkAt(session);
  const picker = session && avatar && at !== null && at === current?.markAt ? <SessionLeadAppearancePicker session={session} at={at} stored={avatar} /> : null;
  const anchor = request?.anchor ?? null;
  const popupRef = React.useRef<HTMLDivElement>(null);
  useHeightMorph(popupRef);
  const focus = React.useRef<FocusHandoff>({ request: null, interacted: false, handedOff: false, returnTo: null });
  const focusFor = (): FocusHandoff => {
    if (focus.current.request !== request) focus.current = { request, interacted: false, handedOff: false, returnTo: null };
    return focus.current;
  };

  if (isMobile || !anchor) {
    return (
      <MobileOverlayPanel open={picker !== null} title={t('sessions.leadAppearance.title')} onClose={closeLeadAppearance}>
        <div className="p-4">{picker}</div>
      </MobileOverlayPanel>
    );
  }

  return (
    <Popover.Root
      open={picker !== null}
      onOpenChange={(open, details) => {
        if (open) return;
        const handoff = focusFor();
        if (details.reason === 'focus-out' && !handoff.interacted && !handoff.handedOff) {
          handoff.handedOff = true;
          handoff.returnTo = outsideMenus(details.event instanceof FocusEvent ? details.event.relatedTarget : null) ?? handoff.returnTo;
          details.cancel();
          return;
        }
        closeLeadAppearance();
      }}
    >
      <Popover.Portal>
        <Popover.Positioner anchor={anchor.at} side={anchor.side} align="start" sideOffset={6} collisionPadding={8} className="z-[120]">
          <Popover.Popup
            ref={popupRef}
            aria-label={t('sessions.leadAppearance.title')}
            className={cn(dropdownMenuPopupClass, 'w-[22.5rem] max-w-[calc(100vw-2rem)] p-3')}
            finalFocus={() => focusFor().returnTo ?? true}
            onFocusCapture={(event) => {
              const handoff = focusFor();
              handoff.returnTo = handoff.returnTo ?? outsideMenus(event.relatedTarget);
            }}
            onPointerDownCapture={() => { focusFor().interacted = true; }}
            onKeyDownCapture={() => { focusFor().interacted = true; }}
          >
            {picker}
            <GlassRedrawGuard />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
