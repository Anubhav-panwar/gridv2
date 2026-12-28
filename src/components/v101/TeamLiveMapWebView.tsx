import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Colors, FontFamily, Radius } from '../theme';
import { TeamRouteMapCanvas } from './V101MapCanvas';
import type { MappedFieldRep, FieldOffice } from '../../services/fieldActivity';

const NativeWebView = WebView as unknown as React.ComponentType<any>;

export interface TeamFieldMapProps {
  reps: MappedFieldRep[];
  selectedId: string;
  offices?: FieldOffice[];
  onSelectRep?: (id: string) => void;
  replayProgress?: number;
  isReplaying?: boolean;
  replayHudText?: string;
  legendText?: string;
  height?: number;
  radiusMetres?: number;
}

type SerializedRepMapData = {
  id: string;
  name: string;
  ini: string;
  st: string;
  trackingStatus?: string;
  where: string;
  dist: string;
  latest?: { lat: number; lng: number } | null;
  route: Array<{ lat: number; lng: number; ts: string }>;
  stops: Array<{ lat: number; lng: number; label: string; idle?: boolean }>;
};

export function serializeMapPayload(
  reps: MappedFieldRep[],
  selectedId: string,
  offices: FieldOffice[],
  radiusMetres: number,
) {
  const repData: SerializedRepMapData[] = reps.map(r => {
    const rawRoute = (r.points || [])
      .map(p => ({ lat: Number(p.latitude), lng: Number(p.longitude), ts: p.timestamp }))
      .filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));

    const visitStops = (r.visitRecords || [])
      .filter(v => v.latitude != null && v.longitude != null)
      .map((v, i) => ({
        lat: Number(v.latitude),
        lng: Number(v.longitude),
        label: `Visit ${i + 1}`,
        idle: false,
      }));
    const idleStops = (r.unplannedStops || [])
      .filter(s => Number.isFinite(Number(s.latitude)) && Number.isFinite(Number(s.longitude)))
      .map(s => ({
        lat: Number(s.latitude),
        lng: Number(s.longitude),
        label: `Stopped ${Math.round(s.minutes)}m`,
        idle: true,
      }));

    const fallbackStopRoute = [...visitStops, ...idleStops].map(s => ({ lat: s.lat, lng: s.lng, ts: '' }));
    const route = rawRoute.length >= 2 ? rawRoute : fallbackStopRoute.length >= 2 ? fallbackStopRoute : rawRoute;

    return {
      id: r.id,
      name: r.name,
      ini: r.ini,
      st: r.st,
      trackingStatus: r.trackingStatus,
      where: r.where,
      dist: r.dist,
      latest: r.latestLatLng
        ? { lat: r.latestLatLng.lat, lng: r.latestLatLng.lng }
        : route.at(-1)
          ? { lat: route.at(-1)!.lat, lng: route.at(-1)!.lng }
          : null,
      route,
      stops: [...visitStops, ...idleStops],
    };
  });

  const officePins = offices
    .filter(o => o.latitude != null && o.longitude != null)
    .map(o => ({
      name: o.name,
      lat: Number(o.latitude),
      lng: Number(o.longitude),
      radius: Number((o as any).geofenceRadiusMetres || radiusMetres || 200),
    }))
    .filter(o => Number.isFinite(o.lat) && Number.isFinite(o.lng));

  return { repData, selectedId, officePins, radiusMetres };
}

function sharedMapColorHelper(): string {
  return `
    function pinColor(st, trackingStatus) {
      if (trackingStatus === 'live' || st === 'visit') return '#1B5E3F';
      if (trackingStatus === 'stationary' || st === 'travel') return '#2F5D8A';
      if (trackingStatus === 'stale' || st === 'idle') return '#C08A1E';
      if (trackingStatus === 'offline' || st === 'off') return '#6B7280';
      return '#6B7280';
    }
    function notify(msg) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(msg));
      }
    }
    function computeBearing(a, b) {
      if (!a || !b) return 0;
      var toRad = Math.PI / 180;
      var lat1 = a.lat * toRad;
      var lat2 = b.lat * toRad;
      var dLng = (b.lng - a.lng) * toRad;
      if (Math.abs(b.lat - a.lat) < 1e-7 && Math.abs(b.lng - a.lng) < 1e-7) return 0;
      var y = Math.sin(dLng) * Math.cos(lat2);
      var x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
      return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    }
    function interpolateRoute(route, progress) {
      if (!route || route.length === 0) return { traveled: [], head: null, bearingDeg: 0 };
      if (route.length === 1) return { traveled: [route[0]], head: route[0], bearingDeg: 0 };
      var p = Math.max(0, Math.min(1, Number(progress)));
      if (p >= 1) {
        var bEnd = computeBearing(route[route.length - 2], route[route.length - 1]);
        return { traveled: route.slice(), head: route[route.length - 1], bearingDeg: bEnd };
      }
      var exactIdx = p * (route.length - 1);
      var idx = Math.floor(exactIdx);
      var nextIdx = Math.min(route.length - 1, idx + 1);
      var frac = exactIdx - idx;
      var a = route[idx];
      var b = route[nextIdx];
      var head = {
        lat: a.lat + (b.lat - a.lat) * frac,
        lng: a.lng + (b.lng - a.lng) * frac,
        ts: b.ts || a.ts,
      };
      var bearing = computeBearing(a, b);
      if (bearing === 0) {
        for (var j = nextIdx; j < route.length; j++) {
          var cand = computeBearing(a, route[j]);
          if (cand !== 0) { bearing = cand; break; }
        }
      }
      var traveled = route.slice(0, idx + 1);
      if (frac > 0.001) traveled.push(head);
      return { traveled: traveled, head: head, bearingDeg: bearing };
    }
  `;
}

function buildGoogleMapsHtml(
  initialPayload: ReturnType<typeof serializeMapPayload>,
  apiKey: string,
  initialReplay: number,
  initialIsReplaying: boolean,
): string {
  const safeJson = JSON.stringify(initialPayload).replace(/<\/script/gi, '<\\/script');
  const safeKey = encodeURIComponent(apiKey);
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #EEF1EA; font-family: sans-serif; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var data = ${safeJson};
    var currentProgress = ${Number.isFinite(initialReplay) ? initialReplay : 1};
    var currentIsReplaying = ${Boolean(initialIsReplaying)};
    var gMap = null;
    var guidePolyline = null;
    var routePolyline = null;
    var replayHaloCircle = null;
    var replayHeadMarker = null;
    var officeLayers = [];
    var stopLayers = [];
    var repMarkers = [];
    var fullRouteCoords = [];
    var lastFitKey = '';
    ${sharedMapColorHelper()}

    window.gm_authFailure = function() {
      notify({ type: 'googleError', reason: 'auth' });
    };

    function clearLayerList(list) {
      while (list.length) {
        var item = list.pop();
        try { item.setMap(null); } catch (e) {}
      }
    }

    function applyReplayVisuals(panIntoView) {
      if (!gMap || !fullRouteCoords.length) return;
      var interp = interpolateRoute(fullRouteCoords, currentProgress);
      var path = interp.traveled.map(function(p) { return { lat: p.lat, lng: p.lng }; });
      if (guidePolyline) {
        guidePolyline.setVisible(currentIsReplaying || currentProgress < 1);
      }
      if (routePolyline) routePolyline.setPath(path);
      var showHead = fullRouteCoords.length > 1 && (currentIsReplaying || currentProgress < 1);
      if (replayHeadMarker && interp.head) {
        var pos = { lat: interp.head.lat, lng: interp.head.lng };
        replayHeadMarker.setPosition(pos);
        replayHeadMarker.setIcon({
          path: window.google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 6.2,
          rotation: interp.bearingDeg || 0,
          fillColor: '#0F4A3A',
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2,
        });
        replayHeadMarker.setVisible(showHead);
        if (replayHaloCircle) {
          replayHaloCircle.setCenter(pos);
          replayHaloCircle.setMap(showHead ? gMap : null);
        }
        if (panIntoView && showHead && gMap.getBounds && !gMap.getBounds().contains(pos)) {
          gMap.panTo(pos);
        }
      }
    }

    function renderMapLayers(shouldRefit) {
      if (!gMap || !window.google || !window.google.maps) return;
      clearLayerList(officeLayers);
      clearLayerList(stopLayers);
      clearLayerList(repMarkers);
      if (guidePolyline) { guidePolyline.setMap(null); guidePolyline = null; }
      if (routePolyline) { routePolyline.setMap(null); routePolyline = null; }
      if (replayHeadMarker) { replayHeadMarker.setMap(null); replayHeadMarker = null; }
      if (replayHaloCircle) { replayHaloCircle.setMap(null); replayHaloCircle = null; }
      fullRouteCoords = [];

      var bounds = new window.google.maps.LatLngBounds();
      var hasBounds = false;
      var extend = function(lat, lng) {
        bounds.extend({ lat: lat, lng: lng });
        hasBounds = true;
      };

      (data.officePins || []).forEach(function(off) {
        var pos = { lat: off.lat, lng: off.lng };
        extend(off.lat, off.lng);
        officeLayers.push(new window.google.maps.Circle({
          map: gMap,
          center: pos,
          radius: off.radius,
          strokeColor: '#0E4A3B',
          strokeOpacity: 0.75,
          strokeWeight: 1.5,
          fillColor: '#0E4A3B',
          fillOpacity: 0.1,
        }));
        officeLayers.push(new window.google.maps.Marker({
          map: gMap,
          position: pos,
          title: off.name + ' (' + off.radius + ' m)',
          icon: {
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: 7,
            fillColor: '#0E4A3B',
            fillOpacity: 1,
            strokeColor: '#FFFFFF',
            strokeWeight: 2,
          },
        }));
      });

      var activeRep = (data.repData || []).find(function(r) { return r.id === data.selectedId; }) || (data.repData || [])[0];
      if (activeRep && activeRep.route && activeRep.route.length > 0) {
        fullRouteCoords = activeRep.route.map(function(p) {
          extend(p.lat, p.lng);
          return { lat: p.lat, lng: p.lng, ts: p.ts };
        });
        guidePolyline = new window.google.maps.Polyline({
          map: gMap,
          path: fullRouteCoords.map(function(p) { return { lat: p.lat, lng: p.lng }; }),
          strokeColor: '#7A998B',
          strokeOpacity: 0,
          strokeWeight: 3,
          visible: currentIsReplaying || currentProgress < 1,
          icons: [{
            icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.75, strokeColor: '#6D8D7F', scale: 3 },
            offset: '0',
            repeat: '12px',
          }],
        });
        routePolyline = new window.google.maps.Polyline({
          map: gMap,
          path: [],
          strokeColor: '#1B5E3F',
          strokeOpacity: 0.94,
          strokeWeight: 4.5,
          zIndex: 3,
        });
        replayHaloCircle = new window.google.maps.Circle({
          map: null,
          center: { lat: fullRouteCoords[0].lat, lng: fullRouteCoords[0].lng },
          radius: 140,
          strokeColor: '#1B5E3F',
          strokeOpacity: 0.45,
          strokeWeight: 1.5,
          fillColor: '#1B5E3F',
          fillOpacity: 0.16,
          zIndex: 8,
        });
        replayHeadMarker = new window.google.maps.Marker({
          map: gMap,
          position: { lat: fullRouteCoords[0].lat, lng: fullRouteCoords[0].lng },
          zIndex: 10,
          visible: false,
        });
      }

      if (activeRep && activeRep.stops) {
        activeRep.stops.forEach(function(s) {
          var pos = { lat: s.lat, lng: s.lng };
          extend(s.lat, s.lng);
          if (!s.idle) {
            stopLayers.push(new window.google.maps.Circle({
              map: gMap,
              center: pos,
              radius: data.radiusMetres || 200,
              strokeColor: '#1B5E3F',
              strokeOpacity: 0.5,
              strokeWeight: 1,
              fillColor: '#1B5E3F',
              fillOpacity: 0.08,
            }));
          }
          stopLayers.push(new window.google.maps.Marker({
            map: gMap,
            position: pos,
            title: s.label,
            icon: {
              path: window.google.maps.SymbolPath.CIRCLE,
              scale: s.idle ? 6.5 : 6,
              fillColor: s.idle ? '#C08A1E' : '#D6A63A',
              fillOpacity: 1,
              strokeColor: '#FFFFFF',
              strokeWeight: 2,
            },
          }));
        });
      }

      (data.repData || []).forEach(function(r) {
        if (!r.latest) return;
        var pos = { lat: r.latest.lat, lng: r.latest.lng };
        extend(r.latest.lat, r.latest.lng);
        var selected = activeRep && r.id === activeRep.id;
        var color = pinColor(r.st, r.trackingStatus);
        var m = new window.google.maps.Marker({
          map: gMap,
          position: pos,
          zIndex: selected ? 4 : 2,
          title: r.name + ' · ' + r.where + ' · ' + r.dist,
          label: {
            text: r.ini,
            color: '#FFFFFF',
            fontSize: '10px',
            fontWeight: '700',
          },
          icon: {
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: selected ? 13 : 11,
            fillColor: color,
            fillOpacity: 1,
            strokeColor: '#FFFFFF',
            strokeWeight: selected ? 2.5 : 2,
          },
        });
        m.addListener('click', function() {
          notify({ type: 'selectRep', id: r.id });
        });
        repMarkers.push(m);
      });

      applyReplayVisuals(false);

      var fitKey = (data.selectedId || '') + ':' + fullRouteCoords.length + ':' + (data.repData || []).length;
      if (hasBounds && (shouldRefit || fitKey !== lastFitKey)) {
        lastFitKey = fitKey;
        gMap.fitBounds(bounds, { top: 28, right: 28, bottom: 28, left: 28 });
        window.google.maps.event.addListenerOnce(gMap, 'idle', function() {
          if (gMap.getZoom() > 16) gMap.setZoom(16);
        });
      }
    }

    window.setReplayProgress = function(progress, isReplaying) {
      currentProgress = Number(progress);
      if (typeof isReplaying === 'boolean') currentIsReplaying = isReplaying;
      applyReplayVisuals(Boolean(currentIsReplaying));
    };

    window.setMapData = function(nextData, progress, isReplaying) {
      data = nextData || data;
      if (typeof progress === 'number') currentProgress = progress;
      if (typeof isReplaying === 'boolean') currentIsReplaying = isReplaying;
      renderMapLayers(false);
    };

    window.adjustMapZoom = function(delta) {
      if (!gMap) return;
      var z = gMap.getZoom();
      if (typeof z === 'number') gMap.setZoom(Math.max(4, Math.min(20, z + delta)));
    };

    window.initGridMap = function() {
      try {
        if (!window.google || !window.google.maps) {
          notify({ type: 'googleError', reason: 'missing' });
          return;
        }
        gMap = new window.google.maps.Map(document.getElementById('map'), {
          center: { lat: 17.385, lng: 78.4867 },
          zoom: 12,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          zoomControl: false,
        });
        renderMapLayers(true);
      } catch (e) {
        notify({ type: 'googleError', reason: 'init' });
      }
    };
  </script>
  <script async defer src="https://maps.googleapis.com/maps/api/js?key=${safeKey}&callback=initGridMap" onerror="notify({ type: 'googleError', reason: 'script' })"></script>
</body>
</html>`;
}

function buildLeafletHtml(
  initialPayload: ReturnType<typeof serializeMapPayload>,
  initialReplay: number,
  initialIsReplaying: boolean,
): string {
  const safeJson = JSON.stringify(initialPayload).replace(/<\/script/gi, '<\\/script');
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #EEF1EA; font-family: sans-serif; }
    .rep-pin {
      width: 28px; height: 28px; border-radius: 14px; border: 2.5px solid #fff;
      color: #fff; font-weight: 700; font-size: 11px;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 6px rgba(0,0,0,0.28);
    }
    .nav-wrap {
      width: 34px; height: 34px; position: relative;
      display: flex; align-items: center; justify-content: center;
    }
    .nav-pulse {
      position: absolute; inset: 1px; border-radius: 17px;
      background: rgba(27, 94, 63, 0.24);
      border: 1.5px solid rgba(27, 94, 63, 0.55);
      animation: navPulse 1.4s ease-out infinite;
    }
    .nav-arrow {
      width: 24px; height: 24px; border-radius: 12px;
      background: #0F4A3A; border: 2px solid #FFFFFF;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 2px 6px rgba(0,0,0,0.34);
      transition: transform 80ms linear;
    }
    @keyframes navPulse {
      0% { transform: scale(0.82); opacity: 0.9; }
      100% { transform: scale(1.38); opacity: 0; }
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var data = ${safeJson};
    var currentProgress = ${Number.isFinite(initialReplay) ? initialReplay : 1};
    var currentIsReplaying = ${Boolean(initialIsReplaying)};
    var map = null;
    var overlayGroup = null;
    var guideLine = null;
    var routeLine = null;
    var replayNavMarker = null;
    var fullRouteObjs = [];
    var lastFitKey = '';
    ${sharedMapColorHelper()}

    function navIconHtml(deg) {
      return '<div class="nav-wrap"><div class="nav-pulse"></div><div class="nav-arrow" style="transform:rotate(' + Math.round(deg || 0) + 'deg)"><svg width="13" height="13" viewBox="0 0 24 24" fill="#FFFFFF"><path d="M12 2L19 20L12 16L5 20Z"/></svg></div></div>';
    }

    function applyReplayVisuals(panIntoView) {
      if (!map || !fullRouteObjs.length) return;
      var interp = interpolateRoute(fullRouteObjs, currentProgress);
      var latLngs = interp.traveled.map(function(p) { return [p.lat, p.lng]; });
      if (guideLine) {
        guideLine.setStyle({ opacity: (currentIsReplaying || currentProgress < 1) ? 0.72 : 0 });
      }
      if (routeLine) routeLine.setLatLngs(latLngs);
      var showHead = fullRouteObjs.length > 1 && (currentIsReplaying || currentProgress < 1);
      if (replayNavMarker && interp.head) {
        var ll = [interp.head.lat, interp.head.lng];
        replayNavMarker.setLatLng(ll);
        var el = replayNavMarker.getElement && replayNavMarker.getElement();
        if (el) {
          el.style.display = showHead ? 'block' : 'none';
          var arrow = el.querySelector('.nav-arrow');
          if (arrow) arrow.style.transform = 'rotate(' + Math.round(interp.bearingDeg || 0) + 'deg)';
        } else {
          replayNavMarker.setIcon(L.divIcon({ className: '', html: navIconHtml(interp.bearingDeg), iconSize: [34, 34], iconAnchor: [17, 17] }));
        }
        if (panIntoView && showHead && map.getBounds && !map.getBounds().contains(ll)) {
          map.panTo(ll, { animate: true, duration: 0.25 });
        }
      }
    }

    function renderLeafletData(shouldRefit) {
      if (!map || !overlayGroup) return;
      overlayGroup.clearLayers();
      guideLine = null;
      routeLine = null;
      replayNavMarker = null;
      fullRouteObjs = [];
      var bounds = [];

      (data.officePins || []).forEach(function (off) {
        bounds.push([off.lat, off.lng]);
        L.circle([off.lat, off.lng], {
          radius: off.radius,
          color: '#0E4A3B',
          fillColor: '#0E4A3B',
          fillOpacity: 0.12,
          weight: 1.5,
          dashArray: '4 4'
        }).addTo(overlayGroup);
        L.circleMarker([off.lat, off.lng], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: '#0E4A3B',
          fillOpacity: 1
        }).bindPopup('<b>' + off.name + '</b><br/>Office (' + off.radius + ' m radius)').addTo(overlayGroup);
      });

      var activeRep = (data.repData || []).find(function (r) { return r.id === data.selectedId; }) || (data.repData || [])[0];
      if (activeRep && activeRep.route && activeRep.route.length > 0) {
        fullRouteObjs = activeRep.route.map(function (p) { return { lat: p.lat, lng: p.lng, ts: p.ts }; });
        var allLatLngs = fullRouteObjs.map(function (p) {
          bounds.push([p.lat, p.lng]);
          return [p.lat, p.lng];
        });
        guideLine = L.polyline(allLatLngs, {
          color: '#6D8D7F',
          weight: 3.5,
          dashArray: '6 6',
          opacity: (currentIsReplaying || currentProgress < 1) ? 0.72 : 0,
        }).addTo(overlayGroup);
        routeLine = L.polyline(allLatLngs, {
          color: '#1B5E3F',
          weight: 4.5,
          opacity: 0.92,
        }).addTo(overlayGroup);
        replayNavMarker = L.marker(allLatLngs[0], {
          zIndexOffset: 900,
          icon: L.divIcon({
            className: '',
            html: navIconHtml(0),
            iconSize: [34, 34],
            iconAnchor: [17, 17],
          }),
        }).addTo(overlayGroup);
      }

      if (activeRep && activeRep.stops) {
        activeRep.stops.forEach(function (s, idx) {
          bounds.push([s.lat, s.lng]);
          if (!s.idle) {
            L.circle([s.lat, s.lng], {
              radius: data.radiusMetres || 200,
              color: '#1B5E3F',
              fillColor: '#1B5E3F',
              fillOpacity: 0.1,
              weight: 1,
              dashArray: '3 3'
            }).addTo(overlayGroup);
          }
          L.circleMarker([s.lat, s.lng], {
            radius: 6,
            color: '#fff',
            weight: 2,
            fillColor: s.idle ? '#C08A1E' : '#D6A63A',
            fillOpacity: 1
          }).bindPopup((idx + 1) + '. ' + s.label).addTo(overlayGroup);
        });
      }

      (data.repData || []).forEach(function (r) {
        if (!r.latest) return;
        bounds.push([r.latest.lat, r.latest.lng]);
        var selected = activeRep && r.id === activeRep.id;
        var icon = L.divIcon({
          className: '',
          html: '<div class="rep-pin" style="background:' + pinColor(r.st, r.trackingStatus) + ';transform:scale(' + (selected ? 1.12 : 0.94) + ')">' + r.ini + '</div>',
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        var m = L.marker([r.latest.lat, r.latest.lng], { icon: icon }).addTo(overlayGroup);
        m.bindPopup('<b>' + r.name + '</b><br/>' + r.where + ' · ' + r.dist);
        m.on('click', function () { notify({ type: 'selectRep', id: r.id }); });
      });

      applyReplayVisuals(false);

      var fitKey = (data.selectedId || '') + ':' + fullRouteObjs.length + ':' + (data.repData || []).length;
      if (bounds.length > 0 && (shouldRefit || fitKey !== lastFitKey)) {
        lastFitKey = fitKey;
        map.fitBounds(bounds, { padding: [26, 26], maxZoom: 16 });
      } else if (bounds.length === 0 && shouldRefit) {
        map.setView([17.385, 78.4867], 12);
      }
    }

    window.setReplayProgress = function(progress, isReplaying) {
      currentProgress = Number(progress);
      if (typeof isReplaying === 'boolean') currentIsReplaying = isReplaying;
      applyReplayVisuals(Boolean(currentIsReplaying));
    };

    window.setMapData = function(nextData, progress, isReplaying) {
      data = nextData || data;
      if (typeof progress === 'number') currentProgress = progress;
      if (typeof isReplaying === 'boolean') currentIsReplaying = isReplaying;
      renderLeafletData(false);
    };

    window.adjustMapZoom = function(delta) {
      if (!map) return;
      if (delta > 0) map.zoomIn(); else map.zoomOut();
    };

    try {
      map = L.map('map', { zoomControl: false, attributionControl: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
      overlayGroup = L.layerGroup().addTo(map);
      renderLeafletData(true);
    } catch (e) {}
  </script>
</body>
</html>`;
}

export function TeamFieldMap({
  reps,
  selectedId,
  offices = [],
  onSelectRep,
  replayProgress = 1,
  isReplaying = false,
  replayHudText,
  legendText,
  height = 240,
  radiusMetres = 200,
}: TeamFieldMapProps) {
  const googleMapsApiKey = (process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '').trim();
  const [mapMode, setMapMode] = useState<'street' | 'schematic'>('street');
  const [googleFailed, setGoogleFailed] = useState(false);
  const [webFailed, setWebFailed] = useState(false);
  const webRef = useRef<any>(null);
  const initialPayloadRef = useRef<ReturnType<typeof serializeMapPayload> | null>(null);
  const initialReplayRef = useRef<{ progress: number; replaying: boolean }>({
    progress: replayProgress,
    replaying: isReplaying,
  });

  const hasGeoPoints = useMemo(
    () =>
      reps.some(r => r.hasLocationPoints || Boolean(r.latestLatLng)) ||
      offices.some(o => o.latitude != null && o.longitude != null),
    [reps, offices],
  );

  const payload = useMemo(
    () => serializeMapPayload(reps, selectedId, offices, radiusMetres),
    [reps, selectedId, offices, radiusMetres],
  );
  const payloadJson = useMemo(
    () => JSON.stringify(payload).replace(/<\/script/gi, '<\\/script'),
    [payload],
  );

  if (!initialPayloadRef.current) {
    initialPayloadRef.current = payload;
  }

  const useGoogleMaps = Boolean(googleMapsApiKey) && !googleFailed;

  // Keep WebView HTML document invariant so RN WebView NEVER reloads/blinks during replay or live updates
  const html = useMemo(() => {
    const seed = initialPayloadRef.current || payload;
    const initP = initialReplayRef.current.progress;
    const initR = initialReplayRef.current.replaying;
    if (useGoogleMaps) {
      return buildGoogleMapsHtml(seed, googleMapsApiKey, initP, initR);
    }
    return buildLeafletHtml(seed, initP, initR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useGoogleMaps, googleMapsApiKey]);

  const webSource = useMemo(() => ({ html }), [html]);

  // Push rep/route/stop/location changes in-place without reloading WebView HTML
  useEffect(() => {
    webRef.current?.injectJavaScript?.(
      `window.setMapData && window.setMapData(${payloadJson}, ${Number(replayProgress)}, ${Boolean(isReplaying)}); true;`,
    );
  }, [payloadJson]);

  // Update route replay head smoothly inside the running WebView
  useEffect(() => {
    webRef.current?.injectJavaScript?.(
      `window.setReplayProgress && window.setReplayProgress(${Number(replayProgress)}, ${Boolean(isReplaying)}); true;`,
    );
  }, [replayProgress, isReplaying]);

  const showStreet = mapMode === 'street' && hasGeoPoints && !webFailed && Platform.OS !== 'web';

  return (
    <View>
      <View style={styles.toggleRow}>
        <Text style={styles.mapTitle}>
          {showStreet ? (useGoogleMaps ? 'Google Maps · Live' : 'Street map · Live') : 'Route overview'}
        </Text>
        <View style={styles.pillGroup}>
          <Pressable
            style={[styles.modePill, showStreet && styles.modePillActive]}
            onPress={() => {
              setWebFailed(false);
              setMapMode('street');
            }}
          >
            <Text style={[styles.modeTxt, showStreet && styles.modeTxtActive]}>
              {googleMapsApiKey && !googleFailed ? 'Google Map' : 'Street map'}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.modePill, !showStreet && styles.modePillActive]}
            onPress={() => setMapMode('schematic')}
          >
            <Text style={[styles.modeTxt, !showStreet && styles.modeTxtActive]}>V101 view</Text>
          </Pressable>
        </View>
      </View>

      {showStreet ? (
        <View style={[styles.webWrap, { height }]}>
          <NativeWebView
            ref={webRef}
            originWhitelist={['*']}
            source={webSource}
            javaScriptEnabled
            domStorageEnabled
            nestedScrollEnabled
            onLoadEnd={() => {
              webRef.current?.injectJavaScript?.(
                `window.setMapData && window.setMapData(${payloadJson}, ${Number(replayProgress)}, ${Boolean(isReplaying)}); true;`,
              );
            }}
            onError={() => setWebFailed(true)}
            onMessage={(e: { nativeEvent?: { data?: string } }) => {
              try {
                const parsed = JSON.parse(e?.nativeEvent?.data || '{}');
                if (parsed?.type === 'selectRep' && parsed.id && onSelectRep) {
                  onSelectRep(String(parsed.id));
                } else if (parsed?.type === 'googleError') {
                  setGoogleFailed(true);
                }
              } catch {}
            }}
          />
          {replayHudText && (isReplaying || replayProgress < 1) ? (
            <View style={styles.replayHud}>
              <View style={styles.replayHudDot} />
              <Text style={styles.replayHudTxt}>{replayHudText}</Text>
            </View>
          ) : null}
          <View style={styles.zoomCol}>
            <Pressable
              style={styles.zoomBtn}
              onPress={() =>
                webRef.current?.injectJavaScript?.('window.adjustMapZoom && window.adjustMapZoom(1); true;')
              }
            >
              <Text style={styles.zoomTxt}>+</Text>
            </Pressable>
            <Pressable
              style={styles.zoomBtn}
              onPress={() =>
                webRef.current?.injectJavaScript?.('window.adjustMapZoom && window.adjustMapZoom(-1); true;')
              }
            >
              <Text style={styles.zoomTxt}>-</Text>
            </Pressable>
          </View>
          {legendText ? (
            <View style={styles.legend}>
              <Text style={styles.legendText}>{legendText}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <TeamRouteMapCanvas
          reps={reps}
          selectedId={selectedId}
          onSelectRep={onSelectRep}
          replayProgress={replayProgress}
          legendText={legendText}
          height={height}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  mapTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12.5,
    color: Colors.text,
  },
  pillGroup: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: Radius.pill,
    padding: 2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  modePillActive: {
    backgroundColor: Colors.primary,
  },
  modeTxt: {
    fontFamily: FontFamily.semibold,
    fontSize: 11,
    color: Colors.textMuted,
  },
  modeTxtActive: {
    color: '#FFF',
  },
  webWrap: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#EEF1EA',
  },
  zoomCol: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    gap: 4,
  },
  zoomBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomTxt: {
    fontFamily: FontFamily.bold,
    fontSize: 16,
    color: Colors.text,
    lineHeight: 18,
  },
  legend: {
    position: 'absolute',
    left: 10,
    bottom: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  legendText: {
    fontFamily: FontFamily.semibold,
    fontSize: 10.5,
    color: Colors.text,
  },
  replayHud: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  replayHudDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  replayHudTxt: {
    fontFamily: FontFamily.monoMedium,
    fontSize: 10.5,
    color: Colors.text,
  },
});
