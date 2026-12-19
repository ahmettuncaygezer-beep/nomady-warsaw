import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { HandoverHub, Listing, NomadyEvent } from '../types';
import { useApp } from '../context/AppContext';
import {
  formatMoney,
  pickLang,
  translateCategory,
  translateEventCategory,
  translateNomadStatus,
} from '../i18n/translations';
import { getAvatarSwatch, getInitials, isRealPhotoAvatar } from './UserAvatar';

export interface LiveNomadMarker {
  id: number;
  name: string;
  avatar_url: string;
  bio: string;
  verified: boolean;
  home_city: string;
  current_district: string;
  current_lat: number;
  current_lng: number;
  location_status: string;
}

interface WarsawMapProps {
  listings?: Listing[];
  nomads?: LiveNomadMarker[];
  events?: NomadyEvent[];
  hubs?: HandoverHub[];
  currentUserId?: number | null;
  hoveredListingId?: number | null;
  priceMode?: 'all' | 'buy' | 'rent';
  center?: [number, number];
  zoom?: number;
  className?: string;
  onSelectListing?: (id: number) => void;
  onMessageNomad?: (nomad: LiveNomadMarker) => void;
  onRsvpEvent?: (eventId: number) => void;
  onPickCoords?: (lat: number, lng: number) => void;
  pickedCoords?: [number, number] | null;
}

const DEFAULT_CENTER: [number, number] = [52.2297, 21.0122];

function buildListingPinIcon(label: string, mode: string, isHovered: boolean): L.DivIcon {
  const bg = isHovered ? '#181614' : mode === 'rent' ? '#F4EFE6' : '#FFFFFF';
  const fg = isHovered ? '#FAF9F6' : '#181614';
  const border = isHovered ? '#1F6B4E' : mode === 'rent' ? '#B58342' : 'rgba(24,22,20,0.18)';

  return L.divIcon({
    className: '',
    html: `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%) ${isHovered ? 'scale(1.12)' : 'scale(1)'};transition:transform .14s ease,background-color .14s ease;display:inline-flex;align-items:center;justify-content:center;padding:5px 10px;border-radius:999px;background:${bg};color:${fg};font-weight:700;font-size:12px;border:1.5px solid ${border};box-shadow:0 4px 12px rgba(20,19,17,0.18);white-space:nowrap;width:max-content;pointer-events:auto;">${label}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncateWords(text: string, maxLen: number): string {
  const clean = String(text || '').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

type ClusterableItem =
  | { kind: 'hub'; lat: number; lng: number; data: HandoverHub }
  | { kind: 'listing'; lat: number; lng: number; data: Listing }
  | { kind: 'nomad'; lat: number; lng: number; data: LiveNomadMarker }
  | { kind: 'event'; lat: number; lng: number; data: NomadyEvent };

const WarsawMapInner: React.FC<WarsawMapProps> = ({
  listings = [],
  nomads = [],
  events = [],
  hubs = [],
  currentUserId = null,
  hoveredListingId = null,
  priceMode = 'all',
  center = DEFAULT_CENTER,
  zoom = 12,
  className = 'h-full w-full',
  onSelectListing,
  onMessageNomad,
  onRsvpEvent,
  onPickCoords,
  pickedCoords,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const listingMarkersRef = useRef<Map<number, { marker: L.Marker; label: string; mode: string }>>(new Map());
  const prevHoveredRef = useRef<number | null>(null);

  const onSelectListingRef = useRef(onSelectListing);
  const onMessageNomadRef = useRef(onMessageNomad);
  const onRsvpEventRef = useRef(onRsvpEvent);
  onSelectListingRef.current = onSelectListing;
  onMessageNomadRef.current = onMessageNomad;
  onRsvpEventRef.current = onRsvpEvent;

  const [currentZoom, setCurrentZoom] = useState(zoom);
  const { lang, currency, siteSettings } = useApp();
  const eurRate = siteSettings?.eur_rate || 4.3;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      listingMarkersRef.current.clear();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView(center, zoom, { animate: true });
    setCurrentZoom(zoom);
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !onPickCoords) return;
    const handler = (e: L.LeafletMouseEvent) => {
      onPickCoords(e.latlng.lat, e.latlng.lng);
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [onPickCoords]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();
    listingMarkersRef.current.clear();

    if (pickedCoords) {
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:28px;height:28px;border-radius:999px;background:#1F6B4E;border:3px solid #FAF9F6;box-shadow:0 6px 16px rgba(20,19,17,0.32)"></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker(pickedCoords, { icon }).addTo(group);
    }

    const renderSingleItem = (item: ClusterableItem, coords: [number, number]) => {
      if (item.kind === 'hub') {
        const h = item.data;
        const hubIcon = L.divIcon({
          className: '',
          html: `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;background:#181614;color:#FAF9F6;font-size:11px;font-weight:700;border:1.5px solid #B58342;box-shadow:0 4px 12px rgba(20,19,17,0.22);white-space:nowrap;width:max-content;"><span style="width:6px;height:6px;border-radius:999px;background:#B58342;display:inline-block"></span>${escapeHtml(h.name.split(' ')[0])}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        const marker = L.marker(coords, { icon: hubIcon });
        marker.bindPopup(
          `<div style="padding:12px 14px">
            <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#2D6A4F;letter-spacing:.08em">${lang === 'pl' ? 'Bezpieczny punkt kampusowy' : 'Safe Campus Hub'}</div>
            <div style="font-weight:700;font-size:14px;color:#181614;margin-top:2px">${escapeHtml(lang === 'pl' ? h.name_pl : h.name)}</div>
            <div style="font-size:12px;color:#57534E;margin-top:4px">${escapeHtml(h.address)}</div>
            <div style="font-size:11px;color:#78716C;margin-top:4px">${escapeHtml(h.transit)} · ${escapeHtml(h.hours)}</div>
          </div>`,
          { className: 'nomady-popup' }
        );
        marker.addTo(group);
        return;
      }

      if (item.kind === 'listing') {
        const l = item.data;
        const isHovered = hoveredListingId === l.id;
        const useRentRate = l.mode === 'rent' || (priceMode === 'rent' && l.mode === 'both' && l.rent_daily_pln > 0);
        const pinMode = useRentRate ? 'rent' : l.mode;
        const priceLabel = useRentRate
          ? `${formatMoney(l.rent_daily_pln, currency, eurRate)}/d`
          : formatMoney(l.price_pln, currency, eurRate);

        const icon = buildListingPinIcon(priceLabel, pinMode, isHovered);
        const title = pickLang(l.title_en, l.title_pl, lang);
        const catLabel = translateCategory(l.category, lang);
        const thumb = l.images?.[0] || '/media/products/prod_01.jpg';
        const popupEl = document.createElement('div');
        L.DomEvent.disableClickPropagation(popupEl);
        L.DomEvent.disableScrollPropagation(popupEl);
        popupEl.innerHTML = `
          <div>
            <img src="${escapeHtml(thumb)}" alt="${escapeHtml(title)}" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/media/products/prod_01.jpg';}" style="width:100%;height:120px;object-fit:cover;display:block" />
            <div style="padding:10px 12px">
              <div style="font-size:11px;font-weight:700;color:#78716C">${escapeHtml(l.district)} · ${escapeHtml(catLabel)}</div>
              <div style="font-size:13.5px;font-weight:700;color:#181614;margin:2px 0 4px;line-height:1.25">${escapeHtml(title)}</div>
              <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px">
                <span style="font-weight:800;font-size:14px;color:#1F6B4E">${escapeHtml(priceLabel)}</span>
                <button type="button" data-open-listing="${l.id}" style="padding:5px 10px;border-radius:999px;background:#181614;color:#FAF9F6;font-size:11px;font-weight:700;border:none;cursor:pointer">${lang === 'pl' ? 'Zobacz' : 'Open'}</button>
              </div>
            </div>
          </div>
        `;
        popupEl.querySelector('[data-open-listing]')?.addEventListener('click', (e) => {
          L.DomEvent.stop(e);
          if (onSelectListingRef.current) onSelectListingRef.current(l.id);
          else window.location.href = `/listing/${l.id}`;
        });

        const marker = L.marker(coords, {
          icon,
          zIndexOffset: isHovered ? 1000 : 10,
        });
        marker.bindPopup(popupEl, { className: 'nomady-popup' });
        marker.addTo(group);
        listingMarkersRef.current.set(l.id, { marker, label: priceLabel, mode: pinMode });
        return;
      }

      if (item.kind === 'nomad') {
        const n = item.data;
        const hasPhoto = isRealPhotoAvatar(n.avatar_url);
        const swatch = getAvatarSwatch(n.name);
        const initials = escapeHtml(getInitials(n.name));
        const markerInner = hasPhoto
          ? `<img src="${escapeHtml(n.avatar_url)}" style="width:100%;height:100%;object-fit:cover" />`
          : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:${swatch};color:#FAF9F6;font-weight:700;font-size:12px">${initials}</div>`;
        const popupAvatar = hasPhoto
          ? `<img src="${escapeHtml(n.avatar_url)}" style="width:40px;height:40px;border-radius:999px;object-fit:cover;border:2px solid #2D6A4F" />`
          : `<div style="width:40px;height:40px;border-radius:999px;display:flex;align-items:center;justify-content:center;background:${swatch};color:#FAF9F6;font-weight:700;font-size:13px;border:2px solid #2D6A4F;flex-shrink:0">${initials}</div>`;

        const avatarIcon = L.divIcon({
          className: '',
          html: `<div class="nomad-live-ring" style="width:36px;height:36px;border-radius:999px;border:2.5px solid #2D6A4F;background:#FAF9F6;overflow:hidden;box-shadow:0 4px 12px rgba(20,19,17,0.22)">${markerInner}</div>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        const statusLabel = translateNomadStatus(n.location_status || '', lang);
        const isSelf = Boolean(currentUserId && currentUserId === n.id);
        const btnLabel = isSelf
          ? lang === 'pl'
            ? 'Zarządzaj pinem'
            : 'Manage Live Pin'
          : lang === 'pl'
            ? 'Napisz wiadomość'
            : 'Message';
        const btnBg = isSelf ? '#2D6A4F' : '#181614';
        const el = document.createElement('div');
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
        el.innerHTML = `
          <div style="padding:12px 14px">
            <div style="display:flex;align-items:center;gap:10px">
              ${popupAvatar}
              <div>
                <div style="font-weight:700;font-size:14px;color:#181614">${escapeHtml(n.name)}</div>
                <div style="font-size:11px;color:#2D6A4F;font-weight:700">● ${escapeHtml(n.current_district)} · ${lang === 'pl' ? 'Na żywo' : 'Live'}</div>
              </div>
            </div>
            <div style="margin-top:8px;padding:6px 10px;border-radius:10px;background:#F2EFE9;font-size:12px;color:#181614;font-weight:600">"${escapeHtml(statusLabel)}"</div>
            <div style="font-size:11.5px;color:#57534E;margin-top:6px;line-height:1.4">${escapeHtml(truncateWords(n.bio || '', 85))}</div>
            ${
              onMessageNomadRef.current
                ? `<button type="button" data-msg-nomad="${n.id}" style="margin-top:10px;width:100%;padding:7px 12px;border-radius:999px;background:${btnBg};color:#FAF9F6;font-size:12px;font-weight:700;border:none;cursor:pointer">${btnLabel}</button>`
                : ''
            }
          </div>
        `;
        el.querySelector('[data-msg-nomad]')?.addEventListener('click', (e) => {
          L.DomEvent.stop(e);
          onMessageNomadRef.current?.(n);
        });
        const marker = L.marker(coords, { icon: avatarIcon, zIndexOffset: 400 });
        marker.bindPopup(el, { className: 'nomady-popup' });
        marker.addTo(group);
        return;
      }

      if (item.kind === 'event') {
        const ev = item.data;
        const catLabel = translateEventCategory(ev.category, lang);
        const evIcon = L.divIcon({
          className: '',
          html: `<div style="position:absolute;left:0;top:0;transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;background:#3E4656;color:#FAF9F6;font-weight:700;font-size:11px;border:2px solid #FAF9F6;box-shadow:0 4px 14px rgba(20,19,17,0.24);white-space:nowrap;width:max-content;">● ${escapeHtml(catLabel)}</div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        const el = document.createElement('div');
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
        const title = pickLang(ev.title_en, ev.title_pl, lang);
        el.innerHTML = `
          <div>
            <img src="${escapeHtml(ev.cover_image)}" alt="${escapeHtml(title)}" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/media/events/ev_01.jpg';}" style="width:100%;height:110px;object-fit:cover;display:block" />
            <div style="padding:10px 12px">
              <div style="font-size:10px;font-weight:700;color:#1F6B4E;text-transform:uppercase">${escapeHtml(ev.district)} · ${escapeHtml(ev.venue)}</div>
              <div style="font-size:13.5px;font-weight:700;color:#181614;margin:2px 0 6px">${escapeHtml(title)}</div>
              <div style="display:flex;align-items:center;justify-content:space-between">
                <span style="font-size:11.5px;color:#57534E">${ev.rsvp_count}/${ev.capacity} ${lang === 'pl' ? 'osób' : 'going'}</span>
                <button type="button" data-rsvp-ev="${ev.id}" style="padding:5px 10px;border-radius:999px;background:#1F6B4E;color:#FAF9F6;font-size:11px;font-weight:700;border:none;cursor:pointer">${lang === 'pl' ? 'Dołącz / Szczegóły' : 'RSVP / Open'}</button>
              </div>
            </div>
          </div>
        `;
        el.querySelector('[data-rsvp-ev]')?.addEventListener('click', (e) => {
          L.DomEvent.stop(e);
          if (onRsvpEventRef.current) onRsvpEventRef.current(ev.id);
          else window.location.href = `/events/${ev.id}`;
        });
        const marker = L.marker(coords, { icon: evIcon, zIndexOffset: 300 });
        marker.bindPopup(el, { className: 'nomady-popup' });
        marker.addTo(group);
      }
    };

    const allItems: ClusterableItem[] = [
      ...hubs.map((h): ClusterableItem => ({ kind: 'hub', lat: h.lat, lng: h.lng, data: h })),
      ...listings.map((l): ClusterableItem => ({ kind: 'listing', lat: l.lat, lng: l.lng, data: l })),
      ...nomads.map((n): ClusterableItem => ({ kind: 'nomad', lat: n.current_lat, lng: n.current_lng, data: n })),
      ...events.map((ev): ClusterableItem => ({ kind: 'event', lat: ev.lat, lng: ev.lng, data: ev })),
    ];

    const shouldCluster = !pickedCoords && allItems.length > 6 && currentZoom <= 13;

    if (shouldCluster) {
      const radiusSq = 66 * 66;
      const clusters: Array<{ cx: number; cy: number; items: ClusterableItem[] }> = [];
      for (const item of allItems) {
        const pt = map.project([item.lat, item.lng], currentZoom);
        let assigned = false;
        for (const cl of clusters) {
          const dx = pt.x - cl.cx;
          const dy = pt.y - cl.cy;
          if (dx * dx + dy * dy <= radiusSq) {
            const count = cl.items.length;
            cl.cx = (cl.cx * count + pt.x) / (count + 1);
            cl.cy = (cl.cy * count + pt.y) / (count + 1);
            cl.items.push(item);
            assigned = true;
            break;
          }
        }
        if (!assigned) {
          clusters.push({ cx: pt.x, cy: pt.y, items: [item] });
        }
      }

      for (const cl of clusters) {
        if (cl.items.length === 1) {
          renderSingleItem(cl.items[0], [cl.items[0].lat, cl.items[0].lng]);
        } else {
          const avgLat = cl.items.reduce((a, b) => a + b.lat, 0) / cl.items.length;
          const avgLng = cl.items.reduce((a, b) => a + b.lng, 0) / cl.items.length;
          const clusterIcon = L.divIcon({
            className: '',
            html: `<div title="${lang === 'pl' ? 'Kliknij, aby powiększyć' : 'Click to zoom in'}" style="width:40px;height:40px;border-radius:999px;background:#181614;color:#FAF9F6;border:2.5px solid #FAF9F6;outline:2px solid #1F6B4E;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(20,19,17,0.32);cursor:pointer;">${cl.items.length}</div>`,
            iconSize: [40, 40],
            iconAnchor: [20, 20],
          });
          const clusterMarker = L.marker([avgLat, avgLng], { icon: clusterIcon, zIndexOffset: 500 });
          clusterMarker.on('click', () => {
            map.flyTo([avgLat, avgLng], Math.min(16, Math.max(14, currentZoom + 2)), { duration: 0.4 });
          });
          clusterMarker.addTo(group);
        }
      }
    } else {
      const seenSlots = new Map<string, number>();
      for (const item of allItems) {
        const slotKey = `${item.lat.toFixed(4)}:${item.lng.toFixed(4)}`;
        const idx = seenSlots.get(slotKey) || 0;
        seenSlots.set(slotKey, idx + 1);
        let lat = item.lat;
        let lng = item.lng;
        if (idx > 0) {
          const angle = idx * 2.39996;
          const dist = 0.00018 * Math.sqrt(idx);
          lat += Math.cos(angle) * dist;
          lng += Math.sin(angle) * dist * 1.4;
        }
        renderSingleItem(item, [lat, lng]);
      }
    }

    prevHoveredRef.current = hoveredListingId ?? null;
  }, [listings, nomads, events, hubs, currentUserId, pickedCoords, lang, currency, eurRate, currentZoom, priceMode]);

  // Dedicated zero-flicker hover sync: updates ONLY the 2 affected listing pins without rebuilding the map
  useEffect(() => {
    const prevId = prevHoveredRef.current;
    if (prevId !== null && prevId !== hoveredListingId) {
      const prevEntry = listingMarkersRef.current.get(prevId);
      if (prevEntry) {
        prevEntry.marker.setIcon(buildListingPinIcon(prevEntry.label, prevEntry.mode, false));
        prevEntry.marker.setZIndexOffset(10);
      }
    }
    if (hoveredListingId !== null && hoveredListingId !== undefined) {
      const nextEntry = listingMarkersRef.current.get(hoveredListingId);
      if (nextEntry) {
        nextEntry.marker.setIcon(buildListingPinIcon(nextEntry.label, nextEntry.mode, true));
        nextEntry.marker.setZIndexOffset(1000);
      }
    }
    prevHoveredRef.current = hoveredListingId ?? null;
  }, [hoveredListingId]);

  return <div ref={containerRef} className={className} />;
};

export const WarsawMap = React.memo(WarsawMapInner);
