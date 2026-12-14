const cache = new Map();

// Home can mount before the font files and the rest of the catalog are read.
export function layoutFor(id, width) {
  if (id === 0) {
    if (width === 360) return require("./layouts/w360-0.json");
    if (width === 412) return require("./layouts/w412-0.json");
    return require("./screens/000-Today-member.json");
  }
  const key = width + "/" + id;
  if (cache.has(key)) return cache.get(key);
  const bank = require("./screen-data.json");
  const { toByteArray } = require("base64-js");
  const { inflateSync, strFromU8 } = require("fflate");
  const page = bank[width]?.[id] || bank[390][id];
  const data = JSON.parse(strFromU8(inflateSync(toByteArray(page))));
  if (cache.size >= 10) cache.delete(cache.keys().next().value);
  cache.set(key, data);
  return data;
}
