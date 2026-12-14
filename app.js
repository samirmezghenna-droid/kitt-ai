import { localCommand, wazeUrl } from "./core.js";
import { speakKitt } from "./voice.js";

const $ = id => document.getElementById(id);
let recognition = null;
let wakeRecognition = null;
let wakeActive = false;
let restartWakeListening = null;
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

// Daniel peut être exposé par iOS avec une langue différente de fr-FR.
// On le conserve explicitement dans le menu, sans afficher toutes les voix étrangères.
function selectableKittVoices() {
  // KITT ne propose que des voix françaises : une voix anglaise ne doit
  // jamais être sélectionnée pour lire les réponses en français.
  return (speechSynthesis?.getVoices() || [])
    .filter(item => item.lang?.toLowerCase().startsWith("fr"))
    .sort((a, b) => a.name.localeCompare(b.name, "fr") || a.lang.localeCompare(b.lang));
}

function populateVoiceChoices() {
  const picker = $("voiceChoice");
  if (!picker || !window.speechSynthesis) return;
  const voices = selectableKittVoices();
  const previous = cfg.voiceName;
  picker.replaceChildren(new Option("Voix française automatique", ""));
  voices.forEach(item => picker.add(new Option(item.name + " — " + item.lang, item.name)));
  if (voices.some(item => item.name === previous)) picker.value = previous;
  else picker.value = "";
}

// Réglages communs à l'essai et à toutes les réponses vocales locales.
const KITT_VOICE_RATE = 0.94;
const KITT_VOICE_PITCH = 0.88;

function frenchVoice() {
  const voices = selectableKittVoices();
  if (cfg.voiceName) {
    const chosen = voices.find(item => item.name === cfg.voiceName);
    if (chosen) return chosen;
  }
  // Thomas est la voix masculine française déjà disponible sur l'iPhone.
  // On la privilégie, puis on retombe sur une autre voix fr-FR si elle manque.
  return voices.find(item => /\bthomas\b/i.test(item.name) && /fr[-_]fr/i.test(item.lang))
    || voices.find(item => /fr[-_]fr/i.test(item.lang))
    || voices[0]
    || null;
}

function configureLocalKittVoice(utterance, voice = frenchVoice()) {
  utterance.lang = voice?.lang || "fr-FR";
  if (voice) utterance.voice = voice;
  utterance.rate = KITT_VOICE_RATE;
  utterance.pitch = KITT_VOICE_PITCH;
  utterance.volume = 1;
  return voice;
}

let activeSpeech = null;
let meterTimer = null;
let audioLevel = 0;
let lastSpeechBoundaryAt = 0;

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
    // Même balayage symétrique depuis le milieu pour les trois colonnes.
    // Les colonnes latérales s'arrêtent avant les deux LED d'extrémité ;
    // la colonne centrale parcourt toute la hauteur jusqu'aux extrémités.
    const now = performance.now();
    const boundaryAge = lastSpeechBoundaryAt ? Math.max(0, now - lastSpeechBoundaryAt) : Infinity;
    // En voix locale, une vague progressive part du centre et atteint
    // les extrémités en environ 225 ms. Elle s'atténue ensuite avant le mot suivant.
    const localRadius = Math.min(3, boundaryAge / 75);
    const localEnvelope = Math.max(0, 1 - Math.max(0, boundaryAge - 270) / 250);
    const cloudDrive = Math.max(0, Math.min(1, audioLevel * 5));

    columns.forEach((column, columnIndex) => {
      const leds = [...column.querySelectorAll("i")];
      const isCenter = column.classList.contains("scanner-center-column") || columnIndex === 1;
      const middle = (leds.length - 1) / 2;

      leds.forEach((led, index) => {
        if (!speaking) {
          led.classList.remove("meter-on");
          // Veille discrète : les LED restent perceptibles sans éclairer
          // fortement le modulateur lorsque KITT ne parle pas.
          led.style.setProperty("opacity", "0.22", "important");
          led.style.setProperty("filter", "brightness(0.82)", "important");
          led.style.setProperty("box-shadow", "none", "important");
          return;
        }

        // Même vague qui s'élargit depuis le centre vers le haut et le bas.
        // Les côtés gardent les LED d'extrémité éteintes ; la centrale les atteint.
        // En voix locale, chaque frontière de mot relance une vague depuis le centre.
        // En voix IA, le niveau audio réel pilote l'extension et l'intensité de la vague.
        const usingAudioMeter = audioLevel > 0.008;
        const envelope = usingAudioMeter ? Math.min(1, cloudDrive * 1.8) : localEnvelope;
        // Même vague sur les trois colonnes : chaque LED s'allume à son tour
        // quand le front part du milieu. La colonne centrale atteint les bords ;
        // les deux LED terminales des colonnes latérales restent éteintes.
        const distance = Math.abs(index - middle);
        const isSideEndpoint = !isCenter && (index === 0 || index === leds.length - 1);
        const localIntensity = Math.max(0, Math.min(1, (localRadius + 0.65 - distance) / 0.65));
        const cloudIntensity = Math.max(0, Math.min(1, 1 + cloudDrive * 3 - distance));
        const motionIntensity = isSideEndpoint ? 0 : (usingAudioMeter ? cloudIntensity : localIntensity);
        const intensity = Math.min(1, motionIntensity * envelope);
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
  const voice = configureLocalKittVoice(utterance);
  const voiceStatus = $("voiceStatus");
  if (voiceStatus) voiceStatus.textContent = voice
    ? "VOIX KITT : " + voice.name + " (" + voice.lang + ")"
    : "VOIX KITT : française par défaut d’iOS";

  scanner?.classList.add("speaking");
  startMeter();
  utterance.onstart = () => {
    if (activeSpeech === utterance) {
      lastSpeechBoundaryAt = performance.now();
      scanner?.classList.add("speaking");
      startMeter();
    }
  };
  // iOS expose les frontières de mots de la synthèse vocale, pas son flux audio brut.
  // On s'en sert pour relancer le balayage au rythme des mots réellement prononcés.
  utterance.onboundary = event => {
    if (activeSpeech === utterance && (event.name === "word" || event.charIndex >= 0)) {
      lastSpeechBoundaryAt = performance.now();
    }
  };
  const finish = () => {
    if (activeSpeech !== utterance) return;
    activeSpeech = null;
    audioLevel = 0;
    lastSpeechBoundaryAt = 0;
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
    const voice = configureLocalKittVoice(cue);
    const voiceStatus = $("voiceStatus");
    if (voiceStatus) voiceStatus.textContent = voice
      ? "VOIX KITT : " + voice.name + " (" + voice.lang + ")"
      : "VOIX KITT : française par défaut d’iOS";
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
    restartWakeListening = null;
    $("wakeButton").textContent = "ACTIVER « BONJOUR KITT »";
    $("voiceStatus").textContent = "MICRO INACTIF";
    return;
  }

  wakeActive = true;
  $("wakeButton").textContent = "DÉSACTIVER LE MOT-CLÉ";
  $("voiceStatus").textContent = "ÉCOUTE AU PREMIER PLAN";

  const listen = () => {
    if (!wakeActive || document.visibilityState !== "visible" || wakeRecognition) return;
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
      if (wakeActive && document.visibilityState === "visible") {
        setTimeout(() => {
          if (wakeActive && !wakeRecognition && document.visibilityState === "visible") listen();
        }, 500);
      }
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
  restartWakeListening = listen;
  listen();
};

// Safari peut suspendre la reconnaissance vocale quand l'onglet passe en arrière-plan.
// À son retour, on relance une seule instance si l'utilisateur avait activé le mot-clé.
const resumeWakeListening = () => {
  if (wakeActive && document.visibilityState === "visible" && !wakeRecognition) {
    restartWakeListening?.();
  }
};
document.addEventListener("visibilitychange", resumeWakeListening);
window.addEventListener("pageshow", resumeWakeListening);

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
  localStorage.setItem("kitt-voice-ai", String(cfg.voiceAI));
  localStorage.setItem("kitt-sarcasm", cfg.sarcasm);
  $("connectionLabel").textContent = cfg.endpoint ? "IA CONFIGURÉE" : "MODE LOCAL";
  if (cfg.voiceAI && !cfg.endpoint) {
    $("voiceStatus").textContent = "VOIX IA : URL DU SERVICE MANQUANTE";
  }
};

$("previewVoiceButton").onclick = () => {
  if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
    $("voicePreviewStatus").textContent = "Synthèse vocale indisponible sur ce navigateur.";
    return;
  }
  speechSynthesis.cancel();
  const preview = new SpeechSynthesisUtterance(
    "Bonjour Samir. Systèmes opérationnels. Je suis prêt à vous assister."
  );
  const selectedName = $("voiceChoice")?.value || cfg.voiceName;
  const available = selectableKittVoices();
  const selected = available.find(item => item.name === selectedName) || frenchVoice();
  configureLocalKittVoice(preview, selected);
  $("voicePreviewStatus").textContent = selected
    ? "Essai : " + selected.name + " (" + selected.lang + ")"
    : "Voix française par défaut de l’iPhone.";
  preview.onerror = () => {
    $("voicePreviewStatus").textContent = "La voix sélectionnée n’a pas pu être lue.";
  };
  speechSynthesis.speak(preview);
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
