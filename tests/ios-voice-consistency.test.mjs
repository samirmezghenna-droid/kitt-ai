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

test("l'application annonce la voix iOS réellement sélectionnée", () => {
  assert.match(app, /VOIX KITT : /);
  assert.match(app, /VOIX KITT : française par défaut d’iOS/);
});

test("KITT ne propose que des voix françaises et privilégie Thomas", () => {
  assert.match(app, /function selectableKittVoices\(\)/);
  assert.match(app, /filter\(item => item\.lang\?\.toLowerCase\(\)\.startsWith\("fr"\)\)/);
  assert.match(app, /const voices = selectableKittVoices\(\)/);
  assert.match(app, /const available = selectableKittVoices\(\)/);
  assert.match(app, /\\bthomas\\b/i);
  assert.ok(app.includes("fr[-_]fr"), "Thomas doit être préféré pour la locale fr-FR");
  assert.doesNotMatch(app, /Daniel reste visible même si iOS le déclare/);
});
