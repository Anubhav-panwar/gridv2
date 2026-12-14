import { ordered } from "./ordering";
import React, { useMemo, useState } from "react";
import { View, Text, FlatList } from "react-native";
import Elements from "./Elements";

// Keep the tab-specific metrics in the header while virtualizing long record lists.
export function splitRecords(nodes) {
  const rows = nodes.filter(
    (a) =>
      a.kind === "action" &&
      /^(m-lead|p-tc otask|p-li v101item|p-li (sel )?t(edit|sel) |p-li v4go person)/.test(a.key),
  );
  if (!rows.length) return null;
  const start = rows[0].box[1];
  const header = nodes.filter(
    (a) => a.box[1] < start - 0.1 && a.box[1] + a.box[3] < start + 20,
  );
  const cards = rows.map((row, index) => {
    const top = row.box[1],
      height = row.box[3];
    const parts = nodes.filter(
      (a) => a.box[1] >= top - 0.1 && a.box[1] < top + height - 0.1,
    );
    return {
      index,
      top,
      height,
      parts,
      terms: parts
        .map((x) => x.value || x.label || "")
        .join(" ")
        .toLowerCase(),
    };
  });
  return { start, header, cards };
}
export default function Records({ records, common }) {
  const { scale } = common;
  const [query, filter] = useState("");
  const [sort, setSort] = useState(null);
  const onSort = (key) =>
    setSort((prev) =>
      prev?.key !== key
        ? { key, dir: 1 }
        : prev.dir === 1
          ? { key, dir: -1 }
          : null,
    );
  const rows = useMemo(
    () =>
      ordered(
        records.cards.filter((r) =>
          r.terms.includes(query.trim().toLowerCase()),
        ),
        sort,
      ),
    [query, records, sort],
  );
  const header = (
    <View style={{ height: records.start * scale }}>
      <Elements
        {...common}
        layer="header"
        nodes={records.header}
        filter={filter}
        sort={sort}
        onSort={onSort}
      />
    </View>
  );
  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => String(r.index)}
      initialNumToRender={7}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      windowSize={5}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <Text style={{ fontFamily: "Inter600", color: "#66756d", padding: 20 }}>
          No matching records
        </Text>
      }
      contentContainerStyle={{ paddingBottom: 70 }}
      renderItem={({ item }) => (
        <View style={{ height: (item.height + 8) * scale }}>
          <Elements
            {...common}
            layer={"record" + item.index}
            nodes={item.parts}
            offset={item.top}
            rowIndex={item.index}
          />
        </View>
      )}
    />
  );
}
