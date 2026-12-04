import test from "node:test";
import assert from "node:assert/strict";
import worker from "../server/worker.js";

test("Worker répond aux pré-requêtes CORS", async () => {
  const response = await worker.fetch(new Request("https://kitt.example.workers.dev/chat", {
    method: "OPTIONS",
    headers: { Origin: "https://samirmezghenna-droid.github.io" }
  }), {});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
  assert.match(response.headers.get("Access-Control-Allow-Methods"), /POST/);
});

test("Worker refuse une origine non autorisée", async () => {
  const response = await worker.fetch(new Request("https://kitt.example.workers.dev/chat", {
    method: "POST",
    headers: { Origin: "https://unexpected.example", "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "Bonjour" }] })
  }), { ALLOWED_ORIGIN: "https://samirmezghenna-droid.github.io" });
  assert.equal(response.status, 403);
});

test("Worker signale une méthode non autorisée", async () => {
  const response = await worker.fetch(new Request("https://kitt.example.workers.dev/chat", {
    method: "GET"
  }), {});
  assert.equal(response.status, 405);
});

test("Worker signale une clé API absente pour la voix", async () => {
  const response = await worker.fetch(new Request("https://kitt.example.workers.dev/voice", {
    method: "POST",
    body: "v=0"
  }), {});
  assert.equal(response.status, 503);
});

test("Worker valide le SDP avant l'appel Realtime", async () => {
  const response = await worker.fetch(new Request("https://kitt.example.workers.dev/voice", {
    method: "POST",
    body: ""
  }), { OPENAI_API_KEY: "test-key" });
  assert.equal(response.status, 400);
});

test("Worker configure la voix Realtime à vitesse normale", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamUrl = "";
  let upstreamAuthorization = "";
  let session = null;
  globalThis.fetch = async (url, init) => {
    upstreamUrl = String(url);
    upstreamAuthorization = init.headers.Authorization;
    const sessionFile = init.body.get("session");
    session = JSON.parse(await sessionFile.text());
    return new Response("v=0\\r\\n", {
      status: 200,
      headers: { "Content-Type": "application/sdp" }
    });
  };

  try {
    const response = await worker.fetch(new Request("https://kitt.example.workers.dev/voice", {
      method: "POST",
      headers: { Origin: "https://samirmezghenna-droid.github.io" },
      body: "v=0\\r\\n"
    }), {
      OPENAI_API_KEY: "test-key",
      ALLOWED_ORIGIN: "https://samirmezghenna-droid.github.io"
    });

    assert.equal(response.status, 200);
    assert.equal(upstreamUrl, "https://api.openai.com/v1/realtime/calls");
    assert.equal(upstreamAuthorization, "Bearer test-key");
    assert.equal(session.model, "gpt-realtime-2.1-mini");
    assert.equal(session.audio.output.speed, 1);
    assert.equal(session.output_modalities[0], "audio");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
