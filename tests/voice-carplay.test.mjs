import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const carplay = readFileSync(new URL("../docs/APPLE-CARPLAY.md", import.meta.url), "utf8");

test("le réglage de voix IA est conservé après rechargement", () => {
  assert.match(app, /localStorage\.setItem\("kitt-voice-ai", String\(cfg\.voiceAI\)\)/);
  assert.match(app, /localStorage\.getItem\("kitt-voice-ai"\) === "true"/);
});

test("l'utilisateur peut écouter la voix française choisie avant de l'enregistrer", () => {
  assert.match(html, /id="previewVoiceButton"/);
  assert.match(app, /previewVoiceButton/);
  assert.match(app, /new SpeechSynthesisUtterance\(/);
  assert.match(app, /configureLocalKittVoice\(preview, selected\)/);
});

test("la documentation distingue AirPlay miroir et véritable application CarPlay", () => {
  assert.match(carplay, /recopie AirPlay de l'écran iPhone, pas une application CarPlay/);
  assert.match(carplay, /véhicule stationné/);
});
