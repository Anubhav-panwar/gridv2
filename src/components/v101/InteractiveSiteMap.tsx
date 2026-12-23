import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Colors, FontFamily, Radius } from '../theme';
import { SiteCheckinMapCanvas } from './V101MapCanvas';

const NativeWebView = WebView as unknown as React.ComponentType<any>;

export interface InteractiveSiteMapProps {
  lat: number;
  lng: number;
  userLat?: number | null;
  userLng?: number | null;
  height?: number;
  onPinChange: (lat: number, lng: number) => void;
}

function buildMapHtml(apiKey: string, initialLat: number, initialLng: number, userLat?: number | null, userLng?: number | null): string {
  const safeKey = encodeURIComponent(apiKey);
  const hasUser = typeof userLat === 'number' && typeof userLng === 'number';
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, user-scalable=yes" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #EEF1EA; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map, marker, circle, userMarker;
    function notifyPin(lat, lng) {
      var payload = JSON.stringify({ type: 'pin', lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(payload);
      } else if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, '*');
      }
    }
    function setPinPosition(lat, lng, recenter) {
      if (!map || !marker || !circle) return;
      var pos = { lat: lat, lng: lng };
      marker.setPosition(pos);
      circle.setCenter(pos);
      if (recenter) map.panTo(pos);
    }
    function setUserPosition(lat, lng) {
      if (!map || typeof lat !== 'number' || typeof lng !== 'number') return;
      var pos = { lat: lat, lng: lng };
      if (!userMarker) {
        userMarker = new google.maps.Marker({
          position: pos,
          map: map,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 7,
            fillColor: '#2a78d6',
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5
          }
        });
      } else {
        userMarker.setPosition(pos);
      }
    }
    function initMap() {
      var center = { lat: ${initialLat}, lng: ${initialLng} };
      map = new google.maps.Map(document.getElementById('map'), {
        center: center,
        zoom: 16,
        gestureHandling: 'greedy',
        disableDefaultUI: true,
        zoomControl: false,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false
      });
      marker = new google.maps.Marker({
        position: center,
        map: map,
        draggable: true
      });
      circle = new google.maps.Circle({
        map: map,
        center: center,
        radius: 200,
        fillColor: '#1B5E3F',
        fillOpacity: 0.14,
        strokeColor: '#1B5E3F',
        strokeOpacity: 0.65,
        strokeWeight: 1.5
      });
      ${hasUser ? `setUserPosition(${userLat}, ${userLng});` : ''}
      marker.addListener('drag', function (e) {
        circle.setCenter(e.latLng);
      });
      marker.addListener('dragend', function (e) {
        circle.setCenter(e.latLng);
        notifyPin(e.latLng.lat(), e.latLng.lng());
      });
      map.addListener('click', function (e) {
        marker.setPosition(e.latLng);
        circle.setCenter(e.latLng);
        notifyPin(e.latLng.lat(), e.latLng.lng());
      });
    }
    window.addEventListener('message', function (event) {
      try {
        var msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (msg && msg.type === 'setPin') {
          setPinPosition(Number(msg.lat), Number(msg.lng), true);
        }
      } catch (e) {}
    });
  </script>
  <script async defer src="https://maps.googleapis.com/maps/api/js?key=${safeKey}&callback=initMap"></script>
</body>
</html>`;
}

export function InteractiveSiteMap({
  lat,
  lng,
  userLat,
  userLng,
  height = 200,
  onPinChange,
}: InteractiveSiteMapProps) {
  const mapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
  const webViewRef = useRef<{ injectJavaScript?: (script: string) => void } | null>(null);
  const initialCoordsRef = useRef({ lat, lng, userLat, userLng });

  const html = useMemo(() => {
    if (!mapsKey) return '';
    return buildMapHtml(
      mapsKey,
      initialCoordsRef.current.lat,
      initialCoordsRef.current.lng,
      initialCoordsRef.current.userLat,
      initialCoordsRef.current.userLng,
    );
  }, [mapsKey]);

  useEffect(() => {
    if (!mapsKey || Platform.OS === 'web') return;
    webViewRef.current?.injectJavaScript?.(
      `window.setPinPosition && window.setPinPosition(${Number(lat)}, ${Number(lng)}, true); true;`,
    );
  }, [lat, lng, mapsKey]);

  useEffect(() => {
    if (!mapsKey || Platform.OS === 'web' || typeof userLat !== 'number' || typeof userLng !== 'number') return;
    webViewRef.current?.injectJavaScript?.(
      `window.setUserPosition && window.setUserPosition(${userLat}, ${userLng}); true;`,
    );
  }, [userLat, userLng, mapsKey]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handler = (event: MessageEvent) => {
      try {
        const msg = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (msg?.type === 'pin' && typeof msg.lat === 'number' && typeof msg.lng === 'number') {
          onPinChange(msg.lat, msg.lng);
        }
      } catch {
        // Ignore unrelated postMessage events
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onPinChange]);

  if (!mapsKey) {
    return <SiteCheckinMapCanvas mode="onsite" height={height} />;
  }

  if (Platform.OS === 'web') {
    const IFrame = 'iframe' as any;
    return (
      <View style={[styles.wrap, { height }]}>
        <IFrame
          srcDoc={html}
          style={{ width: '100%', height: '100%', border: 0 }}
          title="Site location map"
        />
        <View style={styles.legend} pointerEvents="none">
          <Text style={styles.legendText}>● Drag pin or tap map · 200 m radius</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { height }]}>
      <NativeWebView
        ref={webViewRef}
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        nestedScrollEnabled
        onMessage={(event: { nativeEvent: { data: string } }) => {
          try {
            const msg = JSON.parse(event.nativeEvent.data) as { type?: string; lat?: number; lng?: number };
            if (msg?.type === 'pin' && typeof msg.lat === 'number' && typeof msg.lng === 'number') {
              onPinChange(msg.lat, msg.lng);
            }
          } catch {
            // Ignore malformed messages
          }
        }}
      />
      <View style={styles.legend} pointerEvents="none">
        <Text style={styles.legendText}>● Drag pin or tap map · 200 m radius</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#EEF1EA',
    position: 'relative',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  legend: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  legendText: {
    fontFamily: FontFamily.medium,
    fontSize: 10.5,
    color: Colors.text,
  },
});
