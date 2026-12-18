// BLACKOUT nutzt klassische Skripte (globale Variablen). Darum laden wir js/data.js in einen vm-Kontext
// mit einem localStorage-Ersatz und prüfen Speicherstand und Fortschritt.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";

const code = fs.readFileSync(new URL("../js/data.js", import.meta.url), "utf8");

// Ersatz für DOM-Elemente: nimmt jede Zuweisung und jeden Aufruf an
function attrappe() {
  const t = function () {};
  return new Proxy(t, { get: (_, k) => (k === Symbol.toPrimitive ? () => "" : k === "style" || k === "classList" || k === "dataset" ? attrappe() : attrappe()), set: () => true, apply: () => attrappe() });
}

function lade(gespeichert) {
  const store = new Map(gespeichert === undefined ? [] : [["blackout_save_v1", gespeichert]]);
  const ctx = {
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    structuredClone, console, Math, Date, JSON, Object, Array, Set,
    document: { getElementById: () => attrappe(), querySelector: () => attrappe(), querySelectorAll: () => [], createElement: () => attrappe(), addEventListener() {} },
    window: {}, location: { search: "", hostname: "localhost" },
  };
  vm.createContext(ctx);
  vm.runInContext(code + "\n;this.__api={get save(){return save},loadSave,persist,worldCleared,unownedOfWorld,cosmeticsOfWorld,WORLDS,COSMETICS,DEFAULT_SAVE};", ctx);
  return { api: ctx.__api, store };
}

test("Ohne Speicherstand startet BLACKOUT mit den Standardwerten", () => {
  const { api } = lade();
  assert.equal(api.save.highscore, 0);
  assert.deepEqual(api.save.progress, { 1: 0, 2: 0, 3: 0, 4: 0 });
  assert.ok(api.save.owned.includes("weapon_pulse"));
});

test("Ein kaputter Speicherstand bricht das Spiel nicht, es gibt die Standardwerte", () => {
  for (const muell of ["{kaputt", "null", "[]", ""]) {
    const { api } = lade(muell);
    assert.equal(typeof api.save.highscore, "number", `Eingabe: ${muell}`);
    assert.ok(Array.isArray(api.save.owned));
  }
});

test("Ältere Speicherstände werden mit neuen Standardfeldern ergänzt", () => {
  const alt = JSON.stringify({ highscore: 1234, progress: { 1: 3 }, owned: ["skin_ash"], equipped: { skin: "skin_ash" } });
  const { api } = lade(alt);
  assert.equal(api.save.highscore, 1234);
  assert.equal(api.save.progress[1], 3);
  assert.equal(api.save.progress[4], 0, "fehlende Welten werden ergänzt");
  assert.ok(api.save.owned.includes("skin_ash") && api.save.owned.includes("weapon_pulse"), "Startausrüstung bleibt");
  assert.equal(api.save.equipped.weapon, "weapon_pulse", "fehlende Slots werden ergänzt");
  assert.equal(api.save.equipped.skin, "skin_ash");
});

test("persist schreibt einen lesbaren Speicherstand", () => {
  const { api, store } = lade();
  api.save.highscore = 999;
  api.persist();
  assert.equal(JSON.parse(store.get("blackout_save_v1")).highscore, 999);
});

test("Jede Welt hat Level, jede Kosmetik gehört zu einer bekannten Welt oder zur Startausrüstung", () => {
  const { api } = lade();
  const ids = api.WORLDS.map(w => w.id);
  assert.ok(ids.length >= 1);
  for (const w of api.WORLDS) assert.ok(w.levels.length > 0, `Welt ${w.id} hat Level`);
  for (const [id, meta] of Object.entries(api.COSMETICS)) assert.ok(meta.world === 0 || meta.secret === true || ids.includes(meta.world), `${id}: Welt ${meta.world} existiert (0 = Startausrüstung, geheime Belohnungen sind ausgenommen)`);
});

test("worldCleared und unownedOfWorld folgen dem Fortschritt", () => {
  const { api } = lade();
  const w = api.WORLDS[0];
  assert.equal(api.worldCleared(w.id), false);
  api.save.progress[w.id] = w.levels.length;
  assert.equal(api.worldCleared(w.id), true);
  const frei = api.unownedOfWorld(w.id);
  for (const id of frei) assert.ok(!api.save.owned.includes(id));
});
