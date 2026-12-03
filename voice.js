// Optional cloud voice output through the secured Cloudflare Worker.
let activePeer = null;
let activeAudio = null;

export async function speakKitt(text, chatEndpoint, hooks = {}) {
  if (!chatEndpoint || !window.RTCPeerConnection) return false;
  const voiceEndpoint = chatEndpoint.replace(/\/chat\/?$/, "/voice");
  const pc = new RTCPeerConnection();
  const audio = new Audio();
  audio.autoplay = true;
  audio.playsInline = true;
  activePeer = pc;
  activeAudio = audio;

  const cleanup = () => {
    try { pc.close(); } catch {}
    audio.pause();
    audio.srcObject = null;
    if (activePeer === pc) activePeer = null;
    if (activeAudio === audio) activeAudio = null;
  };

  try {
    pc.addTransceiver("audio", { direction: "recvonly" });
    pc.ontrack = event => {
      audio.srcObject = event.streams[0];
      audio.play().catch(() => {});
    };

    const channel = pc.createDataChannel("oai-events");
    const opened = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Realtime channel timeout")), 12000);
      channel.onopen = () => { clearTimeout(timer); resolve(); };
      channel.onerror = () => { clearTimeout(timer); reject(new Error("Realtime channel error")); };
      pc.onconnectionstatechange = () => {
        if (["failed", "closed"].includes(pc.connectionState)) {
          clearTimeout(timer);
          reject(new Error("Realtime connection failed"));
        }
      };
    });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const response = await fetch(voiceEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/sdp" },
      body: pc.localDescription.sdp
    });
    if (!response.ok) throw new Error("Voice worker: " + response.status);
    const answer = await response.text();
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
    await opened;

    const completed = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Voice response timeout")), 45000);
      channel.onmessage = event => {
        let data;
        try { data = JSON.parse(event.data); } catch { return; }
        if (data.type === "response.created") hooks.onStart?.();
        if (data.type === "response.done") {
          clearTimeout(timer);
          if (data.response?.status === "completed") resolve();
          else reject(new Error("Voice response did not complete"));
        }
        if (data.type === "error") {
          clearTimeout(timer);
          reject(new Error(data.error?.message || "Voice response error"));
        }
      };
    });

    channel.send(JSON.stringify({
      type: "conversation.item.create",
      item: { type: "message", role: "user", content: [{ type: "input_text", text: String(text).slice(0, 4000) }] }
    }));
    channel.send(JSON.stringify({
      type: "response.create",
      response: { output_modalities: ["audio"] }
    }));
    await completed;
    await new Promise(resolve => setTimeout(resolve, 700));
    cleanup();
    hooks.onEnd?.();
    return true;
  } catch (error) {
    cleanup();
    hooks.onError?.(error);
    return false;
  }
}
