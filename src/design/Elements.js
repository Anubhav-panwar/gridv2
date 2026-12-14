import React from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  Image,
  Platform,
} from "react-native";
import { SvgXml } from "react-native-svg";
import media from "./media";
import icons from "./icons.json";
import { destination } from "./navigation";

function typography(node, scale, fontsReady) {
  const face = node.face || "Inter";
  const weight = Math.min(
    face === "Inter" ? 800 : 700,
    Math.max(face === "Inter" ? 300 : 400, node.weight || 400),
  );
  const suffix = node.italic ? "Italic" : "";
  return {
    ...(fontsReady
      ? { fontFamily: face + weight + suffix }
      : { fontWeight: String(weight) }),
    fontSize: node.size * (node.fit || 1) * scale,
    color: node.ink,
    letterSpacing: (node.spacing || 0) * scale,
    includeFontPadding: false,
  };
}

function Field({ fontsReady, node, position, scale, value, set, choose }) {
  const style = typography(node, scale, fontsReady);
  const paddingHorizontal =
    node.inset != null
      ? node.inset * scale
      : position.height >= 26 * scale
        ? 10 * scale
        : 0;
  if (["checkbox", "radio"].includes(node.type)) {
    return (
      <Pressable style={position} onPress={() => set(!(value ?? node.checked))}>
        <Text style={{ ...style, fontSize: 11 * scale, color: "#0f4a3a" }}>
          {(value ?? node.checked) ? "☑" : "☐"}
        </Text>
      </Pressable>
    );
  }
  if (node.options)
    return (
      <Pressable
        style={[
          position,
          { paddingHorizontal, flexDirection: "row", alignItems: "center" },
        ]}
        onPress={() => choose(node.options, set)}
      >
        <Text numberOfLines={1} style={[style, { flex: 1 }]}>
          {value ?? node.value}
        </Text>
        <Text>⌄</Text>
      </Pressable>
    );
  return (
    <TextInput
      style={[
        position,
        style,
        { padding: 0, paddingHorizontal, color: "#14201b" },
        node.type === "textarea" && {
          paddingTop: 9 * scale,
          lineHeight: (node.leading || node.size * 1.4) * scale,
          textAlignVertical: "top",
        },
      ]}
      allowFontScaling={false}
      defaultValue={value ?? (node.today ? new Date().toLocaleDateString("sv-SE") : node.value)}
      onChangeText={set}
      placeholder={node.hint || ""}
      placeholderTextColor="#9AA7A0"
      multiline={node.type === "textarea"}
      keyboardType={
        node.type === "number"
          ? "decimal-pad"
          : node.type === "email"
            ? "email-address"
            : "default"
      }
    />
  );
}

// Use the closest measured phone layout. Each layer has its own scroll origin.
export default function Elements({
  fontsReady,
  nodes,
  id,
  scale,
  offset = 0,
  go,
  choose,
  values,
  search,
  layer,
  filter,
  rowIndex,
  designWidth,
  fold,
  actions,
  onSort,
  sort,
}) {
  let row = -1;
  const hits = [];
  const [picked, select] = React.useState({});
  const [, refresh] = React.useReducer((v) => v + 1, 0);
  function pick(a, i, to) {
    if (layer === "sheet") {
      const choice = a.label.replace(/^✓\s*/, "").split("\n")[0];
      if (a.key.includes("m-opt")) values["option-" + id] = choice;
      select((old) => ({ ...old, [i]: !old[i] }));
    }
    if (to != null) go(to);
  }
  const items = nodes.map((a, i) => {
    const [x, y, w, h] = a.box;
    const position = {
      position: "absolute",
      left: x * scale,
      top: (y - offset) * scale,
      width: w * scale,
      height: h * scale,
      opacity: a.opacity ?? 1,
    };
    const key = id + "-" + layer + "-" + i;
    if (a.kind === "action") {
      if (a.key === "v11chev") {
        const button = (
          <View
            style={{
              width: 7 * scale,
              height: 7 * scale,
              borderRightWidth: 1.35,
              borderBottomWidth: 1.35,
              borderColor: "#78817B",
              transform: [{ rotate: a.closed ? "-45deg" : "45deg" }],
            }}
          />
        );
        hits.push(
          <Pressable
            key={key}
            style={[
              position,
              { alignItems: "center", justifyContent: "center" },
            ]}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Toggle section"
            onPress={() => fold(a.section)}
          >
            {button}
          </Pressable>,
        );
        return null;
      }
      if (a.key === "sortKey" && onSort) {
        hits.push(
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={"Sort by " + a.label}
            onPress={() => onSort(a.label)}
            style={[
              position,
              sort?.key === a.label && {
                backgroundColor: "#0f4a3a",
                borderRadius: 12,
                justifyContent: "center",
                alignItems: "center",
              },
            ]}
          >
            {sort?.key === a.label && (
              <Text
                style={{
                  fontFamily: "Inter600",
                  fontSize: 10 * scale,
                  color: "white",
                }}
              >
                {a.label}
                {sort.dir === 1 ? "↑" : "↓"}
              </Text>
            )}
          </Pressable>,
        );
        return null;
      }
      if (a.key.includes("m-lead")) row++;
      const handler = actions?.[a.label];
      const to = actions ? null : destination(id, { ...a, row: rowIndex ?? row });
      const selectable =
        layer === "sheet" && /m-opt|p-chip|p-opt|v12sk/.test(a.key);
      if ((to != null && to !== id) || selectable || handler)
        hits.push(
          <Pressable
            key={key}
            style={({ pressed }) => [
              position,
              picked[i] && {
                borderColor: "#0F4A3A",
                borderWidth: 1,
                backgroundColor: "#0f4a3a14",
                borderRadius: 8,
              },
              pressed && { backgroundColor: "#0F4A3A15", borderRadius: 10 },
            ]}
            accessibilityRole="button"
            hitSlop={{
              top: Math.max(0, Math.min(5, (40 - h * scale) / 2)),
              bottom: Math.max(0, Math.min(5, (40 - h * scale) / 2)),
              left: 2,
              right: 2,
            }}
            accessibilityLabel={a.label || a.key}
            onPress={handler || (() => pick(a, i, to))}
          />,
        );
      return null;
    }
    if (a.kind === "field")
      return (
        <Field
          fontsReady={fontsReady}
          key={key}
          node={a}
          position={position}
          scale={scale}
          value={values[key]}
          set={(v) => {
            values[key] = v;
            if (a.checked != null && ["radio", "checkbox"].includes(a.type))
              refresh();
            if (filter && /search|find/i.test(a.hint)) filter(v);
          }}
          choose={choose}
        />
      );
    if (a.kind === "text") {
      if (filter && /^Search /.test(a.value))
        return (
          <TextInput
            key={key}
            style={[
              position,
              typography(a, scale, fontsReady),
              {
                width: (designWidth - 25 - x) * scale,
                height: 30 * scale,
                top: position.top - 7 * scale,
                padding: 0,
                color: "#14201b",
              },
            ]}
            placeholder={a.value}
            placeholderTextColor="#9aa7a0"
            onChangeText={filter}
          />
        );
      if (/^Search /.test(a.value) && a.ink === "#9aa7a0")
        return (
          <Pressable
            key={key}
            hitSlop={7}
            style={[position, { width: (designWidth - 25 - x) * scale }]}
            onPress={search}
          >
            <Text style={typography(a, scale, fontsReady)} numberOfLines={1}>
              {a.value}
            </Text>
          </Pressable>
        );
      const option =
        id === 12 && a.value.startsWith("Agro processing")
          ? 15
          : id === 17 && a.value === "Furnace oil (FO)"
            ? 20
            : id === 17 && a.value.startsWith("Select equipment")
              ? 19
              : id === 42 && a.value === "Burner"
                ? 47
                : 0;
      const chosen = option && values["option-" + option];
      // Keep numeric values on their original right edge across font rasterizers.
      const endAligned = !chosen && (a.alignEnd || (x > designWidth / 2 && designWidth - x - w < 34));
      const extra = endAligned ? Math.min(x * 0.12, w * 0.14 + 4) : 0;
      const width = chosen
        ? Math.min(designWidth - 55, designWidth - 30 - x)
        : endAligned ? w + extra : Math.min(designWidth - x, w + Math.min(9, w * 0.065 + 2));
      return (
        <View
          key={key}
          pointerEvents="none"
          style={[position, { left: (x - extra) * scale, width: width * scale, justifyContent: "center" }]}
        >
          <Text
            allowFontScaling={false}
            numberOfLines={a.lines || 1}
            adjustsFontSizeToFit
            minimumFontScale={0.9}
            style={[
              typography(a, scale, fontsReady),
              { textAlign: endAligned ? "right" : "left", lineHeight: (a.lines ? h/a.lines : Math.max(h, a.size * 1.15)) * scale },
            ]}
          >
            {chosen || a.value}
          </Text>
        </View>
      );
    }
    if (a.kind === "image")
      return (
        <Image
          key={key}
          pointerEvents="none"
          source={media[a.asset]}
          resizeMode="contain"
          style={[position, { borderRadius: (a.radius || 0) * scale }]}
        />
      );
    if (a.kind === "svg")
      return (
        <View key={key} style={position} pointerEvents="none">
          <SvgXml xml={icons[a.icon]} width="100%" height="100%" />
        </View>
      );
    const paint = { ...a.style };
    for (const prop in paint) if (prop.endsWith("Radius")) paint[prop] *= scale;
    if (paint.experimental_backgroundImage && Platform.OS === "web") {
      paint.backgroundImage = paint.experimental_backgroundImage;
      delete paint.experimental_backgroundImage;
    }
    return <View key={key} pointerEvents="none" style={[position, paint]} />;
  });
  return (
    <>
      {items}
      {hits}
    </>
  );
}
