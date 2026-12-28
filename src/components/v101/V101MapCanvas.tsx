import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { SvgXml, Circle, Ellipse, G, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { Colors, FontFamily, Radius } from '../theme';
import type { V101FieldRep } from './mapTypes';

export interface SitePinProps {
  mode?: 'onsite' | 'away' | 'blocked';
  height?: number;
}

export function SiteCheckinMapCanvas({ mode = 'onsite', height = 160 }: SitePinProps) {
  const userX = mode === 'onsite' ? 140 : mode === 'away' ? 236 : -40;
  const userY = mode === 'onsite' ? 74 : mode === 'away' ? 112 : -40;

  return (
    <View style={[styles.wrap, { height }]}>
      <Svg viewBox="0 0 272 140" width="100%" height="100%">
        <Rect width="272" height="140" fill="#EEF1EA" />
        <Path d="M0 100 C60 90 90 120 160 108 S240 96 272 104" stroke="#fff" strokeWidth="9" fill="none" />
        <Path d="M96 0 C100 40 92 80 104 140" stroke="#fff" strokeWidth="7" fill="none" />
        <Path d="M0 34 L272 46" stroke="#fff" strokeWidth="5" fill="none" />
        <Path d="M196 0 L214 140" stroke="#fff" strokeWidth="4" fill="none" />
        <Rect x="14" y="52" width="58" height="30" rx="4" fill="#DDE7D5" />
        <Rect x="204" y="60" width="50" height="34" rx="4" fill="#DDE7D5" />
        <Rect x="150" y="6" width="40" height="22" rx="4" fill="#E4EADF" />
        <Path d="M0 128 C70 120 130 136 272 122 L272 140 L0 140Z" fill="#CFE3F2" opacity="0.7" />
        <Circle
          cx="128"
          cy="66"
          r="30"
          fill="#1B5E3F"
          opacity="0.14"
          stroke="#1B5E3F"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
        <Path
          d="M128 52c-6 0-10 4.5-10 10 0 7 10 16 10 16s10-9 10-16c0-5.5-4-10-10-10z"
          fill="#B53A2C"
          stroke="#fff"
          strokeWidth="1.5"
        />
        <Circle cx="128" cy="62" r="3" fill="#fff" />
        {userX > 0 ? (
          <>
            <Circle cx={userX} cy={userY} r="12" fill="#2a78d6" opacity="0.22" />
            <Circle cx={userX} cy={userY} r="6" fill="#2a78d6" stroke="#fff" strokeWidth="2.5" />
          </>
        ) : null}
      </Svg>
      <View style={styles.legend}>
        <Text style={styles.legendText}>● Site pin · 200 m radius   ● You</Text>
      </View>
    </View>
  );
}

// Original V101 road and place layer. Route and pins are drawn from the selected team.
const teamMap = "<svg viewBox=\"100 20 800 590\" role=\"img\" width=\"100%\" height=\"100%\"><rect x=\"-200\" y=\"-200\" width=\"1400\" height=\"1040\" fill=\"#EEF1EA\"></rect><rect x=\"760\" y=\"190\" width=\"150\" height=\"90\" rx=\"14\" fill=\"#DCE8D6\"></rect><rect x=\"60\" y=\"360\" width=\"100\" height=\"70\" rx=\"12\" fill=\"#DCE8D6\"></rect><rect x=\"760\" y=\"470\" width=\"120\" height=\"70\" rx=\"12\" fill=\"#DCE8D6\"></rect><ellipse cx=\"300\" cy=\"575\" rx=\"78\" ry=\"36\" fill=\"#D3E3EA\"></ellipse><path d=\"M0 150 C 160 118, 300 196, 460 152 S 760 108, 1000 138\" fill=\"none\" stroke=\"#D3E3EA\" stroke-width=\"22\" stroke-linecap=\"round\"></path><g fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M180 300 L180 640\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M330 290 L330 170\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M330 290 L300 400 L250 470\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M700 420 L720 640\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M900 380 L900 180\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M80 205 L330 232 L470 222\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M690 330 L820 330 L900 300\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M40 600 L250 470\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M760 520 L1000 520\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M620 560 L840 560\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M560 95 L300 62 L0 80\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M560 95 L603 82 L650 70 L1000 40\" stroke=\"#DAE0D6\" stroke-width=\"9\"></path><path d=\"M180 300 L180 640\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M330 290 L330 170\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M330 290 L300 400 L250 470\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M700 420 L720 640\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M900 380 L900 180\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M80 205 L330 232 L470 222\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M690 330 L820 330 L900 300\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M40 600 L250 470\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M760 520 L1000 520\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M620 560 L840 560\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M560 95 L300 62 L0 80\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M560 95 L603 82 L650 70 L1000 40\" stroke=\"#FFFFFF\" stroke-width=\"6\"></path><path d=\"M560 0 L560 200 L520 280 L470 350 L430 520 L400 640\" stroke=\"#CFD6C9\" stroke-width=\"13\"></path><path d=\"M470 355 L380 430 L250 470 L100 520 L0 540\" stroke=\"#CFD6C9\" stroke-width=\"13\"></path><path d=\"M470 350 L560 430 L700 420\" stroke=\"#CFD6C9\" stroke-width=\"13\"></path><path d=\"M560 430 L620 560 L660 640\" stroke=\"#CFD6C9\" stroke-width=\"13\"></path><path d=\"M560 200 L680 300 L690 330 L700 420\" stroke=\"#CFD6C9\" stroke-width=\"13\"></path><path d=\"M560 0 L560 200 L520 280 L470 350 L430 520 L400 640\" stroke=\"#FFFFFF\" stroke-width=\"9\"></path><path d=\"M470 355 L380 430 L250 470 L100 520 L0 540\" stroke=\"#FFFFFF\" stroke-width=\"9\"></path><path d=\"M470 350 L560 430 L700 420\" stroke=\"#FFFFFF\" stroke-width=\"9\"></path><path d=\"M560 430 L620 560 L660 640\" stroke=\"#FFFFFF\" stroke-width=\"9\"></path><path d=\"M560 200 L680 300 L690 330 L700 420\" stroke=\"#FFFFFF\" stroke-width=\"9\"></path><path d=\"M0 300 L180 300 L330 290 L470 350 L700 410 L820 395 L900 380 L1000 370\" stroke=\"#E2CB8A\" stroke-width=\"18\"></path><path d=\"M0 300 L180 300 L330 290 L470 350 L700 410 L820 395 L900 380 L1000 370\" stroke=\"#F8E8B8\" stroke-width=\"12\"></path></g><g font-family=\"Inter, sans-serif\" font-size=\"22\" font-weight=\"600\" letter-spacing=\"1.2\" fill=\"#66756D\" text-anchor=\"middle\"><text x=\"450\" y=\"52\">UPPAL</text><text x=\"628\" y=\"196\">NAGOLE</text><text x=\"118\" y=\"282\">DILSUKHNAGAR</text><text x=\"356\" y=\"332\">KOTHAPET</text><text x=\"508\" y=\"388\">L.B. NAGAR</text><text x=\"560\" y=\"476\">MANSOORABAD</text><text x=\"792\" y=\"452\">VANASTHALIPURAM</text><text x=\"905\" y=\"352\">HAYATHNAGAR</text><text x=\"168\" y=\"455\">SAROORNAGAR</text><text x=\"700\" y=\"605\">B.N. REDDY NAGAR</text></g><g transform=\"matrix(1.2 0 0 1.2 560 430)\"><rect x=\"-15\" y=\"-15\" width=\"30\" height=\"30\" rx=\"7\" fill=\"#0E4A3B\"></rect><path transform=\"matrix(.75 0 0 .75 -9 -9)\" d=\"M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6\" fill=\"none\" stroke=\"#D6A63A\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"></path></g></svg>";

const StaticTeamRoadLayer = React.memo(function StaticTeamRoadLayer() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <SvgXml xml={teamMap} width="100%" height="100%" />
    </View>
  );
});

export function TeamRouteMapCanvas({
  reps,
  selectedId,
  onSelectRep,
  replayProgress,
  legendText,
  height = 220,
}: {
  reps: V101FieldRep[];
  selectedId: string;
  onSelectRep?: (id: string) => void;
  replayProgress?: number; // 0..1 when replaying selected rep
  legendText?: string;
  height?: number;
}) {
  const active = reps.find(r => r.id === selectedId) || reps[0];
  const pts = active?.pts.length ? active.pts : [[560, 430]];
  const p = replayProgress == null ? 1 : Math.max(0, Math.min(1, replayProgress));
  let visiblePts = pts;
  let angleDeg = 0;
  if (p < 1 && pts.length >= 2) {
    const exactIdx = p * (pts.length - 1);
    const i = Math.floor(exactIdx);
    const nextI = Math.min(pts.length - 1, i + 1);
    const frac = exactIdx - i;
    const a = pts[i];
    const b = pts[nextI];
    const hx = a[0] + (b[0] - a[0]) * frac;
    const hy = a[1] + (b[1] - a[1]) * frac;
    visiblePts = [...pts.slice(0, i + 1), [hx, hy]];
    angleDeg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 90;
  }

  const pinColor = (st: string) =>
    st === 'visit' ? Colors.primary : st === 'travel' ? Colors.blue : st === 'idle' ? Colors.gold : '#FFFFFF';

  return (
    <View style={[styles.wrap, { height }]}>
      <StaticTeamRoadLayer />
      <Svg viewBox="100 20 800 590" width="100%" height="100%">
        {/* Office pin */}
        <G transform="translate(560,430)">
          <Rect x="-16" y="-16" width="32" height="32" rx="8" fill="#0E4A3B" />
          <Path d="M-8 6h16M-6 6V-4l6-4 6 4V6" stroke="#D6A63A" strokeWidth="2.4" fill="none" />
        </G>

        {/* Active rep full dashed path & animated solid trail */}
        <Polyline
          points={pts.map(p => p.join(',')).join(' ')}
          fill="none"
          stroke="#9DB5AA"
          strokeWidth="6"
          strokeDasharray="10 8"
        />
        <Polyline
          points={visiblePts.map(p => p.join(',')).join(' ')}
          fill="none"
          stroke={Colors.primary}
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Stops */}
        {active?.stops.map(s => {
          const q = pts[s.i];
          if (!q) return null;
          return (
            <G key={`${s.n}-${s.i}`} transform={`translate(${q[0]},${q[1]})`}>
              {!s.idle ? (
                <Circle
                  r="34"
                  fill="rgba(15,74,58,0.12)"
                  stroke={Colors.primary}
                  strokeWidth="2.5"
                  strokeDasharray="7 5"
                />
              ) : null}
              <Circle r="16" fill={s.idle ? Colors.gold : Colors.primary} stroke="#fff" strokeWidth="4" />
              <SvgText y="6" textAnchor="middle" fontSize="16" fontWeight="700" fill={s.idle ? '#2B2108' : '#fff'}>
                {s.n}
              </SvgText>
            </G>
          );
        })}

        {/* Rep markers */}
        {reps.map(rep => {
          const last =
            rep.id === selectedId && replayProgress != null
              ? visiblePts[visiblePts.length - 1]
              : rep.pts[rep.pts.length - 1];
          if (!last) return null;
          const isSel = rep.id === selectedId;
          const fill = pinColor(rep.st);
          const fg = rep.st === 'idle' ? '#2B2108' : rep.st === 'off' ? '#4A453F' : '#FFFFFF';
          return (
            <G
              key={rep.id}
              transform={`translate(${last[0]},${last[1]})`}
              onPress={() => onSelectRep?.(rep.id)}
            >
              {isSel ? <Circle r="48" fill="rgba(15,74,58,0.18)" /> : null}
              <Circle
                r={isSel ? 34 : 30}
                fill={fill}
                stroke={rep.st === 'off' ? '#66756D' : '#FFFFFF'}
                strokeWidth="5"
              />
              {isSel && replayProgress != null && replayProgress < 1 && pts.length >= 2 ? (
                <G transform={`rotate(${angleDeg})`}>
                  <Path d="M0 -18 L13 14 L0 6 L-13 14 Z" fill="#FFFFFF" />
                </G>
              ) : (
                <SvgText y="8" textAnchor="middle" fontSize="20" fontWeight="700" fill={fg}>
                  {rep.ini}
                </SvgText>
              )}
            </G>
          );
        })}
      </Svg>

      {legendText ? (
        <View style={styles.legend}>
          <Text style={styles.legendText}>{legendText}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#EEF1EA',
    marginBottom: 10,
  },
  legend: {
    position: 'absolute',
    bottom: 6,
    left: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  legendText: {
    fontFamily: FontFamily.semibold,
    fontSize: 10.5,
    color: Colors.text,
  },
});
