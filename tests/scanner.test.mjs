import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

test("le modulateur contient exactement trois colonnes LED", () => {
  assert.equal((html.match(/class="scanner-column(?: scanner-side-column| scanner-center-column)?"/g) || []).length, 3);
  assert.match(html, /scanner-side-column/);
  assert.match(html, /scanner-center-column/);
});

test("les trois colonnes partagent la même géométrie responsive", () => {
  assert.match(css, /\.scanner-column,\.scanner-center-column,\.scanner-side-column\{[\s\S]*?flex:0 0 clamp\(27px,7vw,38px\)!important/);
  assert.match(css, /\.scanner-column i\{[\s\S]*?flex:1 1 0!important/);
});

test("le balayage garde les extrémités latérales éteintes et parcourt le centre entier", () => {
  assert.match(app, /const isSideEndpoint = !isCenter && \(index === 0 \|\| index === leds\.length - 1\)/);
  assert.match(app, /const motionIntensity = isSideEndpoint \? 0/);
  assert.match(app, /const distance = Math\.abs\(index - middle\)/);
});

test("la veille reste atténuée sans supprimer les LED", () => {
  assert.match(app, /led\.style\.setProperty\("opacity", "0\.22"/);
});
