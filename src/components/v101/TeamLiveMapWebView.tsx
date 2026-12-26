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
        : rawRoute.at(-1)
          ? { lat: rawRoute.at(-1)!.lat, lng: rawRoute.at(-1)!.lng }
          : null,
      route: rawRoute,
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
    function sliceRoute(route, progress) {
      if (!route || route.length <= 1 || progress >= 1) return route || [];
      var count = Math.max(1, Math.min(route.length, Math.round(route.length * Math.max(0.05, progress))));
      return route.slice(0, count);
    }
  `;
}

function buildGoogleMapsHtml(
  payload: ReturnType<typeof serializeMapPayload>,
  apiKey: string,
  initialReplay: number,
): string {
  const safeJson = JSON.stringify(payload).replace(/<\/script/gi, '<\\/script');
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
    var gMap = null;
    var routePolyline = null;
    var replayHeadMarker = null;
    var fullRouteCoords = [];
    ${sharedMapColorHelper()}

    window.gm_authFailure = function() {
      notify({ type: 'googleError', reason: 'auth' });
    };

    window.setReplayProgress = function(progress) {
      currentProgress = progress;
      if (!gMap || !fullRouteCoords.length) return;
      var sliced = sliceRoute(fullRouteCoords, progress);
      if (routePolyline) routePolyline.setPath(sliced);
      if (replayHeadMarker && sliced.length) {
        var head = sliced[sliced.length - 1];
        replayHeadMarker.setPosition(head);
        replayHeadMarker.setVisible(progress < 1 || fullRouteCoords.length > 1);
      }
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

        var bounds = new window.google.maps.LatLngBounds();
        var hasBounds = false;
        var extend = function(lat, lng) {
          bounds.extend({ lat: lat, lng: lng });
          hasBounds = true;
        };

        data.officePins.forEach(function(off) {
          var pos = { lat: off.lat, lng: off.lng };
          extend(off.lat, off.lng);
          new window.google.maps.Circle({
            map: gMap,
            center: pos,
            radius: off.radius,
            strokeColor: '#0E4A3B',
            strokeOpacity: 0.75,
            strokeWeight: 1.5,
            fillColor: '#0E4A3B',
            fillOpacity: 0.1,
          });
          new window.google.maps.Marker({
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
          });
        });

        var activeRep = data.repData.find(function(r) { return r.id === data.selectedId; }) || data.repData[0];
        if (activeRep && activeRep.route && activeRep.route.length > 0) {
          fullRouteCoords = activeRep.route.map(function(p) {
            extend(p.lat, p.lng);
            return { lat: p.lat, lng: p.lng };
          });
          routePolyline = new window.google.maps.Polyline({
            map: gMap,
            path: sliceRoute(fullRouteCoords, currentProgress),
            strokeColor: '#1B5E3F',
            strokeOpacity: 0.9,
            strokeWeight: 4,
          });
          var headPt = sliceRoute(fullRouteCoords, currentProgress).slice(-1)[0];
          replayHeadMarker = new window.google.maps.Marker({
            map: gMap,
            position: headPt,
            zIndex: 5,
            visible: currentProgress < 1 || fullRouteCoords.length > 1,
            icon: {
              path: window.google.maps.SymbolPath.CIRCLE,
              scale: 8,
              fillColor: '#1B5E3F',
              fillOpacity: 1,
              strokeColor: '#FFFFFF',
              strokeWeight: 2.5,
            },
          });
        }

        if (activeRep && activeRep.stops) {
          activeRep.stops.forEach(function(s) {
            var pos = { lat: s.lat, lng: s.lng };
            extend(s.lat, s.lng);
            if (!s.idle) {
              new window.google.maps.Circle({
                map: gMap,
                center: pos,
                radius: data.radiusMetres || 200,
                strokeColor: '#1B5E3F',
                strokeOpacity: 0.5,
                strokeWeight: 1,
                fillColor: '#1B5E3F',
                fillOpacity: 0.08,
              });
            }
            new window.google.maps.Marker({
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
            });
          });
        }

        data.repData.forEach(function(r) {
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
              scale: selected ? 14 : 12,
              fillColor: color,
              fillOpacity: 1,
              strokeColor: '#FFFFFF',
              strokeWeight: selected ? 2.5 : 2,
            },
          });
          m.addListener('click', function() {
            notify({ type: 'selectRep', id: r.id });
          });
        });

        if (hasBounds) {
          gMap.fitBounds(bounds, { top: 28, right: 28, bottom: 28, left: 28 });
          window.google.maps.event.addListenerOnce(gMap, 'idle', function() {
            if (gMap.getZoom() > 16) gMap.setZoom(16);
          });
        }
      } catch (e) {
        notify({ type: 'googleError', reason: 'init' });
      }
    };
  </script>
  <script async defer src="https://maps.googleapis.com/maps/api/js?key=${safeKey}&callback=initGridMap" onerror="notify({ type: 'googleError', reason: 'script' })"></script>
</body>
</html>`;
}

function buildLeafletHtml(payload: ReturnType<typeof serializeMapPayload>, initialReplay: number): string {
  const safeJson = JSON.stringify(payload).replace(/<\/script/gi, '<\\/script');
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
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var data = ${safeJson};
    var currentProgress = ${Number.isFinite(initialReplay) ? initialReplay : 1};
    var map = null;
    var routeLine = null;
    var replayHead = null;
    var fullLatLngs = [];
    ${sharedMapColorHelper()}

    window.setReplayProgress = function(progress) {
      currentProgress = progress;
      if (!map || !fullLatLngs.length) return;
      var sliced = sliceRoute(fullLatLngs, progress);
      if (routeLine) routeLine.setLatLngs(sliced);
      if (replayHead && sliced.length) {
        replayHead.setLatLng(sliced[sliced.length - 1]);
      }
    };

    window.adjustMapZoom = function(delta) {
      if (!map) return;
      if (delta > 0) map.zoomIn(); else map.zoomOut();
    };

    try {
      map = L.map('map', { zoomControl: false, attributionControl: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
      var bounds = [];

      data.officePins.forEach(function (off) {
        bounds.push([off.lat, off.lng]);
        L.circle([off.lat, off.lng], {
          radius: off.radius,
          color: '#0E4A3B',
          fillColor: '#0E4A3B',
          fillOpacity: 0.12,
          weight: 1.5,
          dashArray: '4 4'
        }).addTo(map);
        L.circleMarker([off.lat, off.lng], {
          radius: 7,
          color: '#FFFFFF',
          weight: 2,
          fillColor: '#0E4A3B',
          fillOpacity: 1
        }).bindPopup('<b>' + off.name + '</b><br/>Office (' + off.radius + ' m radius)').addTo(map);
      });

      var activeRep = data.repData.find(function (r) { return r.id === data.selectedId; }) || data.repData[0];
      if (activeRep && activeRep.route.length > 0) {
        fullLatLngs = activeRep.route.map(function (p) { return [p.lat, p.lng]; });
        fullLatLngs.forEach(function (pt) { bounds.push(pt); });
        var sliced = sliceRoute(fullLatLngs, currentProgress);
        routeLine = L.polyline(sliced, { color: '#1B5E3F', weight: 4, opacity: 0.88 }).addTo(map);
        if (sliced.length > 0) {
          replayHead = L.circleMarker(sliced[sliced.length - 1], {
            radius: 7,
            color: '#FFFFFF',
            weight: 2.5,
            fillColor: '#1B5E3F',
            fillOpacity: 1,
          }).addTo(map);
        }
      }

      if (activeRep) {
        activeRep.stops.forEach(function (s) {
          bounds.push([s.lat, s.lng]);
          if (!s.idle) {
            L.circle([s.lat, s.lng], {
              radius: data.radiusMetres || 200,
              color: '#1B5E3F',
              fillColor: '#1B5E3F',
              fillOpacity: 0.1,
              weight: 1,
              dashArray: '3 3'
            }).addTo(map);
          }
          L.circleMarker([s.lat, s.lng], {
            radius: 6,
            color: '#fff',
            weight: 2,
            fillColor: s.idle ? '#C08A1E' : '#D6A63A',
            fillOpacity: 1
          }).bindPopup(s.label).addTo(map);
        });
      }

      data.repData.forEach(function (r) {
        if (!r.latest) return;
        bounds.push([r.latest.lat, r.latest.lng]);
        var selected = activeRep && r.id === activeRep.id;
        var icon = L.divIcon({
          className: '',
          html: '<div class="rep-pin" style="background:' + pinColor(r.st, r.trackingStatus) + ';transform:scale(' + (selected ? 1.15 : 0.95) + ')">' + r.ini + '</div>',
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        var m = L.marker([r.latest.lat, r.latest.lng], { icon: icon }).addTo(map);
        m.bindPopup('<b>' + r.name + '</b><br/>' + r.where + ' · ' + r.dist);
        m.on('click', function () { notify({ type: 'selectRep', id: r.id }); });
      });

      if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [26, 26], maxZoom: 16 });
      } else {
        map.setView([17.385, 78.4867], 12);
      }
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
  legendText,
  height = 240,
  radiusMetres = 200,
}: TeamFieldMapProps) {
  const googleMapsApiKey = (process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '').trim();
  const [mapMode, setMapMode] = useState<'street' | 'schematic'>('street');
  const [googleFailed, setGoogleFailed] = useState(false);
  const [webFailed, setWebFailed] = useState(false);
  const webRef = useRef<any>(null);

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

  const useGoogleMaps = Boolean(googleMapsApiKey) && !googleFailed;

  const html = useMemo(() => {
    if (useGoogleMaps) {
      return buildGoogleMapsHtml(payload, googleMapsApiKey, replayProgress);
    }
    return buildLeafletHtml(payload, replayProgress);
  }, [payload, useGoogleMaps, googleMapsApiKey]);

  // Update route replay head smoothly inside the running WebView without full reload
  useEffect(() => {
    webRef.current?.injectJavaScript?.(
      `window.setReplayProgress && window.setReplayProgress(${Number(replayProgress)}); true;`,
    );
  }, [replayProgress]);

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
            source={{ html }}
            javaScriptEnabled
            domStorageEnabled
            nestedScrollEnabled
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
});
