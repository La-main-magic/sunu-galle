const $ = id => document.getElementById(id);
const socket = io();
let currentRoom = null;
let username = "";
let isHost = false;
let pendingRoom = null;
let jitsiApi = null;
let jitsiRoomName = null;

const homeView = $("homeView");
const roomView = $("roomView");
const nameModal = $("nameModal");

function showNotice(message) {
  const el = $("notice");
  el.textContent = message;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 4200);
}

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 2800);
}

function showRoom() {
  homeView.classList.add("hidden");
  document.querySelector(".topbar").classList.add("hidden");
  document.querySelector("main").classList.add("hidden");
  roomView.classList.remove("hidden");
}

function renderParticipants(list) {
  $("participantCount").textContent = list.length;
  $("participants").innerHTML = "";
  list.forEach(person => {
    const el = document.createElement("div");
    el.className = "participant";
    const avatar = document.createElement("i");
    avatar.textContent = (person.name || "?")[0].toUpperCase();
    const label = document.createElement("span");
    label.textContent = person.name;
    el.append(avatar, label);
    if (person.isHost) {
      const tag = document.createElement("small");
      tag.className = "host-tag";
      tag.textContent = "HÔTE";
      el.append(tag);
    }
    $("participants").append(el);
  });
}

function addMessage(msg) {
  const list = $("chatMessages");
  const empty = list.querySelector(".chat-empty");
  if (empty) empty.remove();
  const item = document.createElement("div");
  item.className = "message";
  const head = document.createElement("div");
  head.className = "message-head";
  const who = document.createElement("b");
  who.textContent = msg.name;
  const time = document.createElement("time");
  time.textContent = new Date(msg.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const body = document.createElement("p");
  body.textContent = msg.text;
  head.append(who, time);
  item.append(head, body);
  list.append(item);
  list.scrollTop = list.scrollHeight;
}

function setHostUI() {
  const shareButton = $("shareScreenBtn");
  const note = $("sharePermissionNote");
  shareButton.classList.toggle("hidden", !isHost);
  note.textContent = isHost
    ? "Tu es l’hôte : tu peux partager l’onglet du film."
    : "Seul l’hôte peut démarrer le partage de l’écran.";
  $("videoSyncStatus").textContent = isHost ? "Tu es l’hôte" : "En attente du partage de l’hôte";
}

function loadJitsiScript() {
  if (window.JitsiMeetExternalAPI) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-jitsi-api="true"]');
    if (existing) {
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", reject, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://meet.jit.si/external_api.js";
    script.dataset.jitsiApi = "true";
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function startJitsi(roomName) {
  if (jitsiApi) {
    jitsiApi.dispose();
    jitsiApi = null;
  }
  $("jitsiPlaceholder").classList.remove("hidden");
  $("browserStatus").textContent = "Connexion à la salle vidéo…";
  $("videoSyncStatus").textContent = "Connexion…";
  $("jitsiMeet").innerHTML = "";

  try {
    await loadJitsiScript();
    if (!window.JitsiMeetExternalAPI) throw new Error("API Jitsi indisponible");

    const toolbarButtons = ["microphone", "camera", ...(isHost ? ["desktop"] : []), "hangup", "tileview", "fullscreen"];
    jitsiApi = new window.JitsiMeetExternalAPI("meet.jit.si", {
      roomName,
      parentNode: $("jitsiMeet"),
      width: "100%",
      height: "100%",
      lang: "fr",
      userInfo: { displayName: username },
      configOverwrite: {
        prejoinConfig: { enabled: false },
        startWithAudioMuted: true,
        startWithVideoMuted: true,
        enableWelcomePage: false,
        disableDeepLinking: true,
        toolbarButtons,
        notifications: [],
        desktopSharingFrameRate: { min: 5, max: 15 }
      },
      interfaceConfigOverwrite: {
        TILE_VIEW_MAX_COLUMNS: 4,
        DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
        SHOW_JITSI_WATERMARK: false,
        SHOW_WATERMARK_FOR_GUESTS: false,
        MOBILE_APP_PROMO: false
      }
    });

    const iframe = $("jitsiMeet").querySelector("iframe");
    if (iframe) {
      iframe.setAttribute("allow", "camera; microphone; display-capture; fullscreen; autoplay");
      iframe.setAttribute("title", "Salle de partage d’écran Ciné-Salon");
    }

    jitsiApi.addListener("videoConferenceJoined", () => {
      $("jitsiPlaceholder").classList.add("hidden");
      $("browserStatus").textContent = "Salle vidéo connectée";
      $("videoSyncStatus").textContent = isHost ? "Prêt à partager" : "En attente du partage de l’hôte";
    });

    jitsiApi.addListener("contentSharingParticipantsChanged", event => {
      const someoneSharing = Array.isArray(event.data) && event.data.length > 0;
      $("browserStatus").textContent = someoneSharing ? "Écran partagé en direct" : "Aucun écran partagé";
      if (someoneSharing) $("videoSyncStatus").textContent = "Diffusion en direct";
      else $("videoSyncStatus").textContent = isHost ? "Prêt à partager" : "En attente du partage de l’hôte";
    });

    jitsiApi.addListener("screenSharingStatusChanged", event => {
      $("shareScreenBtn").textContent = event.on ? "■ Arrêter le partage" : "▣ Partager mon onglet";
      $("videoSyncStatus").textContent = event.on ? "Tu diffuses ton écran" : "Partage arrêté";
    });

    jitsiApi.addListener("browserSupport", event => {
      if (!event.supported) showNotice("Ce navigateur ne prend pas en charge le partage d’écran. Essaie Chrome ou Edge sur ordinateur.");
    });

    jitsiApi.addListener("errorOccurred", event => {
      console.error("Erreur Jitsi:", event);
      if (event.isFatal) showNotice("La connexion vidéo a rencontré une erreur. Recharge le salon.");
    });

    jitsiApi.addListener("readyToClose", () => {
      $("browserStatus").textContent = "Salle vidéo fermée";
    });
  } catch (error) {
    console.error(error);
    $("browserStatus").textContent = "Connexion impossible";
    $("jitsiPlaceholder").classList.remove("hidden");
    $("jitsiPlaceholder").querySelector("h3").textContent = "Impossible de lancer la salle vidéo";
    $("jitsiPlaceholder").querySelector("p").textContent = "Vérifie ta connexion Internet, puis recharge le salon.";
    showNotice("Impossible de charger Jitsi Meet. Vérifie ta connexion et réessaie.");
  }
}

function joinRoom(roomId) {
  pendingRoom = roomId.toUpperCase().trim();
  if (!/^[A-Z0-9]{6}$/.test(pendingRoom)) return showNotice("Entre un code de salon valide de 6 caractères.");
  nameModal.classList.remove("hidden");
  $("nameInput").focus();
}

$("nameContinue").addEventListener("click", () => {
  username = $("nameInput").value.trim() || "Invité";
  socket.emit("room:join", { roomId: pendingRoom, name: username }, result => {
    if (!result || !result.ok) {
      nameModal.classList.add("hidden");
      return showNotice(result?.error || "Impossible de rejoindre ce salon.");
    }
    currentRoom = pendingRoom;
    isHost = result.isHost;
    jitsiRoomName = result.jitsiRoom;
    $("roomCodeLabel").textContent = currentRoom;
    $("chatMessages").innerHTML = "";
    (result.messages || []).forEach(addMessage);
    setHostUI();
    nameModal.classList.add("hidden");
    showRoom();
    startJitsi(jitsiRoomName);
  });
});

$("nameInput").addEventListener("keydown", event => {
  if (event.key === "Enter") $("nameContinue").click();
});

$("createBtn").addEventListener("click", async () => {
  const button = $("createBtn");
  button.disabled = true;
  button.textContent = "Création…";
  try {
    const response = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Création impossible.");
    $("roomCode").value = data.room.id;
    joinRoom(data.room.id);
  } catch (error) {
    showNotice(error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = "<span>＋</span> Créer un salon";
  }
});

$("joinToggle").addEventListener("click", () => $("joinPanel").classList.toggle("hidden"));
$("joinBtn").addEventListener("click", () => joinRoom($("roomCode").value));
$("roomCode").addEventListener("keydown", event => {
  if (event.key === "Enter") $("joinBtn").click();
});

$("shareScreenBtn").addEventListener("click", () => {
  if (!isHost) return showNotice("Seul l’hôte peut partager son écran.");
  if (!jitsiRoomName) return showNotice("La salle vidéo n’est pas encore prête.");

  // Les navigateurs peuvent bloquer getDisplayMedia lorsqu'il est déclenché
  // par une commande envoyée à un iframe cross-origin. On ouvre donc la même
  // salle dans un onglet Jitsi normal : le clic sur son bouton natif de partage
  // constitue alors directement le geste utilisateur attendu par le navigateur.
  const shareUrl = `https://meet.jit.si/${encodeURIComponent(jitsiRoomName)}`;
  const shareWindow = window.open(shareUrl, "_blank");
  if (!shareWindow) {
    showNotice("Le nouvel onglet a été bloqué. Autorise les fenêtres pop-up pour ce site, puis réessaie.");
    return;
  }
  showNotice("La salle Jitsi est ouverte dans un nouvel onglet. Dans cet onglet, clique sur l’icône de partage d’écran, puis choisis l’onglet de ton film.");
});

$("chatForm").addEventListener("submit", event => {
  event.preventDefault();
  const message = $("chatInput").value.trim();
  if (!message) return;
  socket.emit("chat:send", { text: message });
  $("chatInput").value = "";
});

$("copyInvite").addEventListener("click", async () => {
  const inviteUrl = `${location.origin}/?room=${currentRoom}`;
  try {
    await navigator.clipboard.writeText(inviteUrl);
    toast("Lien d’invitation copié !");
  } catch {
    showNotice(inviteUrl);
  }
});

function leaveRoom() {
  if (jitsiApi) {
    try { jitsiApi.dispose(); } catch (error) { console.warn(error); }
    jitsiApi = null;
  }
  socket.disconnect();
  location.href = "/";
}

$("leaveBtn").addEventListener("click", leaveRoom);
$("backBtn").addEventListener("click", leaveRoom);

socket.on("chat:message", addMessage);
socket.on("room:participants", renderParticipants);
socket.on("room:notice", showNotice);
socket.on("room:host-changed", ({ isHost: newHost }) => {
  isHost = !!newHost;
  setHostUI();
  if (isHost && jitsiRoomName) startJitsi(jitsiRoomName);
  showNotice(isHost ? "Tu es maintenant l’hôte du salon." : "Le rôle d’hôte a changé.");
});
socket.on("connect_error", () => showNotice("Connexion au serveur interrompue."));

const initialRoom = new URLSearchParams(location.search).get("room");
if (initialRoom) joinRoom(initialRoom);
