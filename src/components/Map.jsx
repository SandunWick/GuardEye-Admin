import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { FaLocationCrosshairs } from "react-icons/fa6";

function Map({
  token,
  initialCenter = [79.8612, 6.9271], // [lng, lat]
  initialZoom = 10,
  initialLat,
  initialLng,
  onSelect,
  closeOnSelect = false,
  // Prefer languages
  searchLanguage = 'en',
  // Default to prioritize local results
  searchCountries = 'lk',
  // Optional geofence: if provided, only allow selects inside this circle
  allowedCenterLat,
  allowedCenterLng,
  allowedRadiusMeters,
  drawAllowedCircle = false,
  onBlockedSelect,
  // Optional static markers to display (e.g., base location and existing checkpoints)
  staticMarkers = [], // [{ lat, lng, label?, color? }]
  onStaticMarkerClick,
}) {
  const providedToken = token
    || (typeof import.meta !== 'undefined' ? (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || import.meta.env.VITE_GOOGLE_API_KEY) : '')
    || (typeof localStorage !== 'undefined' ? (localStorage.getItem('GOOGLE_MAPS_API_KEY') || localStorage.getItem('GOOGLE_API_KEY')) : '');

  const containerRef = useRef(null);
  const overlayRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const geocoderRef = useRef(null);
  const allowedCircleRef = useRef(null);
  const staticMarkersRef = useRef([]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    if (!providedToken) return;

    const center = (typeof initialLat === 'number' && typeof initialLng === 'number')
      ? { lat: initialLat, lng: initialLng }
      : { lat: initialCenter[1], lng: initialCenter[0] };

    // Dynamically load Google Maps JS API
    const loadGoogle = () => new Promise((resolve, reject) => {
      if (window.google && window.google.maps) { resolve(window.google); return; }
      const script = document.createElement('script');
      const lang = (searchLanguage || 'en').split(',')[0];
      script.src = `https://maps.googleapis.com/maps/api/js?key=${providedToken}&libraries=places&language=${encodeURIComponent(lang)}&region=${encodeURIComponent(searchCountries || 'lk')}`;
      script.async = true;
      script.onerror = reject;
      script.onload = () => resolve(window.google);
      document.head.appendChild(script);
    });

    let fsChangeHandler = null;
    let trackingBtnRoot = null;
    let mo = null;
    const init = async () => {
      const google = await loadGoogle();
      // Ensure Places library exists (required for Autocomplete suggestions in some environments)
      if (!google.maps.places) {
        if (overlayRef.current) overlayRef.current.textContent = 'Places library not loaded. Enable Places API for your key.';
        return;
      }
      // Fullscreen disabled per request; remove listeners
      const map = new google.maps.Map(containerRef.current, {
        center,
        zoom: initialZoom,
        mapTypeControl: false,
        fullscreenControl: false,
        streetViewControl: false,
        keyboardShortcuts: false,
      });
      mapRef.current = map;

      const geocoder = new google.maps.Geocoder();
      geocoderRef.current = geocoder;

      // Optionally draw an allowed circle (geofence) when center and radius are provided
      const hasAllowed = typeof allowedCenterLat === 'number' && typeof allowedCenterLng === 'number' && typeof allowedRadiusMeters === 'number' && allowedRadiusMeters > 0;
      if (drawAllowedCircle && hasAllowed) {
        try {
          allowedCircleRef.current = new google.maps.Circle({
            map,
            center: { lat: allowedCenterLat, lng: allowedCenterLng },
            radius: allowedRadiusMeters,
            fillColor: '#3b82f6',
            fillOpacity: 0.12,
            strokeColor: '#2563eb',
            strokeOpacity: 0.8,
            strokeWeight: 1,
            clickable: false,
          });
          // Ensure the area is visible
          const bounds = allowedCircleRef.current.getBounds();
          if (bounds) {
            map.fitBounds(bounds);
            // Do not over-zoom
            const z = map.getZoom();
            if (z && z > 17) map.setZoom(17);
          }
        } catch { /* ignore circle errors */ }
      }

      const placeMarker = (lng, lat, withDraggable = true) => {
        if (!markerRef.current) {
          markerRef.current = new google.maps.Marker({ map, draggable: withDraggable });
          markerRef.current.addListener('dragend', async () => {
            const pos = markerRef.current.getPosition();
            const newLng = pos.lng();
            const newLat = pos.lat();
            // enforce allowed area on drag end
            if (isBlocked(newLat, newLng)) {
              try { typeof onBlockedSelect === 'function' && onBlockedSelect(); } catch {}
              // snap back to last valid marker position if available
              const current = markerRef.current.getPosition();
              if (current) {
                const clng = current.lng();
                const clat = current.lat();
                // if current (new) is blocked, try snapping to allowed center instead
                if (hasAllowed) markerRef.current.setPosition({ lng: allowedCenterLng, lat: allowedCenterLat });
              }
              return;
            }
            await reverseGeocodeAndShow(newLng, newLat);
            if (onSelect) onSelect({ lat: Number(newLat.toFixed(6)), lng: Number(newLng.toFixed(6)) });
          });
        }
        markerRef.current.setPosition({ lng, lat });
      };

      const setOverlayText = (text) => {
        if (!overlayRef.current) return;
        overlayRef.current.textContent = text || '';
      };

      const reverseGeocodeAndShow = async (lng, lat) => {
        return new Promise((resolve) => {
          geocoder.geocode({ location: { lat, lng } }, (results, status) => {
            if (status === 'OK' && results && results.length) {
              const label = results[0].formatted_address;
              setOverlayText(label);
              resolve(label);
            } else { setOverlayText(''); resolve(''); }
          });
        });
      };

      // Haversine distance in meters
      const haversineMeters = (lat1, lng1, lat2, lng2) => {
        const toRad = (d) => (d * Math.PI) / 180;
        const R = 6371000;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
      };

      const isBlocked = (lat, lng) => {
        if (!hasAllowed) return false;
        try {
          const dist = haversineMeters(lat, lng, allowedCenterLat, allowedCenterLng);
          return dist > allowedRadiusMeters;
        } catch { return false; }
      };

      const trySelect = async (lat, lng, setMarker = true) => {
        if (isBlocked(lat, lng)) {
          try { typeof onBlockedSelect === 'function' && onBlockedSelect(); } catch {}
          return;
        }
        if (setMarker) placeMarker(lng, lat);
        await reverseGeocodeAndShow(lng, lat);
        if (onSelect) onSelect({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
      };

      // Style toggle control (Roadmap / Satellite)
      (function addStyleToggle() {
        const ctrl = document.createElement('div');
        ctrl.style.cssText = 'display:flex;gap:6px;background:#0b1220;border:1px solid #334155;border-radius:8px;padding:4px;margin:10px;';
        const mkBtn = (label, title) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.title = title;
          b.textContent = label;
          b.style.cssText = 'height:32px;width:32px;background:#0f172a;color:#e5e7eb;border:1px solid #334155;border-radius:6px;cursor:pointer';
          b.onmouseenter = () => { b.style.background = '#111827'; };
          b.onmouseleave = () => { b.style.background = '#0f172a'; };
          return b;
        };
        const streetsBtn = mkBtn('🛣️', 'Roadmap');
        const satBtn = mkBtn('🛰️', 'Satellite');
        streetsBtn.onclick = () => map.setMapTypeId('roadmap');
        satBtn.onclick = () => map.setMapTypeId('hybrid');
        ctrl.appendChild(streetsBtn);
        ctrl.appendChild(satBtn);
        map.controls[google.maps.ControlPosition.TOP_RIGHT].push(ctrl);
      })();

      // Overlay search UI inside container (more reliable in fullscreen)
      const uiOverlay = document.createElement('div');
      uiOverlay.style.cssText = 'position:absolute;left:10px;top:10px;z-index:1000;display:flex;gap:8px;align-items:center;';
      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'Search location';
      input.style.cssText = 'box-sizing:border-box;border:1px solid #334155;border-radius:8px;height:36px;padding:0 10px;background:#0b1220;color:#e5e7eb;min-width:260px;outline:none;';
      uiOverlay.appendChild(input);
      containerRef.current.appendChild(uiOverlay);
      // Prevent map from hijacking typing/scroll events in the search input
      ['keydown','keypress','keyup','wheel','touchstart','touchmove','touchend'].forEach((evt) => {
        input.addEventListener(evt, (e) => { e.stopPropagation(); });
      });
      // Prevent Enter from submitting any outer form
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
        }
      });
      const acOpts = { fields: ['formatted_address','geometry','name'], strictBounds: false, types: ['geocode'] };
      if (searchCountries) acOpts.componentRestrictions = { country: (searchCountries || '').split(',').map(s=>s.trim()).filter(Boolean) };
      const autocomplete = new google.maps.places.Autocomplete(input, acOpts);
      autocomplete.bindTo('bounds', map);
      // Ensure suggestion dropdown appears above map (especially in fullscreen)
      (function ensurePacZIndex() {
        const styleId = 'pac-container-zfix';
        if (!document.getElementById(styleId)) {
          const s = document.createElement('style');
          s.id = styleId;
          s.textContent = `.pac-container{z-index:1000 !important}.pac-container:empty{display:none}.pac-item{background:#0b1220;color:#e5e7eb}.pac-item-query{color:#e5e7eb}`;
          document.head.appendChild(s);
        }
      })();
      // Reparent pac-container into the map container (helps in fullscreen)
      const movePacIntoContainer = () => {
        const pac = document.querySelector('.pac-container');
        const container = containerRef.current;
        if (pac && container && pac.parentElement !== container) {
          try {
            container.appendChild(pac);
            pac.style.zIndex = '1000';
            pac.style.position = 'absolute';
          } catch { /* ignore */ }
        }
      };
      movePacIntoContainer();
      mo = new MutationObserver(() => movePacIntoContainer());
      try { mo.observe(document.body, { childList: true, subtree: true }); } catch { /* ignore */ }
      // no-op: kept for future fullscreen coordination, removed usage to avoid linter issues
      // Do NOT request fullscreen on focus; it can break suggestions by stealing focus mid-typing
      autocomplete.addListener('place_changed', () => {
        const place = autocomplete.getPlace();
        const loc = place && place.geometry && place.geometry.location;
        if (!loc) return;
        const lat = loc.lat();
        const lng = loc.lng();
        map.panTo({ lat, lng });
        map.setZoom(Math.max(map.getZoom(), 15));
        setOverlayText(place.formatted_address || place.name || '');
        if (input && typeof input.blur === 'function') { input.blur(); }
        // Just place marker without selecting - user needs to click to confirm
        if (!isBlocked(lat, lng)) {
          placeMarker(lng, lat);
        }
      });

      // Live location tracking toggle
      let watchId = null;
      const trackingBtn = document.createElement('button');
      trackingBtn.type = 'button';
      trackingBtn.title = 'Toggle live location';
      // Mount React icon inside button
      try {
        const mount = document.createElement('span');
        trackingBtn.appendChild(mount);
        trackingBtnRoot = createRoot(mount);
        trackingBtnRoot.render(<FaLocationCrosshairs size={18} />);
      } catch { /* ignore mount errors */ }
      trackingBtn.style.cssText = 'height:36px;width:36px;background:#0f172a;color:#e5e7eb;border:1px solid #334155;border-radius:8px;cursor:pointer';
      trackingBtn.onmouseenter = () => { trackingBtn.style.background = '#111827'; };
      trackingBtn.onmouseleave = () => { trackingBtn.style.background = '#0f172a'; };
      uiOverlay.appendChild(trackingBtn);

      const updateLiveMarker = (lat, lng) => {
        if (isBlocked(lat, lng)) {
          try { typeof onBlockedSelect === 'function' && onBlockedSelect(); } catch {}
          return;
        }
        placeMarker(lng, lat, true);
        map.panTo({ lat, lng });
        map.setZoom(Math.max(map.getZoom(), 15));
        setOverlayText('Your location');
        if (onSelect) onSelect({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
      };

      const startTracking = () => {
        if (!navigator.geolocation) return;
        try {
          watchId = navigator.geolocation.watchPosition(
            (pos) => {
              const { latitude, longitude } = pos.coords;
              updateLiveMarker(latitude, longitude);
            },
            () => { /* ignore errors */ },
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
          );
          trackingBtn.style.borderColor = '#22c55e';
        } catch { /* ignore */ }
      };
      const stopTracking = () => {
        try { if (watchId !== null) navigator.geolocation.clearWatch(watchId); } catch { /* ignore */ }
        watchId = null;
        trackingBtn.style.borderColor = '#334155';
      };
      trackingBtn.onclick = () => {
        if (watchId === null) startTracking(); else stopTracking();
      };

      // Seed existing marker
      if (typeof initialLat === 'number' && typeof initialLng === 'number') {
        if (!isBlocked(initialLat, initialLng)) {
          placeMarker(initialLng, initialLat);
          reverseGeocodeAndShow(initialLng, initialLat);
        }
      }

      // Click to place marker
      map.addListener('click', (e) => {
        const lat = e.latLng.lat();
        const lng = e.latLng.lng();
        trySelect(lat, lng, true);
      });

      // Render static markers after map is ready
      if (staticMarkers && staticMarkers.length > 0) {
        try {
          const items = Array.isArray(staticMarkers) ? staticMarkers : [];
          items.forEach((item) => {
            const lat = Number(item?.lat);
            const lng = Number(item?.lng);
            if (!isFinite(lat) || !isFinite(lng)) return;
            const color = String(item?.color || '#ef4444');
            const marker = new google.maps.Marker({
              map,
              position: { lat, lng },
              clickable: true,
              title: item?.label ? String(item.label) : undefined,
              icon: {
                path: google.maps.SymbolPath.CIRCLE,
                scale: 10,
                fillColor: color,
                fillOpacity: 0.9,
                strokeColor: '#ffffff',
                strokeWeight: 2,
              }
            });
            if (typeof onStaticMarkerClick === 'function') {
              marker.addListener('click', () => {
                try { onStaticMarkerClick(item); } catch {}
              });
            }
            staticMarkersRef.current.push(marker);
          });
        } catch {}
      }
    };

    init().catch(() => {
      if (overlayRef.current) overlayRef.current.textContent = 'Map failed to load. Check your Google Maps API key.';
    });

    return () => {
      mapRef.current = null;
      markerRef.current = null;
      try { if (allowedCircleRef.current) { allowedCircleRef.current.setMap(null); allowedCircleRef.current = null; } } catch { /* ignore */ }
      try {
        if (staticMarkersRef.current && staticMarkersRef.current.length) {
          staticMarkersRef.current.forEach(m => { try { m.setMap(null); } catch {} });
          staticMarkersRef.current = [];
        }
      } catch { /* ignore */ }
      try { mo && mo.disconnect && mo.disconnect(); } catch { /* ignore */ }
      try { if (fsChangeHandler) document.removeEventListener('fullscreenchange', fsChangeHandler); } catch { /* ignore */ }
      try { trackingBtnRoot && trackingBtnRoot.unmount && trackingBtnRoot.unmount(); } catch { /* ignore */ }
    };
  }, [providedToken, initialCenter, initialZoom, initialLat, initialLng, onSelect, closeOnSelect, searchCountries, searchLanguage, allowedCenterLat, allowedCenterLng, allowedRadiusMeters, drawAllowedCircle, onBlockedSelect]);

  // Render/update static markers whenever input changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const google = (typeof window !== 'undefined' && window.google) ? window.google : null;
    if (!google || !google.maps) return;

    // Clear previous
    try {
      if (staticMarkersRef.current && staticMarkersRef.current.length) {
        staticMarkersRef.current.forEach(m => { try { m.setMap(null); } catch {} });
      }
    } catch {}
    staticMarkersRef.current = [];

    // Draw new set
    const items = Array.isArray(staticMarkers) ? staticMarkers : [];
    items.forEach((item) => {
      const lat = Number(item?.lat);
      const lng = Number(item?.lng);
      if (!isFinite(lat) || !isFinite(lng)) return;
      const color = String(item?.color || '#ef4444');
      const marker = new google.maps.Marker({
        map,
        position: { lat, lng },
        clickable: true,
        title: item?.label ? String(item.label) : undefined,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 10,
          fillColor: color,
          fillOpacity: 0.9,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        }
      });
      if (typeof onStaticMarkerClick === 'function') {
        marker.addListener('click', () => {
          try { onStaticMarkerClick(item); } catch {}
        });
      }
      staticMarkersRef.current.push(marker);
    });
  }, [staticMarkers, onStaticMarkerClick]);

  if (!providedToken) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.6)' }}>
        Map unavailable. Set VITE_GOOGLE_MAPS_API_KEY in client/.env.local or set localStorage key "GOOGLE_MAPS_API_KEY".
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <div ref={overlayRef} style={{ position: 'absolute', left: 12, bottom: 12, right: 12, padding: '8px 12px', borderRadius: 8, background: 'rgba(0,0,0,0.55)', color: 'white', fontSize: 12, lineHeight: 1.4, maxHeight: 80, overflow: 'auto' }} />
    </div>
  );
}

export default Map;

