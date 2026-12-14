import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

test("l'essai et les réponses utilisent les mêmes réglages vocaux iPhone", () => {
  assert.match(app, /const KITT_VOICE_RATE = 0\.94/);
  assert.match(app, /const KITT_VOICE_PITCH = 0\.88/);
  assert.match(app, /function configureLocalKittVoice\(utterance, voice = frenchVoice\(\)\)/);
  assert.match(app, /configureLocalKittVoice\(utterance\)/);
  assert.match(app, /configureLocalKittVoice\(preview, selected\)/);
  assert.match(app, /const voice = configureLocalKittVoice\(cue\)/);
  assert.doesNotMatch(app, /cue\.pitch = 0\.78/);
});

test("l'application annonce la voix iOS réellement sélectionnée sans inventer son genre", () => {
  assert.match(app, /VOIX KITT : /);
  assert.match(app, /iOS ne fournit pas de métadonnée fiable sur le genre d'une voix/);
});


test("Daniel reste visible même si iOS le déclare dans une langue non française", () => {
  assert.match(app, /function selectableKittVoices\(\)/);
  assert.match(app, /item\.lang\?\.toLowerCase\(\)\.startsWith\("fr"\) \|\| \/\\\\bdaniel\\\\b\/i\.test\(item\.name\)/);
  assert.match(app, /const voices = selectableKittVoices\(\)/);
  assert.match(app, /const available = selectableKittVoices\(\)/);
});
