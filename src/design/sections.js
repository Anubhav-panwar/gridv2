import { useMemo, useState } from "react";

// A heading owns its containing card, or the list up to the next heading.
function regions(data) {
  const nodes = data.layers.body;
  const headers = nodes.filter((a) => a.key?.split(" ").includes("v11h"));
  return nodes
    .filter((a) => a.key === "v11chev")
    .map((arrow, section) => {
      const middle = arrow.box[1] + arrow.box[3] / 2;
      const card = nodes.find(
        (a) =>
          a.key?.includes("v11box") &&
          a.box[1] <= middle &&
          a.box[1] + a.box[3] > middle,
      );
      const start = middle + 13;
      const end = card
        ? card.box[1] + card.box[3] - 8
        : (headers.find((h) => h.box[1] > start)?.box[1] ?? data.height + 8) -
          8;
      return { arrow, section, start, end };
    });
}
export function useSections(id, data) {
  const [state, set] = useState({ id, closed: [] });
  function fold(n) {
    set((s) => {
      const closed = s.id === id ? s.closed : [];
      return {
        id,
        closed: closed.includes(n)
          ? closed.filter((i) => i !== n)
          : [...closed, n],
      };
    });
  }
  return useMemo(() => {
    const list = regions(data);
    const closed = list.filter(
      (r) =>
        id === state.id && state.closed.includes(r.section) && r.end > r.start,
    );
    const project = (y) =>
      closed.reduce(
        (sum, r) => sum - Math.min(Math.max(0, y - r.start), r.end - r.start),
        y,
      );
    const body = [];
    for (const node of data.layers.body) {
      const [x, y, w, h] = node.box;
      if (closed.some((r) => y >= r.start && y < r.end)) continue;
      const arrow = list.find((r) => r.arrow === node);
      const next = closed.length
        ? { ...node, box: [x, project(y), w, project(y + h) - project(y)] }
        : node;
      body.push(
        arrow
          ? { ...next, section: arrow.section, closed: closed.includes(arrow) }
          : next,
      );
    }
    return { body, bodyHeight: project(data.height), fold };
  }, [data, state, id]);
}
