import { localCommand, wazeUrl } from "./core.js";
import { speakKitt } from "./voice.js";

const $ = id => document.getElementById(id);
let recognition = null;
let wakeRecognition = null;
let wakeActive = false;
const messages = $("messages");

let cfg = {
  endpoint: localStorage.getItem("kitt-endpoint") || "",
  voice: localStorage.getItem("kitt-voice") !== "false",
  voiceName: localStorage.getItem("kitt-voice-name") || "",
  voiceAI: localStorage.getItem("kitt-voice-ai") === "true",
  sarcasm: localStorage.getItem("kitt-sarcasm") !== "false"
};

$("aiEndpoint").value = cfg.endpoint;
$("voiceEnabled").checked = cfg.voice;
$("voiceAIEnabled").checked = cfg.voiceAI;
populateVoiceChoices();
$("voiceChoice")?.addEventListener("change", event => {
  cfg.voiceName = event.target.value;
  localStorage.setItem("kitt-voice-name", cfg.voiceName);
});
$("sarcasmEnabled").checked = cfg.sarcasm;

function add(who, text) {
  const article = document.createElement("article");
  const heading = document.createElement("b");
  const paragraph = document.createElement("p");
  heading.textContent = who;
  paragraph.textContent = text;
  article.append(heading, paragraph);
  messages.append(article);
  messages.scrollTop = messages.scrollHeight;
}

// iOS Safari peut ne publier sa liste de voix qu'après voiceschanged.
// On déclenche son chargement dès l'ouverture de l'application.
if (window.speechSynthesis) {
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener?.("voiceschanged", () => {
    speechSynthesis.getVoices();
    populateVoiceChoices();
  });
  setTimeout(populateVoiceChoices, 250);
}

function frenchVoices() {
  return (speechSynthesis?.getVoices() || [])
    .filter(item => item.lang?.toLowerCase().startsWith("fr"))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

function populateVoiceChoices() {
  const picker = $("voiceChoice");
  if (!picker || !window.speechSynthesis) return;
  const voices = frenchVoices();
  const previous = cfg.voiceName;
  picker.replaceChildren(new Option("Voix française automatique", ""));
  voices.forEach(item => picker.add(new Option(item.name + " — " + item.lang, item.name)));
  if (voices.some(item => item.name === previous)) picker.value = previous;
  else picker.value = "";
}

function frenchVoice() {
  const voices = frenchVoices();
  if (cfg.voiceName) {
    const chosen = voices.find(item => item.name === cfg.voiceName);
    if (chosen) return chosen;
  }
  // Choix automatique : voix française disponible, en privilégiant une voix masculine connue.
  return voices.find(item => /thomas|paul|nicolas|henri|antoine|alexandre|male|homme/i.test(item.name)) ||
    voices.find(item => /fr[-_]fr/i.test(item.lang)) || voices[0] || null;
}

let activeSpeech = null;
let meterTimer = null;
let audioLevel = 0;

function startMeter() {
  const module = document.querySelector(".scanner-module");
  if (!module || meterTimer !== null) return;
  const columns = [...module.querySelectorAll(".scanner-column")];
  const startedAt = performance.now();

  // Modulateur vocal de KITT : la barre centrale balaie verticalement
  // avec une zone lumineuse large ; les deux barres latérales s'allument
  // symétriquement depuis leur milieu vers leurs extrémités.
  const paint = (time) => {
    const box = document.querySelector(".voicebox");
    const speaking = Boolean(box?.classList.contains("speaking") || window.speechSynthesis?.speaking);
    const centerPhase = (time * 0.9) % 2;
    const centerPosition = centerPhase <= 1 ? centerPhase * 6 : (2 - centerPhase) * 6;
    const outwardProgress = ((time * 0.62) % 1) * 4.2;

    columns.forEach((column, columnIndex) => {
      const leds = [...column.querySelectorAll("i")];
      const isCenter = column.classList.contains("scanner-center-column") || columnIndex === 1;
      const middle = (leds.length - 1) / 2;

      leds.forEach((led, index) => {
        if (!speaking) {
          led.classList.remove("meter-on");
          led.style.setProperty("opacity", "0.16", "important");
          led.style.setProperty("filter", "brightness(.72)", "important");
          led.style.setProperty("box-shadow", "none", "important");
          return;
        }

        // La colonne centrale garde une bande lumineuse large qui se déplace.
        // Les côtés se remplissent progressivement du centre vers l'extérieur.
        // Colonne centrale : les 7 LED restent actives à faible intensité,
        // tandis qu'une vague lumineuse large traverse réellement la colonne.
        // Ainsi, le mouvement est visible sur toute la colonne, pas seulement
        // comme un clignotement isolé d'une LED.
        const centerWave = Math.max(0, 1 - Math.abs(index - centerPosition) / 2.15);
        const motionIntensity = isCenter
          ? 0.30 + centerWave * 0.70
          : Math.max(0, Math.min(1, outwardProgress - Math.abs(index - middle) + 1));
        const audioBoost = audioLevel > 0.008 ? Math.min(1.25, 0.82 + audioLevel * 3.2) : 1;
        const intensity = Math.min(1, motionIntensity * audioBoost);
        led.classList.toggle("meter-on", intensity > 0.12);
        led.style.setProperty("opacity", String(isCenter ? 0.12 + intensity * 0.88 : 0.10 + intensity * 0.78), "important");
        led.style.setProperty("filter", `brightness(${isCenter ? 0.78 + intensity * 1.55 : 0.68 + intensity * 1.15})`, "important");
        led.style.setProperty("box-shadow", intensity > 0.12
          ? `0 0 ${isCenter ? 5 + intensity * 10 : 3 + intensity * 7}px rgba(255,25,48,${0.25 + intensity * 0.65}), 0 0 ${isCenter ? 18 : 12}px rgba(220,0,30,${intensity * 0.5})`
          : "none", "important");
      });
    });
  };

  paint(0);
  meterTimer = setInterval(() => paint((performance.now() - startedAt) / 1000), 40);
}
async function speak(text) {
  const scanner = document.querySelector(".voicebox");
  if (!cfg.voice) {
    scanner?.classList.remove("speaking");
    activeSpeech = null;
    audioLevel = 0;
    return;
  }

  if (cfg.voiceAI && cfg.endpoint) {
    window.speechSynthesis?.cancel();
    activeSpeech = null;
    audioLevel = 0;
    scanner?.classList.add("speaking");
    startMeter();
    const spoken = await speakKitt(text, cfg.endpoint, {
      onStart: () => scanner?.classList.add("speaking"),
      onAudioLevel: level => { audioLevel = level; },
      onEnd: () => {
        audioLevel = 0;
        scanner?.classList.remove("speaking");
      },
      onError: () => {
        audioLevel = 0;
        scanner?.classList.remove("speaking");
      }
    });
    if (spoken) return;
  }

  if (!window.speechSynthesis) {
    scanner?.classList.remove("speaking");
    return;
  }
  audioLevel = 0;
  activeSpeech = null;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  activeSpeech = utterance;
  utterance.lang = "fr-FR";
  utterance.rate = 1.0;
  utterance.pitch = 1.0;
  utterance.volume = 1;

  const voice = frenchVoice();
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }

  scanner?.classList.add("speaking");
  startMeter();
  utterance.onstart = () => {
    if (activeSpeech === utterance) {
      scanner?.classList.add("speaking");
      startMeter();
    }
  };
  const finish = () => {
    if (activeSpeech !== utterance) return;
    activeSpeech = null;
    audioLevel = 0;
    scanner?.classList.remove("speaking");
  };
  utterance.onend = finish;
  utterance.onerror = finish;
  speechSynthesis.speak(utterance);
}
startMeter();

function reply(text) {
  $("greeting").textContent = "MESSAGE REÇU.";
  $("subline").textContent = text;
  add("KITT", text);
  speak(text);
  $("systemState").textContent = "SYSTÈMES OPÉRATIONNELS";
}

$("systemCheck").addEventListener("click", () => {
  const voiceAvailable = Boolean(window.speechSynthesis);
  const micAvailable = Boolean(Speech());
  reply("Vérification terminée. Interface opérationnelle. Synthèse vocale " +
    (voiceAvailable ? "disponible" : "indisponible") +
    ". Reconnaissance vocale " + (micAvailable ? "détectée" : "non détectée") +
    ". Aucun diagnostic mécanique du véhicule n'est connecté.");
});

async function askAI(text) {
  if (!cfg.endpoint) return null;
  try {
    const response = await fetch(cfg.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: "Tu es KITT, assistant automobile francophone, précis et légèrement sarcastique. Réponds en français. Appelle toujours ton interlocuteur Samir, jamais Michael." },
          { role: "user", content: text }
        ]
      })
    });
    if (!response.ok) throw Error(response.status);
    const data = await response.json();
    return data.reply || data.choices?.[0]?.message?.content || "Réponse IA vide.";
  } catch {
    return "La liaison IA est indisponible. Mode local maintenu.";
  }
}

async function command(text) {
  if (!text.trim()) return;
  add("VOUS", text);
  $("commandInput").value = "";
  const local = localCommand(text, { sarcasm: cfg.sarcasm });

  if (local?.type === "navigate") {
    const destination = local.destination || "";
    reply(destination
      ? "Calcul de l'itinéraire vers " + destination + ". Je transmets la destination à Waze."
      : "J'ouvre Waze. Vous pourrez choisir votre destination. Gardez les yeux sur la route.");
    window.location.assign(wazeUrl(destination));
    return;
  }

  if (local?.type === "reply") {
    reply(local.text);
    return;
  }

  const answer = await askAI(text);
  reply(answer || "Commande inconnue en mode local. Dites « Aide » ou configurez un service IA.");
}

$("commandForm").addEventListener("submit", event => {
  event.preventDefault();
  command($("commandInput").value);
});
document.querySelectorAll("[data-command]").forEach(button => {
  button.addEventListener("click", () => command(button.dataset.command));
});

const Speech = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;

function beginRecognition(Recognition) {
  const instance = new Recognition();
  recognition = instance;
  let transcript = "";
  let errorCode = "";
  instance.lang = "fr-FR";
  instance.continuous = false;
  instance.interimResults = false;
  instance.maxAlternatives = 3;

  instance.onstart = () => {
    $("talkButton").classList.add("listening");
    $("voiceStatus").textContent = "ÉCOUTE EN COURS";
  };

  instance.onresult = event => {
    transcript = event.results?.[0]?.[0]?.transcript?.trim() || "";
    if (transcript) $("voiceStatus").textContent = "COMMANDE REÇUE";
  };

  instance.onerror = event => {
    errorCode = event.error || "inconnu";
  };

  instance.onend = () => {
    if (recognition !== instance) return;
    recognition = null;
    $("talkButton").classList.remove("listening");
    $("voiceStatus").textContent = "MICRO INACTIF";

    if (transcript) {
      command(transcript);
    } else if (errorCode === "no-speech") {
      add("KITT", "Je n'ai rien entendu. Appuyez sur le micro et parlez après mon signal.");
    } else if (errorCode === "aborted") {
      add("KITT", "Safari a interrompu l'écoute. Cela peut être un défaut de reconnaissance vocale d'iOS. Réessayez après quelques secondes.");
      $("voiceStatus").textContent = "ÉCOUTE INTERROMPUE";
    } else if (errorCode) {
      add("KITT", "Erreur micro : " + errorCode);
    } else if (!transcript) {
      add("KITT", "Je n'ai reçu aucune commande vocale.");
    }
  };

  try {
    instance.start();
  } catch {
    recognition = null;
    $("talkButton").classList.remove("listening");
    $("voiceStatus").textContent = "MICRO INACTIF";
    add("KITT", "Impossible de démarrer le micro. Fermez les autres applications utilisant le microphone puis réessayez.");
  }
}

function startMic(Recognition) {
  if (cfg.voice && window.speechSynthesis && typeof SpeechSynthesisUtterance !== "undefined") {
    speechSynthesis.cancel();
    const cue = new SpeechSynthesisUtterance("Je vous écoute.");
    cue.lang = "fr-FR";
    const voice = frenchVoice();
    if (voice) {
      cue.voice = voice;
      cue.lang = voice.lang;
    }
    cue.rate = 0.94;
    cue.pitch = 0.78;
    cue.onend = () => {
      if (!recognition) beginRecognition(Recognition);
    };
    cue.onerror = () => {
      if (!recognition) beginRecognition(Recognition);
    };
    speechSynthesis.speak(cue);
    $("voiceStatus").textContent = "PRÉPARATION DU MICRO";
  } else {
    beginRecognition(Recognition);
  }
}

$("talkButton").onclick = () => {
  const Recognition = Speech();
  if (!Recognition) {
    reply("Reconnaissance vocale non disponible dans ce navigateur. Utilisez le champ texte ou la dictée iOS.");
    return;
  }
  if (recognition) {
    $("voiceStatus").textContent = "LAISSEZ KITT TERMINER L'ÉCOUTE";
    return;
  }
  startMic(Recognition);
};

$("wakeButton").onclick = () => {
  const Recognition = Speech();
  if (!Recognition) {
    reply("Cette version de votre navigateur ne prend pas en charge l'API nécessaire au mot-clé Bonjour KITT.");
    return;
  }
  if (wakeActive) {
    wakeActive = false;
    wakeRecognition?.stop();
    wakeRecognition = null;
    $("wakeButton").textContent = "ACTIVER « BONJOUR KITT »";
    $("voiceStatus").textContent = "MICRO INACTIF";
    return;
  }

  wakeActive = true;
  $("wakeButton").textContent = "DÉSACTIVER LE MOT-CLÉ";
  $("voiceStatus").textContent = "ÉCOUTE AU PREMIER PLAN";

  const listen = () => {
    if (!wakeActive) return;
    wakeRecognition = new Recognition();
    wakeRecognition.lang = "fr-FR";
    wakeRecognition.continuous = true;
    wakeRecognition.onresult = event => {
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const heard = event.results[index][0].transcript;
        if (/bonjour\s+(?:kitt|kit|quitte)/i.test(heard)) {
          reply("Oui, Samir, je vous écoute. J'espère que c'est important.");
          const follow = heard.replace(/bonjour\s+(?:kitt|kit|quitte)/i, "").trim();
          if (follow) command(follow);
        }
      }
    };
    wakeRecognition.onend = () => {
      wakeRecognition = null;
      if (wakeActive) setTimeout(listen, 500);
    };
    wakeRecognition.onerror = () => {
      $("voiceStatus").textContent = "MOT-CLÉ INTERROMPU PAR SAFARI";
    };
    try {
      wakeRecognition.start();
    } catch {
      wakeActive = false;
      $("voiceStatus").textContent = "MICRO INACTIF";
    }
  };
  listen();
};

$("settingsButton").onclick = () => $("settingsDialog").showModal();
$("voiceSettingsButton").onclick = () => $("settingsDialog").showModal();
$("saveSettings").onclick = () => {
  cfg = {
    endpoint: $("aiEndpoint").value.trim(),
    voice: $("voiceEnabled").checked,
    voiceName: $("voiceChoice")?.value || "",
    voiceAI: $("voiceAIEnabled").checked,
    sarcasm: $("sarcasmEnabled").checked
  };
  localStorage.setItem("kitt-endpoint", cfg.endpoint);
  localStorage.setItem("kitt-voice", cfg.voice);
  localStorage.setItem("kitt-voice-name", cfg.voiceName);
  localStorage.setItem("kitt-sarcasm", cfg.sarcasm);
  $("connectionLabel").textContent = cfg.endpoint ? "IA CONFIGURÉE" : "MODE LOCAL";
};

function tick() {
  $("clock").textContent = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit", minute: "2-digit", second: "2-digit"
  }).format(new Date());
}
tick();
setInterval(tick, 1000);
$("connectionLabel").textContent = cfg.endpoint ? "IA CONFIGURÉE" : "MODE LOCAL";
if (!Speech()) $("voiceStatus").textContent = "DICTÉE NON PRISE EN CHARGE";
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(console.warn);
