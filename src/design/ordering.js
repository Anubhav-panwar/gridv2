const priority = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
function value(row, key) {
  const text = row.parts.filter((a) => a.kind === "text").map((a) => a.value);
  const label = row.parts.find((a) => a.kind === "action")?.label || "";
  const words = label.split("\n");
  switch (key) {
    case "Available":
      return Number(text.join(" ").match(/(\d+) available/i)?.[1] || 0);
    case "Dulapally":
    case "LB Nagar":
      return Number(text.join(" ").match(new RegExp(key + " (\\d+)"))?.[1] || 0);
    case "Leads":
    case "Won":
      return Number(label.match(new RegExp("(\\d+) " + key,"i"))?.[1] || 0);
    case "Starts":
      return words[2] || "";
    case "Grace":
      return Number(label.match(/(\d+) min/)?.[1] || 0);
    case "State":
      return words[2]?.split(" · ")[0] || "";
    case "Priority":
      return priority[text.find((v) => v in priority)] ?? 4;
    case "Due": {
      const day = text.find((t) => /^\d+ [A-Z][a-z]{2}/.test(t));
      return day
        ? Date.parse(day.slice(0, 6) + " 2026")
        : Number.MAX_SAFE_INTEGER;
    }
    case "Age":
      return Number(text.join(" ").match(/(\d+) d old/)?.[1] || 0);
    case "Assignee":
      return text.at(-1);
    case "Status":
      return words.at(-1);
    case "Name":
      return words[0].length < 4 ? words[1] : words[0];
    case "Office":
      return words[2] || "";
    case "Check-in":
      return text.find((t) => t.includes(":")) || "";
    case "City":
      return words[1];
    case "Items":
      return Number(label.match(/(\d+) items/)?.[1] || 0);
    default:
      return words[0];
  }
}
export function ordered(rows, sort) {
  if (!sort) return rows;
  return [...rows].sort((a, b) => {
    const x = value(a, sort.key),
      y = value(b, sort.key);
    return (
      sort.dir *
      (typeof x === "number" ? x - y : String(x).localeCompare(String(y)))
    );
  });
}
