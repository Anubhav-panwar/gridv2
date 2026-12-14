import rows from "./rowLinks.json";
import links from "./detailLinks.json";

export const tabs = ["Today", "Tasks", "Leads", "Vendors", "More"];
export const home = [0, 96, 4, 38, 8];
export const next = {
  9: 12,
  10: 23,
  11: 23,
  12: 13,
  13: 17,
  14: 13,
  16: 13,
  17: 18,
  18: 22,
  21: 22,
  22: 23,
  23: 25,
  29: 31,
  30: 31,
  31: 32,
  32: 33,
  33: 34,
  35: 34,
  36: 37,
  42: 43,
  43: 44,
  44: 45,
  45: 46,
  46: 51,
  48: 51,
  50: 48,
  86: 136,
  136: 137,
  137: 138,
  138: 139,
  139: 140,
  87: 88,
  88: 89,
  89: 90,
  108: 109,
  109: 107,
  113: 114,
  131: 107,
  135: 133,
};
export const flowLabels = {
  12: "Continue to contact",
  17: "Continue to consumption",
  18: "Review lead",
  22: "Save lead",
  46: "Save vendor",
};
export function destination(id, a) {
  const k = a.key || "",
    l = a.label || "",
    t = l.split("\n")[0];
  if (id >= 91 && id <= 95) {
    const fieldTabs = {
      "Live map": 91,
      "Check-ins": 92,
      Report: 93,
      Performance: 94,
    };
    if (Object.hasOwn(fieldTabs, t)) return fieldTabs[t];
    if (/^Open .*day/.test(t)) return 95;
  }
  if (id === 104 && /olead/.test(k)) return 106;
  if (/oann/.test(k)) return 114;
  if (id === 112 && /p-fab|New announcement/.test(k + l)) return 113;
  if (/otask|v101item|v4go person/.test(k) && rows[id + "-" + a.row] != null)
    return rows[id + "-" + a.row];
  if (/v101msend|apsend|rsend|shclose/.test(k) && id !== 97) return -1;
  if (k.includes("m-opt") && [15, 20, 47, 49].includes(id)) return -1;
  if (id === 19 && /^Done/.test(t)) return -1;
  if (id === 28 && /^Save/.test(t)) return -1;
  if (id === 40 && /^Show|Reset/.test(t)) return 38;
  if (id === 66 && /^Apply|Reset/.test(t)) return t === "Apply" ? 67 : 65;
  if (id === 51 && t === "Add quote") return 48;
  if (id === 140 && t === "Save proposal") return 25;
  if (k.includes("notifs")) return 2;
  if (/v4go me|p-avb/.test(k)) return 130;
  if (
    /^(Cancel|Close|Back|Dismiss|‹ Back|← Back)$/i.test(t) ||
    k.endsWith(" back")
  )
    return -1;
  if (/Save draft/i.test(t)) return 24;
  if (/prev$/.test(k)) return -1;
  if (/^Step [1-6]:/.test(t))
    return [86, 136, 137, 138, 139, 140][Number(t[5]) - 1];
  if (/^Next|^Continue|^Save lead|^Save vendor/i.test(t) || k.endsWith(" next"))
    return next[id];
  if (k.includes("p-fab") && id === 112) return 113;
  if (/fclear/.test(k)) return 96;
  if (id === 8 && /v10list/.test(k)) return 55;
  if (id === 8 && /mytime/.test(k)) return 122;
  if (id === 8 && /timings/.test(k)) return 118;
  if (id === 8 && /reports/.test(k)) return 65;
  if (id === 55 && k.includes("mfab")) return 48;
  if (k.includes("mfab")) return id === 38 || id === 41 ? 42 : 9;
  if (k.includes("m-lead")) {
    if (id === 41 || id === 38) return 51;
    return links[id + "-" + a.row] ?? 25;
  }
  if (k.includes("fsheet")) return 97;
  if (k.includes("fcol"))
    return { todo: 96, week: 144, prog: 145, done: 146 }[k.split(" ").pop()];
  if (k.includes("otask")) return 100;
  if (k.includes("lremq")) return 105;
  if (k.includes("olead")) return 106;
  if (/remq|remopen/.test(k)) return 101;
  if (k.includes("v101doc")) return 134;
  if (k.includes("v101sw"))
    return t === "Both" ? 132 : t === "LB Nagar" ? 147 : 148;
  if (k.includes("v4dbr"))
    return t === "Today" ? 125 : t === "Last week" ? 124 : 123;
  if (k.includes("v4pv")) return t === "Directory" ? 128 : 127;
  if (k.includes("v11tv")) return t === "Summary" ? 0 : 141;
  if (k.includes("v9go"))
    return /leave/i.test(l)
      ? 107
      : /material/i.test(l)
        ? 133
        : /follow/i.test(l)
          ? 104
          : 100;
  if (k.includes("td-tk")) return 99;
  if (k.includes("td-fu")) return 104;
  if (k.includes("td-in")) return 2;
  if (k.includes("tab mytime")) return 122;
  if (k.includes("v4tab reports")) return 65;
  if (/v4prof|v4person|v4pop|v4pp/.test(k)) return 129;
  if (id === 8) {
    for (const [pattern, n] of [
      [/^Leave/, 107],
      [/^Announcements/, 115],
      [/^Stock/, 132],
      [/^New item/, 55],
      [/^Field/, 91],
      [/^Dashboard/, 123],
      [/^People/, 127],
      [/^My profile/, 130],
      [/draft/i, 24],
      [/^Sync/, 81],
      [/Priority/, 61],
      [/Master/, 75],
      [/report/i, 65],
      [/permission/i, 64],
    ])
      if (pattern.test(t)) return n;
  }
  if (id === 9)
    return /^Retail/.test(t)
      ? 10
      : /^SAAS/.test(t)
        ? 11
        : /Industrial/.test(t)
          ? 12
          : null;
  if ([4, 6, 142, 143].includes(id)) {
    if (t === "Industrial") return 4;
    if (t === "Retail") return 142;
    if (t === "TEaaS") return 143;
    if (/Follow-ups/.test(t)) return 104;
    if (k.includes("m-select")) return 5;
    if (/m-link|m-chip|v12srt/.test(k)) return 7;
  }
  if ([5, 7].includes(id))
    return /^Show/.test(t) ? 6 : /Clear|Reset/.test(t) ? 4 : null;
  if (id === 97 && /^Show|^Clear/.test(t)) return t === "Clear" ? 96 : 98;
  if ([12, 16].includes(id) && /m-select/.test(k)) return 15;
  if ([17, 18].includes(id) && /m-select/.test(k))
    return /equipment/i.test(t) ? 19 : 20;
  if ([38, 39, 40, 41].includes(id)) {
    if (t === "Vendors") return 41;
    if (t === "Items & quotes") return 38;
    if (t === "Compare") return 57;
    if (k === "ddb") return 39;
    if (/m-link|m-select/.test(k)) return 40;
  }
  if (id === 42 && k.includes("m-select")) return 47;
  if (id === 48 && k.includes("m-select")) return 49;
  if (id >= 65 && id <= 74) {
    if (k.includes("m-select")) return 66;
    if (!t) return a.box[0] < 190 ? -1 : 74;
    if (["Overview", "Pipeline", "Field", "Vendors"].includes(t))
      return { Overview: 65, Pipeline: 68, Field: 71, Vendors: 73 }[t];
  }
  if (id === 25 || id >= 149 || [26, 27].includes(id)) {
    if (!t && k.includes("m-link")) return a.box[0] < 190 ? -1 : 28;
    if (k.includes("m-chip")) return 28;
  }
  if ([107, 110].includes(id) && /olv|appeal|rejected/i.test(k + l))
    return id === 107 ? 108 : 111;
  if ([127, 128].includes(id) && k.includes("p-li")) return 129;
  if (id === 112 && k.includes("p-li")) return 114;
  if (id === 118 && k.includes("p-li")) return 119;
  if (id === 91 && k.includes("p-li")) return 95;
  for (const [pat, n] of [
    [/^Pin on map|current location/i, 14],
    [/^Check in/i, 29],
    [/^Check out/i, 33],
    [/^Generate proposal/i, 86],
    [/^(View|Download) estimate/i, 36],
    [/^Share estimate/i, 37],
    [/^Log activity/i, 35],
    [/^Visit log/i, 34],
    [/^Create task/i, 96],
    [/^Update stage/i, 28],
    [/^Add quotation/i, 48],
    [/^Scan quotation/i, 50],
    [/^Deliveries/i, 133],
    [/^Request material/i, 135],
    [/^Apply leave/i, 131],
    [/^Appeal/i, 109],
    [/^Compose|^New announcement/i, 113],
    [/^Remind/i, 101],
    [/^Reports/i, 65],
    [/^Dashboard/i, 123],
    [/^Comment/i, 102],
    [/^Plant types/i, 76],
    [/^Equipment master/i, 78],
    [/^Fuel master/i, 79],
    [/^Permissions/i, 64],
  ])
    if (pat.test(t)) return n;
  return null;
}
