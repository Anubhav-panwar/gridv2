import Records, { splitRecords } from "./Records";
import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Modal,
  FlatList,
  TextInput,
  BackHandler,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  Image,
  PanResponder,
} from "react-native";
import {
  SafeAreaView,
} from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { useFonts } from "expo-font";
import fonts from "./fonts";

import { layoutFor } from "./layouts";
import { useSections } from "./sections";
import catalog from "./catalog.json";
import tabIcons from "./tabs.json";
import { tabs, home, flowLabels, next } from "./navigation";
import Elements from "./Elements";

function Picker({ picker, close, go, exit, workspace }) {
  const [query, setQuery] = useState("");
  const items = (picker.options || catalog.map((x) => x.title))
    .map((title, id) => ({
      title,
      id,
      group: picker.options ? "" : catalog[id].group,
    }))
    .filter((item) =>
      (item.group + " " + item.title)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={s.fill}>
        <View style={s.row}>
          <Text style={s.title}>
            {picker.options ? "Select an option" : "Grid screens"}
          </Text>
          <Pressable onPress={close} style={s.control}>
            <Text style={s.link}>Done</Text>
          </Pressable>
        </View>
        {!picker.options && <View style={s.row}>
          <Pressable style={s.control} onPress={exit}><Text style={s.link}>Exit preview</Text></Pressable>
          {workspace && <Pressable style={s.control} onPress={workspace}><Text style={s.link}>Open module ›</Text></Pressable>}
        </View>}
        <TextInput
          autoFocus={!!picker.search}
          placeholder="Search"
          placeholderTextColor="#66756D"
          style={s.input}
          value={query}
          onChangeText={setQuery}
        />
        <FlatList
          keyboardShouldPersistTaps="handled"
          data={items}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={<Text style={s.title}>No results</Text>}
          renderItem={({ item, index }) => (
            <>
              {!!item.group && items[index - 1]?.group !== item.group && (
                <Text style={s.group}>{item.group}</Text>
              )}
              <Pressable
                style={s.choice}
                onPress={() => {
                  close();
                  if (picker.options) picker.set(item.title);
                  else go(item.id);
                }}
              >
                <Text style={s.label}>{item.title}</Text>
                <Text style={s.link}>›</Text>
              </Pressable>
            </>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}
function Tabs({ selected, go, menu, current }) {
  return (
    <View style={s.tabs}>
      {tabs.map((label, i) => {
        const on = selected === label,
          color = on ? "#0F4A3A" : "#66756D";
        return (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            key={label}
            style={s.tab}
            onLongPress={menu}
            onPress={() =>
              i === 4 && selected === "More" && current === 8
                ? menu()
                : go(home[i])
            }
          >
            <SvgXml
              xml={tabIcons[i].replaceAll("currentColor", color)}
              width={17}
              height={17}
            />
            <Text
              allowFontScaling={false}
              style={{
                fontFamily: on ? "Inter800" : "Inter600",
                fontSize: 10,
                color,
              }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
export default function NativeScreens({ start, showList, exit, openModule, actions }) {
  const [fontsReady] = useFonts(fonts);
  const [stack, setStack] = useState([start]);
  const [picker, setPicker] = useState(showList ? {} : null);
  const values = useRef({}).current;
  // Web review links address the same native screen catalog by number.
  useEffect(() => {
    if (actions || Platform.OS !== "web") return;
    function show() {
      const m = window.location.hash.match(/^#screen-(\d+)$/);
      if (m && catalog[Number(m[1])]) setStack([0, Number(m[1])]);
    }
    show();
    window.addEventListener("hashchange", show);
    return () => window.removeEventListener("hashchange", show);
  }, []);
  const id = stack[stack.length - 1];
  const { width, height } = useWindowDimensions();
  const designWidth =
    id <= 140 ? (width < 375 ? 360 : width >= 401 ? 412 : 390) : 390;
  const scale = Math.min(width, 480) / designWidth;
  const data = layoutFor(id, designWidth);
  const { overlay, sheet, footer } = data.layers;
  const { body, bodyHeight, fold } = useSections(id, data);
  function back() {
    if (stack.length === 1) return false;
    setStack((x) => x.slice(0, -1));
    return true;
  }
  function go(to) {
    if (to === -1) {
      if (!back()) exit();
      return;
    }
    if (!catalog[to] || to === id) return;
    setStack((x) => (to === 0 ? [0] : [...x.slice(-40), to]));
  }
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  }, [stack]);
  const menu = () => setPicker({});
  const edge = React.useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (event, g) =>
          g.x0 < 28 && g.dx > 12 && Math.abs(g.dy) < g.dx / 2,
        onPanResponderRelease: (event, g) => {
          if (g.dx > 55 && !actions) menu();
        },
      }),
    [stack],
  );
  const common = {
    fontsReady,
    actions,
    designWidth,
    fold,
    id,
    scale,
    values,
    go,
    choose: (options, set) => setPicker({ options, set }),
    search: () => setPicker({ search: true }),
  };
  const records = React.useMemo(
    () =>
      [
        4, 6, 41, 96, 98, 99, 118, 123, 124, 125, 127, 128, 132, 142, 143, 144, 145, 146, 147, 148,
      ].includes(id)
        ? splitRecords(body)
        : null,
    [body, id],
  );
  const bottom = footer.length ? Math.min(...footer.map((a) => a.box[1])) : 820;
  const sheetHeight =
    Math.max(...sheet.map((a) => a.box[1] + a.box[3]), 820) - data.sheetTop;
  const isProposal = id === 86 || (id >= 136 && id <= 140);
  return (
    <SafeAreaView style={s.fill}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        {...edge.panHandlers}
        style={[
          s.fill,
          {
            width: designWidth * scale,
            alignSelf: "center",
            backgroundColor: isProposal ? "#fbf7ec" : "white",
          },
        ]}
      >
        <View
          style={[s.fill, isProposal && { backgroundColor: "#fbf7ec" }]}
          key={id}
          testID={"screen-" + id}
        >
          {records ? (
            <Records records={records} common={common} />
          ) : (
            <ScrollView
              style={[s.fill, isProposal && { backgroundColor: "#fbf7ec" }]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={{ height: (bodyHeight + 12) * scale }}>
                <Elements {...common} layer="body" nodes={body} />
              </View>
              {!!flowLabels[id] &&
                !body.some((a) => a.label === flowLabels[id]) && (
                  <Pressable style={s.next} onPress={() => go(next[id])}>
                    <Text style={s.nextText}>{flowLabels[id]} ›</Text>
                  </Pressable>
                )}
              {id === 140 && (
                <View style={{ padding: 16, gap: 12 }}>
                  <Image
                    style={s.photo}
                    source={require("./assets/proposal/site-telangana-foods.jpg")}
                  />
                  <Image
                    style={s.photo}
                    source={require("./assets/proposal/site-unibic.jpg")}
                  />
                  <Image
                    style={s.photo}
                    source={require("./assets/proposal/site-marino.jpg")}
                  />
                  <Image
                    style={s.photo}
                    source={require("./assets/proposal/site-tripura.jpg")}
                  />
                </View>
              )}
            </ScrollView>
          )}
          {overlay.length > 0 && (
            <View
              pointerEvents="box-none"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: (data.tab ? 759 : 820) * scale,
              }}
            >
              <Elements {...common} layer="overlay" nodes={overlay} />
            </View>
          )}
          {footer.length > 0 && (
            <View style={{ height: (820 - bottom) * scale }}>
              <Elements
                {...common}
                layer="footer"
                nodes={footer}
                offset={bottom}
              />
            </View>
          )}
        </View>
        {!!data.tab && (
          <Tabs go={go} menu={menu} current={id} selected={data.tab} />
        )}
        {sheet.length > 0 && (
          <View
            style={[StyleSheet.absoluteFill, { justifyContent: "flex-end" }]}
          >
            <Pressable
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: "rgba(20,32,27,0.28)" },
              ]}
              onPress={() => go(-1)}
              accessibilityLabel="Dismiss"
            />
            <ScrollView
              key={id}
              keyboardShouldPersistTaps="handled"
              style={{
                backgroundColor: "white",
                flexGrow: 0,
                maxHeight: height * (id >= 96 ? 0.88 : 0.78),
                boxShadow: "0px -10px 30px rgba(31,36,33,.14)",
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
              }}
            >
              <View style={{ height: sheetHeight * scale }}>
                <Elements
                  {...common}
                  nodes={sheet}
                  layer="sheet"
                  offset={data.sheetTop}
                />
              </View>
            </ScrollView>
          </View>
        )}
      </KeyboardAvoidingView>
      {picker && (
        <Picker exit={exit} workspace={openModule ? () => openModule(id) : undefined} picker={picker} close={() => setPicker(null)} go={go} />
      )}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "white" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: "#dae4de",
  },
  title: { margin: 16, fontSize: 20, fontFamily: "Inter700", color: "#14201b" },
  control: { paddingHorizontal: 16, justifyContent: "center", minHeight: 44 },
  link: { color: "#0f4a3a", fontFamily: "Inter700", fontSize: 13 },
  meta: {
    fontFamily: "Inter500",
    fontSize: 11,
    color: "#66756d",
    flexShrink: 1,
  },
  choice: {
    marginHorizontal: 12,
    padding: 14,
    flexDirection: "row",
    backgroundColor: "#F2F5F3",
    marginBottom: 5,
    borderRadius: 15,
  },
  label: { flex: 1, fontSize: 14, fontFamily: "Inter500", color: "#14201B" },
  group: {
    margin: 16,
    textTransform: "uppercase",
    fontSize: 11,
    fontFamily: "Inter700",
    color: "#66756d",
  },
  input: {
    marginHorizontal: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#D9E2DC",
    borderRadius: 12,
    color: "#14201B",
    fontSize: 16,
  },
  tabs: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderColor: "#e7eae9",
    paddingHorizontal: 10,
  },
  tab: {
    flex: 1,
    height: 60,
    paddingBottom: 5,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  next: {
    marginHorizontal: 14,
    marginBottom: 24,
    borderRadius: 14,
    padding: 13,
    backgroundColor: "#0f4a3a",
    alignItems: "center",
  },
  nextText: { fontFamily: "Inter700", color: "white" },
  photo: { width: "100%", height: 185, borderRadius: 12 },
});
