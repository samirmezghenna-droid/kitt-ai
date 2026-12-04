// Optional cloud voice output through the secured Cloudflare Worker.
let activePeer = null;
let activeAudio = null;

export async function speakKitt(text, chatEndpoint, hooks = {}) {
  if (!chatEndpoint || !window.RTCPeerConnection) return false;
  let voiceEndpoint;
  try {
    const endpoint = new URL(chatEndpoint);
    endpoint.pathname = endpoint.pathname.replace(/\\/+$/, "").replace(/\\/chat$/i, "") + "/voice";
    voiceEndpoint = endpoint.toString();
  } catch {
    return false;
  }

  const pc = new RTCPeerConnection();
  const audio = new Audio();
  audio.autoplay = true;
  audio.playsInline = true;
  let audioContext = null;
  let animationFrame = 0;
  activePeer = pc;
  activeAudio = audio;

  const cleanup = () => {
    if (animationFrame) cancelAnimationFrame(animationFrame);
    try { audioContext?.close(); } catch {}
    try { pc.close(); } catch {}
    audio.pause();
    audio.srcObject = null;
    if (activePeer === pc) activePeer = null;
    if (activeAudio === audio) activeAudio = null;
    hooks.onAudioLevel?.(0);
  };

  try {
    pc.addTransceiver("audio", { direction: "recvonly" });
    pc.ontrack = event => {
      const stream = event.streams?.[0];
      if (!stream) return;
      audio.srcObject = stream;
      audio.play().catch(() => {});
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        try {
          audioContext = new AudioContextClass();
          const source = audioContext.createMediaStreamSource(stream);
          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const samples = new Uint8Array(analyser.fftSize);
          const sample = () => {
            analyser.getByteTimeDomainData(samples);
            let sum = 0;
            for (const value of samples) {
              const normalized = (value - 128) / 128;
              sum += normalized * normalized;
            }
            hooks.onAudioLevel?.(Math.sqrt(sum / samples.length));
            animationFrame = requestAnimationFrame(sample);
          };
          audioContext.resume().then(sample).catch(() => {});
        } catch {}
      }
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
          reject(new Error(data.error?.message || "Realtime voice response error"));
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
