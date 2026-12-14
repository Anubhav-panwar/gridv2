// Keep the editable design data outside Metro's module graph.
// Each record is compressed independently. The app only decodes the open page.
const fs = require("node:fs");
const path = require("node:path");
const { deflateRawSync } = require("node:zlib");
const root = __dirname;
function encode(file) {
  const content = JSON.stringify(
    JSON.parse(fs.readFileSync(path.join(root, file), "utf8")),
  );
  return deflateRawSync(Buffer.from(content), { level: 9 }).toString("base64");
}
const files = fs
  .readdirSync(path.join(root, "screens"))
  .filter((f) => f.endsWith(".json"))
  .sort();
if (files.length !== require("./catalog.json").length)
  throw Error("Missing screen data");
const packed = {
  390: files.map((file, i) => {
    if (!file.startsWith(String(i).padStart(3, "0") + "-"))
      throw Error("Unexpected screen order: " + file);
    return i === 0 ? null : encode("screens/" + file);
  }),
};
for (const width of [360, 412]) {
  packed[width] = Array.from({ length: 141 }, (_, i) =>
    i === 0 ? null : encode("layouts/w" + width + "-" + i + ".json"),
  );
}
const target = path.join(root, "screen-data.json");
const json = JSON.stringify(packed);
if (!fs.existsSync(target) || fs.readFileSync(target, "utf8") !== json)
  fs.writeFileSync(target, json);
console.log("Packed " + files.length + " screens and responsive layouts.");
