import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEventHandler, type PointerEvent } from 'react';
import { matchPath, NavLink, useLocation } from 'react-router-dom';

import { Icon, type IconName } from '@/components/icons';

type MobileTab = { path: string; label: string; icon: IconName };
type SlideTarget = { link: HTMLAnchorElement; bounds: DOMRect };
type SlideGesture = {
  pointerId: number;
  x: number;
  y: number;
  timer: number;
  targets: SlideTarget[] | null;
};

const HOLD_DELAY = 180;
const TAP_SLOP = 10;

function linkAt(targets: SlideTarget[], x: number, y: number) {
  return targets.find(({ bounds }) => x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom)?.link;
}

export function MobileTabbar({ showSell, showReview, unreadMessages, onNavigate }: {
  showSell: boolean;
  showReview: boolean;
  unreadMessages: number;
  onNavigate: MouseEventHandler<HTMLAnchorElement>;
}) {
  const { pathname } = useLocation();
  const gesture = useRef<SlideGesture | null>(null);
  const suppressClick = useRef(false);
  const track = useRef<HTMLDivElement>(null);
  const liquidIndicator = useRef<HTMLSpanElement>(null);
  const tabMotion = useRef<Animation[]>([]);
  const previousIndex = useRef<number | null>(null);
  const [previewPath, setPreviewPath] = useState<string | null>(null);

  useEffect(() => () => {
    window.clearTimeout(gesture.current?.timer);
    gesture.current = null;
    tabMotion.current.forEach(animation => animation.cancel());
  }, []);

  const resetGesture = () => {
    window.clearTimeout(gesture.current?.timer);
    gesture.current = null;
    setPreviewPath(null);
  };

  const startGesture = (event: PointerEvent<HTMLElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
    if (!link || gesture.current) return;

    const nav = event.currentTarget;
    const start: SlideGesture = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, timer: 0, targets: null };
    gesture.current = start;
    start.timer = window.setTimeout(() => {
      if (gesture.current !== start || !link.isConnected) return;
      // Keep the hit areas stable while the visible pill expands and slides.
      start.targets = Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href]'), target => ({
        link: target, bounds: target.getBoundingClientRect(),
      }));
      link.setPointerCapture(start.pointerId);
      setPreviewPath(link.pathname);
    }, HOLD_DELAY);
  };

  const moveGesture = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (!current.targets) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > TAP_SLOP) {
        suppressClick.current = true;
        resetGesture();
      }
      return;
    }
    const target = linkAt(current.targets, event.clientX, event.clientY);
    if (target) setPreviewPath(target.pathname);
  };

  const finishGesture = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    resetGesture();
    if (!current.targets) return;
    event.preventDefault();
    suppressClick.current = true;
    const target = linkAt(current.targets, event.clientX, event.clientY);
    if (target?.isConnected) target.click();
  };

  const cancelGesture = (event: PointerEvent<HTMLElement>) => {
    if (gesture.current?.pointerId === event.pointerId) resetGesture();
  };

  const tabs: MobileTab[] = [
    { path: '/', label: 'Home', icon: 'home' },
    { path: '/explore', label: 'Explore', icon: 'compass' },
  ];
  if (showSell) tabs.push({ path: '/inquiries', label: 'Inbox', icon: 'inbox' });
  if (showReview) tabs.push({ path: '/admin', label: 'Review', icon: 'shield' });
  tabs.push({ path: '/profile', label: 'Profile', icon: 'user' });
  const visualIndex = tabs.findIndex(tab => previewPath === null
    ? matchPath({ path: tab.path, end: tab.path === '/' }, pathname)
    : tab.path === previewPath);
  const trackStyle = { '--tab-count': tabs.length, '--tab-index': Math.max(0, visualIndex) } as CSSProperties;

  useLayoutEffect(() => {
    const previous = previousIndex.current;
    previousIndex.current = visualIndex;
    const liquid = liquidIndicator.current;
    const start = liquid && tabMotion.current[0]?.playState === 'running' ? getComputedStyle(liquid).transform : 'none';
    tabMotion.current.forEach(animation => animation.cancel());
    tabMotion.current = [];
    if (!liquid || previous === null || visualIndex < 0 || previous === visualIndex
      || !window.matchMedia('(max-width: 860px) and (prefers-reduced-motion: no-preference)').matches) return;

    const direction = visualIndex > previous ? 1 : -1;
    // CSS fallback for mobile engines without Web Animations support.
    liquid.removeAttribute('data-liquid-fallback');
    if (typeof liquid.animate !== 'function') {
      void liquid.offsetWidth;
      liquid.dataset.liquidFallback = direction > 0 ? 'right' : 'left';
      return;
    }
    const baseColor = getComputedStyle(liquid).backgroundColor;
    const travelColor = 'color-mix(in srgb, var(--leaf) 34%, var(--paper))';
    const origin = direction > 0 ? '26% center' : '74% center';
    const shape = liquid.animate([
      { transform: start, transformOrigin: origin, borderRadius: '999px', backgroundColor: baseColor, easing: 'ease-in', offset: 0 },
      { transform: 'scale(1.46,.72)', transformOrigin: origin, borderRadius: direction > 0
        ? '78% 30% 48% 65% / 60% 65% 42% 40%'
        : '30% 78% 65% 48% / 65% 60% 40% 42%', backgroundColor: travelColor, offset: .28, easing: 'ease-out' },
      { transform: 'scale(1.12,.9)', transformOrigin: origin, borderRadius: direction > 0
        ? '62% 40% 48% 60% / 55% 60% 45% 45%'
        : '40% 62% 60% 48% / 60% 55% 45% 45%', backgroundColor: travelColor, offset: .58, easing: 'ease-out' },
      { transform: 'scale(.96,1.05)', transformOrigin: origin, borderRadius: '999px', offset: .82, easing: 'ease-out' },
      { transform: 'none', transformOrigin: origin, borderRadius: '999px', backgroundColor: baseColor, offset: 1 },
    ], { duration: 650, easing: 'linear' });
    tabMotion.current.push(shape);

    const active = track.current?.querySelector('[data-highlighted="true"]');
    const layers = [
      { node: active?.querySelector('.site-tabbar__icon'), offset: 6, duration: 300 },
      { node: active?.querySelector('.site-tabbar__label'), offset: 11, duration: 380 },
    ];
    for (const { node, offset, duration } of layers) {
      if (!node || typeof node.animate !== 'function') continue;
      tabMotion.current.push(node.animate([
        { transform: `translateX(${-direction * offset}px)` },
        { transform: 'translateX(0)' },
      ], { duration, easing: 'cubic-bezier(.2,.8,.2,1)' }));
    }
  }, [visualIndex]);

  return <nav className="tabbar site-tabbar" aria-label="Primary" data-sliding={previewPath !== null}
    onPointerDown={startGesture} onPointerMove={moveGesture} onPointerUp={finishGesture}
    onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture}
    onPointerLeave={event => { if (!gesture.current?.targets) cancelGesture(event); }}
    onContextMenu={event => { if (gesture.current) event.preventDefault(); }}
    onClickCapture={event => {
      // A captured pointer can still generate a native click on the starting link.
      if (suppressClick.current && event.detail !== 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}>
    <div ref={track} className="site-tabbar__tabs" data-selected={visualIndex >= 0} style={trackStyle}>
      <span className="site-tabbar__indicator" aria-hidden="true">
        <span ref={liquidIndicator} className="site-tabbar__liquid" />
      </span>
      {tabs.map(({ path, label, icon }, index) => {
        const hasUnread = path === '/inquiries' && unreadMessages > 0;
        const highlighted = index === visualIndex;
        return <NavLink key={path} to={path} end={path === '/'} onClick={onNavigate} draggable={false}
          data-highlighted={highlighted}
          aria-label={hasUnread ? `Inbox, ${unreadMessages} unread ${unreadMessages === 1 ? 'message' : 'messages'}` : label}>
          <span className="site-tabbar__icon" aria-hidden="true">
            <Icon name={highlighted && path === '/' ? 'homeSolid' : icon} size={22} />
            {hasUnread && <span className="site-tabbar__badge">{unreadMessages > 99 ? '99+' : unreadMessages}</span>}
          </span>
          <span className="site-tabbar__label" aria-hidden="true">{label}</span>
        </NavLink>;
      })}
    </div>
    {showSell && <NavLink to="/dashboard" onClick={onNavigate} className="site-tabbar__sell" draggable={false}
      data-preview={previewPath === '/dashboard'}>
      <Icon name="plus" size={24} /><span>Sell</span>
    </NavLink>}
  </nav>;
}
