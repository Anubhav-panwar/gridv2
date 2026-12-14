// Offline catalog consistency checks. Run with npm test.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const manifest = require("./catalog.json");
const icons = require("./icons.json");
const files = [
  ...fs
    .readFileSync("screens.js", "utf8")
    .matchAll(/require\(['"]([^'"]+\.json)['"]\)/g),
].map((m) => m[1]);
assert.equal(manifest.length, files.length);
assert.equal(new Set(files).size, files.length);
for (const [index, file] of files.entries()) {
  const screen = require(file);
  assert.ok(file.includes("/" + String(index).padStart(3, "0") + "-"), file);
  assert.ok(screen.layers.body.length && manifest[index].title, file);
  for (const node of Object.values(screen.layers).flat()) {
    assert.ok(node.box.length === 4 && node.box.every(Number.isFinite), file);
    if (node.kind === "image")
      assert.ok(fs.existsSync("assets/" + node.asset), file);
    if (node.kind === "svg")
      assert.ok(icons[node.icon]?.includes("<svg"), file);
  }
}
for (const link of [
  require("./detailLinks.json"),
  require("./rowLinks.json"),
]) {
  for (const target of Object.values(link)) assert.ok(files[target]);
}
console.log(
  "Verified " +
    files.length +
    " native screens, asset references and record links",
);
for (const width of [360, 412]) {
  for (let id = 0; id <= 140; id++) {
    const screen = require("./layouts/w" + width + "-" + id + ".json");
    assert.ok(screen.layers.body.length > 0 && screen.height > 0, id);
    const regular = require(files[id]);
    assert.equal(screen.tab, regular.tab, "Tab mismatch on " + id);
    for (const node of Object.values(screen.layers).flat()) {
      assert.ok(node.box.every(Number.isFinite));
      if (node.kind === "image")
        assert.ok(fs.existsSync("assets/" + node.asset));
      if (node.kind === "svg") assert.ok(icons[node.icon]);
    }
  }
}
console.log("Verified compact and wide phone layouts.");
const { inflateSync, strFromU8 } = require("fflate");
const { toByteArray } = require("base64-js");
const bank = require("./screen-data.json");
for (const [width, entries] of Object.entries(bank)) {
  assert.equal(entries.length, width === "390" ? manifest.length : 141);
  entries.forEach((entry, id) => {
    if (!id) return;
    const decoded = strFromU8(inflateSync(toByteArray(entry)));
    const source =
      width === "390" ? files[id] : "./layouts/w" + width + "-" + id + ".json";
    assert.ok(
      decoded === JSON.stringify(require(source)),
      "Repack needed: " + source,
    );
  });
}
console.log("All compressed screen records match their source files.");

// Font, logo and route checks cover all base states and compact/wide variants.
const path = require('node:path');
const crypto = require('node:crypto');
const faceSource = fs.readFileSync('fonts.js', 'utf8');
const faces = new Set();
for (const match of faceSource.matchAll(/(\w+): require\("(.+?\.ttf)"\)/g)) {
  assert.ok(fs.statSync(match[2]).size > 1024, match[2]);
  faces.add(match[1]);
}
const routes = require('./modules.json');
assert.equal(routes.length, manifest.length);
for (const route of new Set(routes)) {
  const base = path.join('../../app/(app)',route);
  assert.ok(fs.existsSync(base+'.tsx') || fs.existsSync(path.join(base,'index.tsx')), route);
}
const artwork = new Set();
let count = 0;
for (const name of [...files,...fs.readdirSync('layouts').map(name=>'./layouts/'+name)]) {
  for (const node of Object.values(require(name).layers).flat()) {
    if (node.kind === 'image') artwork.add(node.asset);
    if (node.kind !== 'text' && node.kind !== 'field') continue;
    const face = (node.face || 'Inter') + (node.weight || 400) + (node.italic ? 'Italic' : '');
    assert.ok(faces.has(face), name+' '+face);
    assert.ok(!String(node.value).includes('\uFFFD'),name);
    count++;
  }
}
for (const file of artwork) {
  const hash = crypto.createHash('sha1').update(fs.readFileSync('assets/'+file)).digest('hex');
  assert.equal(hash.slice(0,12),file.split('.')[0]);
}
console.log('Verified '+count+' text and input records, '+artwork.size+' original images and '+routes.length+' module links.');
