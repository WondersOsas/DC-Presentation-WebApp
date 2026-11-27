"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const defaultServices = [
  { title: "Opening prayer", time: "10:00 AM", note: "Opening slide · 5 minutes", icon: "✧", type: "prayer", duration: "5 min" },
  { title: "Worship", time: "10:05 AM", note: "3 songs · lyrics & backgrounds", icon: "♫", type: "worship", duration: "18 min" },
  { title: "Welcome & announcements", time: "10:23 AM", note: "Community updates · 4 minutes", icon: "◷", type: "announcement", duration: "4 min" },
  { title: "Testimony", time: "10:27 AM", note: "Maria Thompson · lower third", icon: "♡", type: "testimony", duration: "8 min" },
  { title: "Choir ministration", time: "10:35 AM", note: "Choir · lyrics to be confirmed", icon: "♫", type: "choir", duration: "12 min" },
  { title: "Sermon", time: "10:47 AM", note: "Pastor James · Bible passages ready", icon: "▤", type: "sermon", duration: "35 min" }
];

const slides = [
  { reference: "PSALM 46:10", title: "Be still, and<br>know that I am God.", label: "PSALM 46:10" },
  { reference: "PSALM 46:1", title: "God is our refuge<br>and strength.", label: "PSALM 46:1" },
  { reference: "JOHN 14:27", title: "Peace I leave<br>with you.", label: "JOHN 14:27" },
  { reference: "CLOSING THOUGHT", title: "Go in peace.<br>Walk in grace.", label: "CLOSING THOUGHT" }
];

const libraryItems = [
  { title: "Build My Life", subtitle: "Worship · 4 slides", category: "song", tag: "SONG", glyph: "♫", art: "song-art" },
  { title: "Psalm 46 · Be still", subtitle: "Bible · 4 slides", category: "bible", tag: "BIBLE", glyph: "✝", art: "bible-art" },
  { title: "Sunday at the shore", subtitle: "Background · Image", category: "visual", tag: "IMAGE", glyph: "〰", art: "visual-art" },
  { title: "Goodness of God", subtitle: "Worship · 6 slides", category: "song", tag: "SONG", glyph: "♫", art: "song-art" },
  { title: "Peace in the storm", subtitle: "Background · Video", category: "visual", tag: "VIDEO", glyph: "▷", art: "video-art" },
  { title: "John 14 · Peace", subtitle: "Bible · 3 slides", category: "bible", tag: "BIBLE", glyph: "✝", art: "bible-art" },
  { title: "Morning light", subtitle: "Background · Image", category: "visual", tag: "IMAGE", glyph: "☼", art: "visual-art" },
  { title: "Way Maker", subtitle: "Worship · preview only", category: "song", tag: "SONG", glyph: "♫", art: "song-art" }
];

const passages = [
  { reference: "Psalm 46:10", text: "Be still, and know that I am God; I will be exalted among the nations, I will be exalted in the earth.", tags: ["peace", "still", "fear", "refuge"] },
  { reference: "1 Samuel 17:49", text: "Reaching into his bag and taking out a stone, he slung it and struck the Philistine on the forehead.", tags: ["david", "goliath", "stone", "giant", "sling"] },
  { reference: "John 14:27", text: "Peace I leave with you; my peace I give you. I do not give to you as the world gives.", tags: ["peace", "comfort", "storm", "afraid"] },
  { reference: "Isaiah 41:10", text: "So do not fear, for I am with you; do not be dismayed, for I am your God.", tags: ["fear", "strength", "comfort", "help"] },
  { reference: "Matthew 14:29–31", text: "Then Peter got down out of the boat, walked on the water and came toward Jesus.", tags: ["storm", "water", "peter", "faith"] },
  { reference: "Romans 8:28", text: "And we know that in all things God works for the good of those who love him.", tags: ["hope", "good", "purpose", "love"] }
];

const state = {
  authMode: "signin",
  demo: false,
  user: null,
  currentPage: "home",
  services: loadServices(),
  slideIndex: 0,
  countdownTimer: null,
  countdownRemaining: 300,
  contentType: "bible",
  libraryFilter: "all",
  uploadedItems: loadUploads(),
  toastTimer: null
};

function loadServices() {
  try {
    const saved = JSON.parse(localStorage.getItem("aletheia.services") || "null");
    return Array.isArray(saved) && saved.length ? saved : structuredClone(defaultServices);
  } catch {
    return structuredClone(defaultServices);
  }
}

function loadUploads() {
  try {
    const saved = JSON.parse(localStorage.getItem("aletheia.uploads") || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveServices() {
  localStorage.setItem("aletheia.services", JSON.stringify(state.services));
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("visible");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove("visible"), 3000);
}

function showAuthMessage(message) {
  const element = $("#form-message");
  element.textContent = message;
  element.classList.toggle("visible", Boolean(message));
}

function updateAuthMode(mode) {
  state.authMode = mode;
  const signingUp = mode === "signup";
  $("#auth-eyebrow").textContent = signingUp ? "A SPACE FOR YOUR TEAM" : "WELCOME BACK";
  $("#auth-title").textContent = signingUp ? "Let’s get your team ready." : "Good to have you here.";
  $("#auth-intro").textContent = signingUp ? "Create your account and bring your Sunday into focus." : "Sign in to pick up where your team left off.";
  $("#name-field").hidden = !signingUp;
  $("#full-name").required = signingUp;
  $("#password").autocomplete = signingUp ? "new-password" : "current-password";
  $("#auth-submit").innerHTML = signingUp ? "Create account <span>→</span>" : "Sign in <span>→</span>";
  $("#switch-copy").textContent = signingUp ? "Already have an account?" : "New to Aletheia?";
  $("#auth-switch").textContent = signingUp ? "Sign in" : "Create an account";
  $("#forgot-link").hidden = signingUp;
  showAuthMessage("");
}

async function submitAuth(event) {
  event.preventDefault();
  const email = $("#email").value.trim().toLowerCase();
  const password = $("#password").value;
  if (!/^[^\s@]+@gmail\.com$/i.test(email)) {
    showAuthMessage("Please use a valid Gmail address to continue.");
    return;
  }
  if (state.authMode === "signup" && password.length < 8) {
    showAuthMessage("Choose a password with at least 8 characters.");
    return;
  }
  const button = $("#auth-submit");
  button.disabled = true;
  button.textContent = state.authMode === "signup" ? "Creating your account…" : "Signing you in…";
  showAuthMessage("");
  try {
    const endpoint = state.authMode === "signup" ? "/api/auth/signup" : "/api/auth/signin";
    const payload = { email, password };
    if (state.authMode === "signup") payload.name = $("#full-name").value.trim();
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "We couldn’t complete that request.");
    state.demo = false;
    state.user = result.user;
    enterApp();
  } catch (error) {
    showAuthMessage(error instanceof TypeError
      ? "The Java account service isn’t running. Start the app with run.bat, or explore the demo below."
      : error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = state.authMode === "signup" ? "Create account <span>→</span>" : "Sign in <span>→</span>";
  }
}

function demoUser() {
  const stored = localStorage.getItem("aletheia.demo-user");
  if (stored) {
    try { return JSON.parse(stored); } catch { /* use the sample identity below */ }
  }
  return { name: "Jordan Smith", email: "jordan@gmail.com" };
}

function enterApp() {
  $("#auth-view").hidden = true;
  $("#app-view").hidden = false;
  const name = state.user?.name || "Jordan Smith";
  const firstName = name.trim().split(/\s+/)[0] || "friend";
  $("#welcome-name").textContent = firstName;
  $("#profile-name").textContent = name;
  $("#profile-email").textContent = state.user?.email || "";
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "A";
  $(".profile-avatar").textContent = initials;
  $(".top-avatar").textContent = initials;
  $("#demo-label").hidden = !state.demo;
  renderService();
  renderHomeTimeline();
  renderQueue();
  renderLibrary();
  updateSlide();
  const now = new Date();
  $("#today-label").textContent = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(now);
  showPage(state.currentPage);
}

async function restoreSession() {
  try {
    const response = await fetch("/api/session", { credentials: "same-origin" });
    if (!response.ok) return;
    const result = await response.json();
    if (result.authenticated) {
      state.user = result.user;
      state.demo = false;
      enterApp();
    }
  } catch {
    // The local demo remains available when the Java account service is offline.
  }
}

function showPage(name) {
  if (!$("#page-" + name)) return;
  state.currentPage = name;
  $$(".page-section").forEach(section => section.classList.toggle("active", section.id === "page-" + name));
  $$(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.page === name));
  const names = { home: "Overview", service: "Service plan", present: "Presentation", library: "Media library", assistant: "AI assistant" };
  $("#breadcrumb-current").textContent = names[name] || "Overview";
  $("#sidebar").classList.remove("open");
  $(".mobile-overlay")?.remove();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderHomeTimeline() {
  $("#home-timeline").innerHTML = state.services.slice(0, 4).map(item => `
    <div class="mini-event"><span class="event-mark">${escapeHTML(item.icon)}</span>
      <span><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.time)}</small></span>
    </div>`).join("");
}

function renderService() {
  $("#service-list").innerHTML = state.services.length
    ? state.services.map((item, index) => `
      <article class="service-item" draggable="true" data-index="${index}">
        <span class="drag-handle" aria-label="Drag to reorder">⠿</span>
        <span class="item-icon ${escapeHTML(item.type)}">${escapeHTML(item.icon)}</span>
        <span class="item-info"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.note)}</small></span>
        <span class="item-duration">${escapeHTML(item.duration || "5 min")}<button type="button" class="remove-item" data-index="${index}" aria-label="Remove ${escapeHTML(item.title)}">×</button></span>
      </article>`).join("")
    : '<div class="empty-library">Your plan is clear. Add a part whenever you’re ready.</div>';
  renderHomeTimeline();
}

function renderQueue() {
  $("#queue-list").innerHTML = slides.map((slide, index) => `
    <button class="queue-item ${index === state.slideIndex ? "current" : ""}" data-slide="${index}">
      <span class="queue-thumb">${index === 0 ? "✝" : index === 1 ? "◌" : index === 2 ? "◇" : "✦"}</span>
      <span><strong>${escapeHTML(slide.reference)}</strong><small>Slide ${index + 1}</small></span>
    </button>`).join("");
  $(".queue-count").textContent = String(slides.length);
}

function updateSlide() {
  const slide = slides[state.slideIndex];
  const countdown = state.countdownTimer ? `<span class="countdown-display" aria-live="polite">${formatCountdown(state.countdownRemaining)}</span>` : "";
  $("#slide-stage").innerHTML = `${countdown}<div class="stage-glow"></div><div class="stage-cross">✝</div><span class="stage-reference">${escapeHTML(slide.reference)}</span><h2>${slide.title}</h2><p>${escapeHTML(slide.label)}</p>`;
  $("#slide-counter").textContent = `${state.slideIndex + 1} / ${slides.length}`;
  $("#progress-fill").style.width = `${((state.slideIndex + 1) / slides.length) * 100}%`;
  updateCountdownDisplay();
  renderQueue();
}

function updateCountdownDisplay() {
  const formatted = formatCountdown(state.countdownRemaining);
  const display = $(".countdown-display");
  if (state.countdownTimer && display) display.textContent = formatted;
  $("#countdown-button").textContent = state.countdownTimer ? `◷  ${formatted} · Stop` : "◷  Start 5:00 countdown";
}

function formatCountdown(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

const contentCatalog = {
  bible: passages.map(passage => ({ title: passage.reference, text: passage.text, keywords: passage.tags.join(" "), action: "Add verse" })),
  lyrics: [
    { title: "Build My Life", text: "Worship song · Preview only. Import lyrics your church is licensed to display.", action: "Preview song" },
    { title: "Goodness of God", text: "Worship song · Saved to your sample library.", action: "Preview song" },
    { title: "Way Maker", text: "Not in your library yet. Review a properly licensed lyrics source before importing.", action: "Find song" }
  ],
  slides: slides.map((slide, index) => ({ title: slide.reference, text: slide.title.replace("<br>", " "), action: "Add slide", index })),
  media: [
    { title: "Sunday at the shore", text: "Background image · Harbor collection", action: "Add visual" },
    { title: "Peace in the storm", text: "Motion background · Video", action: "Add visual" }
  ],
  "lower-thirds": [
    { title: "Pastor James", text: "Speaker lower third · Sermon", action: "Add lower third" },
    { title: "Maria Thompson", text: "Testimony speaker · Sunday gathering", action: "Add lower third" }
  ]
};

function renderContentResults(query = "") {
  const search = query.trim().toLowerCase();
  const items = (contentCatalog[state.contentType] || []).filter(item =>
    !search || `${item.title} ${item.text} ${item.keywords || ""}`.toLowerCase().includes(search)
  );
  const container = $("#content-results");
  container.innerHTML = items.length ? items.slice(0, 5).map((item, index) => `
    <article class="search-result"><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.text)}</p>
      <button data-result-index="${index}">${escapeHTML(item.action)}</button></article>`).join("")
    : `<div class="empty-library">No ${escapeHTML(state.contentType)} found for “${escapeHTML(query)}”.</div>`;
  $$(".search-result button", container).forEach(button => button.addEventListener("click", () => {
    const item = items[Number(button.dataset.resultIndex)];
    if (!item) return;
    if (state.contentType === "lyrics") {
      toast("Preview opened. Check your church’s lyrics license before importing.");
    } else if (item.index !== undefined) {
      state.slideIndex = item.index;
      updateSlide();
      toast(`${item.title} is ready in the presentation preview.`);
    } else {
      slides.push({
        reference: state.contentType === "bible" ? item.title.toUpperCase() : state.contentType.replace("-", " ").toUpperCase(),
        title: escapeHTML(item.text),
        label: item.title.toUpperCase()
      });
      state.slideIndex = slides.length - 1;
      updateSlide();
      toast(`${item.title} was added to the presentation preview.`);
    }
  }));
}

function renderLibrary() {
  const search = $("#library-search").value.trim().toLowerCase();
  const entries = [...libraryItems, ...state.uploadedItems].filter(item =>
    (state.libraryFilter === "all" || item.category === state.libraryFilter) &&
    (!search || `${item.title} ${item.subtitle}`.toLowerCase().includes(search))
  );
  $("#library-count").textContent = String(libraryItems.length + state.uploadedItems.length);
  $("#library-grid").innerHTML = entries.length ? entries.map(item => {
    const preview = item.previewUrl
      ? `<${item.previewType === "video" ? "video controls" : "img"} class="uploaded-preview" src="${escapeHTML(item.previewUrl)}" ${item.previewType === "video" ? "" : `alt="${escapeHTML(item.title)}"`}></${item.previewType === "video" ? "video" : "img"}>`
      : "";
    return `
    <article class="library-card">
      <div class="library-art ${escapeHTML(item.art)} ${preview ? "has-preview" : ""}">${preview}<span class="art-tag">${escapeHTML(item.tag)}</span><span>${escapeHTML(item.glyph)}</span></div>
      <div class="library-info"><strong>${escapeHTML(item.title)}</strong><p>${escapeHTML(item.subtitle)}</p></div>
    </article>`;
  }).join("") : '<div class="empty-library">Nothing here yet. Try another filter or add a visual.</div>';
}

function assistantMatch(query) {
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2);
  return passages.map(passage => ({
    passage,
    score: words.reduce((score, word) => score + (passage.tags.includes(word) ? 3 : passage.reference.toLowerCase().includes(word) ? 2 : passage.text.toLowerCase().includes(word) ? 1 : 0), 0)
  })).sort((a, b) => b.score - a.score)[0]?.passage || passages[0];
}

function addChatMessage(query) {
  const messages = $("#chat-messages");
  const chips = $(".suggestion-chips", messages);
  if (chips) chips.remove();
  const userMessage = document.createElement("div");
  userMessage.className = "message user-message";
  userMessage.innerHTML = `<div class="message-body"><span class="message-author">You <small>just now</small></span><div class="message-bubble">${escapeHTML(query)}</div></div>`;
  messages.appendChild(userMessage);

  const isSong = /song|lyrics|way maker|goodness|worship/i.test(query);
  const match = assistantMatch(query);
  const reply = document.createElement("div");
  reply.className = "message assistant-message";
  reply.innerHTML = `<span class="chat-avatar">✦</span><div class="message-body"><span class="message-author">Aletheia <small>just now</small></span><div class="message-bubble">${isSong
    ? "I found a song preview in the sample library. Lyrics aren’t included here; please check an approved lyrics source and confirm your church has permission before importing."
    : `A passage that may fit is <strong>${escapeHTML(match.reference)}</strong>. Explore its wording in context and decide whether it suits your sermon.`}</div></div>`;
  messages.appendChild(reply);
  messages.scrollTop = messages.scrollHeight;
  $("#suggestion-empty").hidden = true;
  $("#suggestion-result").hidden = false;
  const result = $("#suggestion-result");
  if (isSong) {
    result.innerHTML = `<div class="passage-confidence"><strong>Song preview</strong>Build My Life · sample library</div><p class="passage-text">A preview is ready. Lyrics are intentionally not reproduced here; use a licensed source for import.</p><div class="suggestion-actions"><button data-suggestion-action="preview-song">Open preview</button><button data-suggestion-action="dismiss">Not now</button></div>`;
  } else {
    result.innerHTML = `<div class="passage-confidence"><strong>${escapeHTML(match.reference)}</strong>Suggested for review · demo match</div><p class="passage-text">“${escapeHTML(match.text)}”</p><div class="suggestion-actions"><button data-suggestion-action="show-passage">Add to presentation</button><button data-suggestion-action="dismiss">Not now</button></div>`;
  }
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function openModal({ eyebrow = "YOUR NEXT STEP", title, copy, confirm = "Sounds good", onConfirm }) {
  $("#modal-eyebrow").textContent = eyebrow;
  $("#modal-title").textContent = title;
  $("#modal-copy").textContent = copy;
  $("#modal-confirm").textContent = confirm;
  $("#modal-backdrop").hidden = false;
  $("#modal-confirm").onclick = () => {
    $("#modal-backdrop").hidden = true;
    onConfirm?.();
  };
}

function closeModal() {
  $("#modal-backdrop").hidden = true;
}

function init() {
  updateAuthMode("signin");
  $("#auth-form").addEventListener("submit", submitAuth);
  $("#auth-switch").addEventListener("click", () => updateAuthMode(state.authMode === "signin" ? "signup" : "signin"));
  $("#password-toggle").addEventListener("click", () => {
    const password = $("#password");
    password.type = password.type === "password" ? "text" : "password";
    $("#password-toggle").setAttribute("aria-label", password.type === "password" ? "Show password" : "Hide password");
  });
  $("#forgot-link").addEventListener("click", event => {
    event.preventDefault();
    showAuthMessage("Password reset isn’t configured in this local demo. Ask your Aletheia administrator to reset your account.");
  });
  $("#demo-button").addEventListener("click", () => {
    state.demo = true;
    state.user = demoUser();
    localStorage.setItem("aletheia.demo-user", JSON.stringify(state.user));
    enterApp();
  });
  $("#profile-button").addEventListener("click", async () => {
    if (!state.demo) {
      try {
        await fetch("/api/auth/signout", { method: "POST", credentials: "same-origin" });
      } catch {
        toast("Could not reach the account service. Please try again.");
        return;
      }
    }
    state.user = null;
    state.demo = false;
    $("#app-view").hidden = true;
    $("#auth-view").hidden = false;
    $("#auth-form").reset();
    updateAuthMode("signin");
  });

  $$(".nav-item").forEach(button => button.addEventListener("click", () => showPage(button.dataset.page)));
  $$("[data-page]").filter(button => !button.classList.contains("nav-item")).forEach(button =>
    button.addEventListener("click", () => showPage(button.dataset.page))
  );
  $("#mobile-menu").addEventListener("click", () => {
    $("#sidebar").classList.add("open");
    const overlay = document.createElement("div");
    overlay.className = "mobile-overlay";
    overlay.addEventListener("click", () => { $("#sidebar").classList.remove("open"); overlay.remove(); });
    document.body.appendChild(overlay);
  });

  $("#add-item-button").addEventListener("click", () => openModal({
    eyebrow: "BUILD YOUR SUNDAY",
    title: "Add a part to the plan",
    copy: "Add a placeholder service moment to your order. You can continue arranging the service plan and prepare its presentation content.",
    confirm: "Add service moment",
    onConfirm: () => {
      state.services.push({ title: "New service moment", time: "11:22 AM", note: "Add slides and media in Presentation", icon: "✧", type: "prayer", duration: "5 min" });
      saveServices();
      renderService();
      toast("A new part has been added to the service plan.");
    }
  }));
  $("#service-list").addEventListener("click", event => {
    const remove = event.target.closest(".remove-item");
    if (!remove) return;
    state.services.splice(Number(remove.dataset.index), 1);
    saveServices();
    renderService();
    toast("Service part removed.");
  });
  let draggedIndex = null;
  $("#service-list").addEventListener("dragstart", event => {
    const item = event.target.closest(".service-item");
    if (item) { draggedIndex = Number(item.dataset.index); event.dataTransfer.effectAllowed = "move"; }
  });
  $("#service-list").addEventListener("dragover", event => {
    if (event.target.closest(".service-item")) event.preventDefault();
  });
  $("#service-list").addEventListener("drop", event => {
    const target = event.target.closest(".service-item");
    if (!target || draggedIndex === null) return;
    event.preventDefault();
    const destination = Number(target.dataset.index);
    const [item] = state.services.splice(draggedIndex, 1);
    state.services.splice(destination, 0, item);
    draggedIndex = null;
    saveServices();
    renderService();
  });
  $("#run-service-button").addEventListener("click", () => showPage("present"));
  $("#invite-button").addEventListener("click", () => openModal({
    eyebrow: "YOUR TEAM", title: "Invite your media team", copy: "Team invitations need a connected church workspace. Your Java demo is set up for individual accounts.", confirm: "Got it"
  }));

  $("#prev-slide").addEventListener("click", () => { state.slideIndex = (state.slideIndex + slides.length - 1) % slides.length; updateSlide(); });
  $("#next-slide").addEventListener("click", () => { state.slideIndex = (state.slideIndex + 1) % slides.length; updateSlide(); });
  $("#queue-list").addEventListener("click", event => {
    const item = event.target.closest("[data-slide]");
    if (item) { state.slideIndex = Number(item.dataset.slide); updateSlide(); }
  });
  $("#show-slide").addEventListener("click", () => {
    const stage = $("#slide-stage");
    if (document.fullscreenElement === stage) {
      document.exitFullscreen?.();
      return;
    }
    if (stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => toast("Full-screen output couldn’t start. Try the Full screen control."));
      toast("Audience slide opened full screen. Press Escape to return to controls.");
    } else {
      toast("Full-screen output isn’t available in this browser.");
    }
  });
  $("#countdown-button").addEventListener("click", () => {
    if (state.countdownTimer) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
      state.countdownRemaining = 300;
      updateSlide();
      toast("Countdown stopped.");
      return;
    }
    state.countdownRemaining = 300;
    state.countdownTimer = setInterval(() => {
      state.countdownRemaining -= 1;
      if (state.countdownRemaining <= 0) {
        clearInterval(state.countdownTimer);
        state.countdownTimer = null;
        state.countdownRemaining = 300;
        updateSlide();
        toast("Countdown complete.");
        return;
      }
      updateCountdownDisplay();
    }, 1000);
    updateSlide();
  });
  $("#fullscreen-button").addEventListener("click", () => {
    const stage = $("#slide-stage");
    if (!document.fullscreenElement) stage.requestFullscreen?.().catch(() => toast("Full screen isn’t available in this browser."));
    else document.exitFullscreen?.();
  });
  $$(".content-tab").forEach(button => button.addEventListener("click", () => {
    $$(".content-tab").forEach(tab => tab.classList.toggle("selected", tab === button));
    state.contentType = button.dataset.content;
    renderContentResults($("#content-search-input").value);
  }));
  $("#content-search-button").addEventListener("click", () => renderContentResults($("#content-search-input").value));
  $("#content-search-input").addEventListener("keydown", event => {
    if (event.key === "Enter") { event.preventDefault(); renderContentResults(event.target.value); }
  });
  $$(".filter-chip").forEach(button => button.addEventListener("click", () => {
    $$(".filter-chip").forEach(chip => chip.classList.toggle("active", chip === button));
    state.libraryFilter = button.dataset.filter;
    renderLibrary();
  }));
  $("#library-search").addEventListener("input", renderLibrary);
  $("#upload-button").addEventListener("click", () => $("#file-input").click());
  $("#file-input").addEventListener("change", event => {
    const files = [...event.target.files];
    if (!files.length) return;
    const validFiles = files.filter(file => /^(image|video)\//.test(file.type) && file.size <= 20 * 1024 * 1024);
    if (validFiles.length !== files.length) toast("Only image or video files up to 20 MB can be previewed.");
    const additions = validFiles.map(file => {
      const video = file.type.startsWith("video/");
      const item = {
        title: file.name,
        subtitle: `${video ? "Video" : "Image"} · local preview`,
        category: "visual",
        tag: video ? "VIDEO" : "IMAGE",
        glyph: video ? "▷" : "▧",
        art: video ? "video-art" : "visual-art",
        previewType: video ? "video" : "image",
        previewUrl: URL.createObjectURL(file)
      };
      return item;
    });
    if (!additions.length) { event.target.value = ""; return; }
    state.uploadedItems = [...state.uploadedItems, ...additions];
    const savedItems = state.uploadedItems.map(({ previewUrl, ...item }) => item);
    localStorage.setItem("aletheia.uploads", JSON.stringify(savedItems));
    renderLibrary();
    toast(`${files.length} visual${files.length === 1 ? "" : "s"} selected. Previews stay in this browser; files aren’t uploaded.`);
    event.target.value = "";
  });

  $("#assistant-form").addEventListener("submit", event => {
    event.preventDefault();
    const query = $("#assistant-input").value.trim();
    if (!query) return;
    addChatMessage(query);
    $("#assistant-input").value = "";
  });
  $$(".suggestion-chips button").forEach(button => button.addEventListener("click", () => addChatMessage(button.textContent)));
  $("#chat-messages").addEventListener("click", event => {
    const action = event.target.closest("[data-suggestion-action]")?.dataset.suggestionAction;
    if (!action) return;
    if (action === "show-passage") {
      showPage("present");
      state.contentType = "bible";
      $$(".content-tab").forEach(tab => tab.classList.toggle("selected", tab.dataset.content === "bible"));
      renderContentResults("Psalm");
      toast("Passage added to your presentation preview. Review before showing.");
    } else if (action === "preview-song") {
      showPage("present");
      state.contentType = "lyrics";
      $$(".content-tab").forEach(tab => tab.classList.toggle("selected", tab.dataset.content === "lyrics"));
      renderContentResults("Build");
    } else {
      $("#suggestion-result").hidden = true;
      $("#suggestion-empty").hidden = false;
    }
  });
  $("#clear-chat").addEventListener("click", () => {
    $("#chat-messages").innerHTML = `<div class="message assistant-message"><span class="chat-avatar">✦</span><div class="message-body"><span class="message-author">Aletheia <small>just now</small></span><div class="message-bubble">Tell me about a moment from the sermon, or a song your choir is singing. I’ll help you explore a relevant Bible passage or prepare a song preview.</div></div></div><div class="suggestion-chips"><button>David faces Goliath</button><button>Peace in the storm</button><button>Find a song</button></div>`;
    $("#suggestion-result").hidden = true;
    $("#suggestion-empty").hidden = false;
    $$(".suggestion-chips button").forEach(button => button.addEventListener("click", () => addChatMessage(button.textContent)));
  });
  $("#notifications-button").addEventListener("click", () => toast("You’re all caught up."));
  $("#help-button").addEventListener("click", () => toast("Help center is coming soon. This demo works without an external account."));
  $("#modal-close").addEventListener("click", closeModal);
  $("#modal-cancel").addEventListener("click", closeModal);
  $("#modal-backdrop").addEventListener("click", event => { if (event.target === $("#modal-backdrop")) closeModal(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeModal(); });

  renderContentResults();
  restoreSession();
}

document.addEventListener("DOMContentLoaded", init);
