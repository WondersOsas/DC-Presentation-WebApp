(() => {
  "use strict";

  const STORAGE_KEY = "aletheia.workspace.v1";
  const DB_NAME = "aletheia-media";
  const DB_VERSION = 1;
  const BIBLE_BOOKS = [
    "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel",
    "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs",
    "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel",
    "Amos", "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
    "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians",
    "Philippians", "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon",
    "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation"
  ];
  const SAMPLE_PASSAGES = [
    { reference: "Psalm 23:1-4", terms: "psalm 23 shepherd still waters valley", text: "The LORD is my shepherd; I shall lack nothing. He makes me lie down in green pastures. He leads me beside still waters. He restores my soul. He guides me in the paths of righteousness for his name’s sake. Even though I walk through the valley of the shadow of death, I will fear no evil, for you are with me. Your rod and your staff, they comfort me.", version: "World English Bible" },
    { reference: "John 3:16", terms: "john 3:16 love world eternal life", text: "For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.", version: "World English Bible" },
    { reference: "1 Corinthians 13:4-7", terms: "corinthians love patient kind", text: "Love is patient and is kind; love doesn’t envy. Love doesn’t brag, is not proud, doesn’t behave itself inappropriately, doesn’t seek its own way, is not provoked, takes no account of evil; doesn’t rejoice in unrighteousness, but rejoices with the truth; bears all things, believes all things, hopes all things, and endures all things.", version: "World English Bible" },
    { reference: "Philippians 4:6-7", terms: "philippians worry peace prayer", text: "In nothing be anxious, but in everything, by prayer and petition with thanksgiving, let your requests be made known to God. And the peace of God, which surpasses all understanding, will guard your hearts and your thoughts in Christ Jesus.", version: "World English Bible" },
    { reference: "1 Corinthians 16:14", terms: "corinthians love do", text: "Let all that you do be done in love.", version: "World English Bible" },
    { reference: "Micah 6:8", terms: "micah justice mercy humble", text: "He has shown you, O man, what is good. What does the LORD require of you, but to act justly, to love mercy, and to walk humbly with your God?", version: "World English Bible" }
  ];

  const state = {
    services: [],
    savedVerses: [],
    media: [],
    slides: [],
    captureCues: [],
    background: "",
    backgroundUrl: "",
    slideMediaUrl: "",
    currentSlide: 0,
    serviceFilter: "all",
    mediaFilter: "all",
    stream: null,
    recorder: null,
    recordingStartedAt: 0,
    recordingTimer: null,
    recognition: null,
    captureStream: null,
    captureRecorder: null,
    captureChunks: [],
    captureActive: false,
    captureStartedAt: 0,
    captureTimer: null,
    captureRetryCount: 0,
    captureRetryTimer: null,
    captureAudioUrl: "",
    captureAudioBlob: null,
    captureTranscriptBase: "",
    captureRecognitionFinal: "",
    liveDetectedReference: "",
    livePreviewSlide: null,
    liveLookupTimer: null,
    currentPassage: null,
    recordings: [],
    db: null
  };

  const byId = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const localDate = (date) => {
    const value = new Date(date);
    return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const formatDate = (value, options = { month: "short", day: "numeric", year: "numeric" }) => {
    if (!value) return "Date not set";
    return new Intl.DateTimeFormat(undefined, options).format(new Date(`${value}T12:00:00`));
  };
  const shortDateParts = (value) => {
    if (!value) return { day: "—", month: "TBD" };
    const date = new Date(`${value}T12:00:00`);
    return { day: new Intl.DateTimeFormat(undefined, { day: "2-digit" }).format(date), month: new Intl.DateTimeFormat(undefined, { month: "short" }).format(date) };
  };

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      state.services = Array.isArray(saved.services) ? saved.services : [];
      state.savedVerses = Array.isArray(saved.savedVerses) ? saved.savedVerses : [];
      state.slides = Array.isArray(saved.slides) ? saved.slides : [];
      state.captureCues = Array.isArray(saved.captureCues) ? saved.captureCues : [];
      state.background = typeof saved.background === "string" ? saved.background : "";
      byId("profile-name").textContent = saved.profileName || "Welcome";
    } catch (error) {
      console.error("Could not read the saved workspace.", error);
      toast("Saved workspace data could not be read. You can still continue.", true);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        services: state.services,
        savedVerses: state.savedVerses,
        slides: state.slides,
        captureCues: state.captureCues,
        background: state.background,
        profileName: byId("profile-name").textContent
      }));
      updateCounts();
    } catch (error) {
      console.error("Could not save the workspace.", error);
      toast("Could not save workspace details. Browser storage may be full.", true);
    }
  }

  function toast(message, error = false) {
    const item = document.createElement("div");
    item.className = `toast${error ? " error" : ""}`;
    item.textContent = message;
    byId("toast-region").append(item);
    window.setTimeout(() => item.remove(), 3800);
  }

  function updateCounts() {
    byId("stat-services").textContent = state.services.length;
    byId("service-count").textContent = state.services.length;
    byId("stat-verses").textContent = state.savedVerses.length;
    byId("saved-verse-count").textContent = state.savedVerses.length;
    byId("stat-media").textContent = state.media.length;
    byId("stat-slides").textContent = state.slides.length;
    byId("slide-count").textContent = state.slides.length;
  }

  function showView(name) {
    const allowed = ["overview", "services", "scripture", "media", "presentation", "studio"];
    if (!allowed.includes(name)) return;
    document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active-view", view.id === `view-${name}`));
    document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.viewLink === name));
    byId("page-crumb").textContent = name === "studio" ? "Video & livestream" : name.charAt(0).toUpperCase() + name.slice(1);
    byId("sidebar").classList.remove("open");
    if (name === "services") renderServices();
    if (name === "scripture") renderSavedVerses();
    if (name === "media") renderMedia();
    if (name === "presentation") renderSlides();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderOverview() {
    const upcoming = [...state.services].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
    const host = byId("overview-services");
    if (!upcoming.length) {
      host.innerHTML = `<div class="empty-state"><span>▤</span><strong>Start with a service plan</strong><p>Add a date, outline, and notes for your next gathering.</p><button class="button button-outline button-small" data-action="new-service">Create your first service</button></div>`;
    } else {
      host.innerHTML = upcoming.map((service) => {
        const parts = shortDateParts(service.date);
        return `<div class="service-row"><span class="date-tile"><strong>${escapeHtml(parts.day)}</strong><small>${escapeHtml(parts.month)}</small></span><span class="service-row-copy"><strong>${escapeHtml(service.name)}</strong><small>${escapeHtml(formatDate(service.date))}${service.time ? ` · ${escapeHtml(service.time)}` : ""}</small></span><span class="row-arrow">→</span></div>`;
      }).join("");
    }
    updateCounts();
  }

  function renderServices() {
    const sorted = [...state.services].sort((a, b) => a.date.localeCompare(b.date));
    const today = localDate(new Date());
    const filtered = sorted.filter((service) => state.serviceFilter === "all" || (state.serviceFilter === "upcoming" ? service.date >= today : service.date < today));
    byId("services-summary").textContent = `${filtered.length} ${filtered.length === 1 ? "service" : "services"}`;
    const host = byId("service-cards");
    if (!filtered.length) {
      host.innerHTML = `<div class="empty-state panel"><span>▤</span><strong>${state.serviceFilter === "all" ? "No services yet" : `No ${state.serviceFilter} services`}</strong><p>Create a plan to save service details, an order, and excerpts from the gathering.</p><button class="button button-primary button-small" data-action="new-service">＋ Create service</button></div>`;
      return;
    }
    host.innerHTML = filtered.map((service) => {
      const parts = shortDateParts(service.date);
      const status = service.date < today ? "Past service" : "Upcoming";
      return `<article class="service-card"><div class="service-card-main"><span class="date-tile"><strong>${escapeHtml(parts.day)}</strong><small>${escapeHtml(parts.month)}</small></span><div class="service-card-copy"><h3>${escapeHtml(service.name)}</h3><div class="service-meta">${escapeHtml(formatDate(service.date))}${service.time ? ` · ${escapeHtml(service.time)}` : ""}${service.team ? ` · ${escapeHtml(service.team)}` : ""} <span class="dot-separator">·</span> <span class="status-tag">${status}</span></div></div><div class="service-card-actions"><button class="small-action" data-edit-service="${escapeHtml(service.id)}">Edit</button><button class="small-action" data-delete-service="${escapeHtml(service.id)}">Delete</button></div></div>${service.excerpt ? `<p class="service-excerpt">${escapeHtml(service.excerpt)}</p>` : ""}</article>`;
    }).join("");
  }

  function openServiceDialog(service = null) {
    byId("service-form").reset();
    byId("service-id").value = service?.id || "";
    byId("service-name").value = service?.name || "";
    byId("service-date").value = service?.date || localDate(new Date());
    byId("service-time").value = service?.time || "10:00";
    byId("service-excerpt").value = service?.excerpt || "";
    byId("service-team").value = service?.team || "";
    byId("service-dialog-title").textContent = service ? "Edit service" : "Plan a service";
    byId("service-dialog").showModal();
    byId("service-name").focus();
  }

  function saveService(event) {
    event.preventDefault();
    const id = byId("service-id").value || crypto.randomUUID();
    const existingIndex = state.services.findIndex((service) => service.id === id);
    const service = {
      id,
      name: byId("service-name").value.trim(),
      date: byId("service-date").value,
      time: byId("service-time").value,
      excerpt: byId("service-excerpt").value.trim(),
      team: byId("service-team").value.trim()
    };
    if (!service.name || !service.date) return;
    if (existingIndex >= 0) state.services[existingIndex] = service;
    else state.services.push(service);
    saveState();
    renderServices();
    renderOverview();
    byId("service-dialog").close();
    toast(existingIndex >= 0 ? "Service updated." : "Service saved on this device.");
  }

  function getPassage(reference) {
    const query = reference.trim().toLowerCase().replace(/\s+/g, " ");
    if (!query) return null;
    return SAMPLE_PASSAGES.find((passage) => passage.reference.toLowerCase() === query)
      || SAMPLE_PASSAGES.find((passage) => passage.reference.toLowerCase().startsWith(query))
      || SAMPLE_PASSAGES.find((passage) => passage.terms.includes(query) || query.split(" ").filter(Boolean).some((term) => passage.terms.includes(term)));
  }

  async function fetchBiblePassage(reference, translation = byId("bible-translation").value) {
    const url = `/api/bible?reference=${encodeURIComponent(reference)}&translation=${encodeURIComponent(translation)}`;
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error("The Bible service returned an unreadable response.");
    }
    if (!response.ok) throw new Error(data.error || "That passage could not be found.");
    if (!Array.isArray(data.verses) || !data.verses.length) throw new Error("The Bible service returned no verses for that reference.");
    return data;
  }

  function renderBiblePassage(data) {
    const verses = data.verses.map((item) => ({ number: item.verse, text: item.text.trim() }));
    const translationNote = data.translation_note || "Public Domain";
    const passage = {
      reference: data.reference,
      version: data.translation_name || "Bible translation",
      translation: data.translation_id || byId("bible-translation").value,
      license: translationNote,
      text: verses.map((item) => item.text).join(" "),
      verses
    };
    state.currentPassage = passage;
    byId("verse-result").innerHTML = `<div class="passage-reference">${escapeHtml(passage.reference)}</div><div class="bible-passage-text">${verses.map((item) => `<p class="bible-verse"><sup>${escapeHtml(item.number)}</sup>${escapeHtml(item.text)}</p>`).join("")}</div><span class="passage-attribution">${escapeHtml(passage.version)} · ${escapeHtml(translationNote)}</span><div class="verse-result-actions"><button class="button button-outline button-small" data-action="save-current-bible">Save passage</button><button class="button button-primary button-small" data-action="add-current-bible">Preview in presentation →</button></div>`;
    return passage;
  }

  async function lookupBibleReference(reference, translation = byId("bible-translation").value) {
    const normalized = reference.trim();
    if (!normalized) return;
    byId("verse-result").innerHTML = `<div class="empty-inline"><span class="empty-icon">⌕</span><strong>Looking up ${escapeHtml(normalized)}…</strong><span>Loading the complete passage and translation.</span></div>`;
    try {
      const data = await fetchBiblePassage(normalized, translation);
      renderBiblePassage(data);
    } catch (error) {
      console.error("Bible lookup failed.", error);
      byId("verse-result").innerHTML = `<div class="empty-inline"><span class="empty-icon">!</span><strong>Could not load that passage</strong><span>${escapeHtml(error.message)} Check your connection, then try again.</span></div>`;
    }
  }

  function showPassage(passage) {
    if (!passage) {
      byId("verse-result").innerHTML = `<div class="empty-inline"><span class="empty-icon">⌕</span><strong>No matching sample passage</strong><span>Search any Bible reference or browse by book and chapter.</span></div>`;
      return;
    }
    renderBiblePassage({
      reference: passage.reference,
      translation_name: passage.version,
      translation_id: byId("bible-translation").value,
      verses: [{ verse: "", text: passage.text }]
    });
  }

  function normalizeSpokenReference(value) {
    const numbers = {
      zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
      ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
      seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
      sixty: 60, seventy: 70, eighty: 80, ninety: 90
    };
    let normalized = value.toLowerCase()
      .replace(/\bfirst\b/g, "1")
      .replace(/\bsecond\b/g, "2")
      .replace(/\bthird\b/g, "3")
      .replace(/\bchapter\b/g, " ")
      .replace(/\bverses?\b/g, ":")
      .replace(/\bthrough\b|\bto\b/g, "-");
    normalized = normalized.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\s+(one|two|three|four|five|six|seven|eight|nine)\b/g, (match, ten, unit) => String(numbers[ten] + numbers[unit]));
    normalized = normalized.replace(/[a-z]+/g, (word) => Object.hasOwn(numbers, word) ? String(numbers[word]) : word);
    normalized = normalized.replace(/[.,;]/g, " ").replace(/\s*:\s*/g, ":").replace(/\s*-\s*/g, "-").replace(/\s+/g, " ").trim();
    return normalized;
  }

  function extractBibleReference(value) {
    const books = [
      "Song of Solomon", "Song of Songs", "1 Thessalonians", "2 Thessalonians", "1 Corinthians", "2 Corinthians",
      "1 Chronicles", "2 Chronicles", "1 Timothy", "2 Timothy", "1 Peter", "2 Peter", "1 Samuel", "2 Samuel",
      "1 Kings", "2 Kings", "1 John", "2 John", "3 John", "1 Kings", "2 Kings",
      "Deuteronomy", "Ecclesiastes", "Lamentations", "Philippians", "Colossians", "Revelation", "Zechariah",
      "Habakkuk", "Zephaniah", "Malachi", "Ezekiel", "Jeremiah", "Obadiah", "Hosea", "Amos", "Micah",
      "Nahum", "Haggai", "Jonah", "Isaiah", "Psalms", "Proverbs", "Leviticus", "Numbers", "Joshua",
      "Judges", "Nehemiah", "Esther", "Ephesians", "Galatians", "Hebrews", "Genesis", "Exodus", "Ruth",
      "Job", "Daniel", "Joel", "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "James", "Jude",
      "Ezra", "Titus", "Philemon", "Psalm"
    ];
    const transcript = normalizeSpokenReference(value);
    for (const book of [...new Set(books)].sort((first, second) => second.length - first.length)) {
      const escaped = book.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = transcript.match(new RegExp(`(?:^|[^a-z0-9])${escaped}\\s+(\\d{1,3})(?::(\\d{1,3})(?:-(\\d{1,3}))?|\\s+(\\d{1,3}))?`));
      if (!match) continue;
      const chapter = match[1];
      const firstVerse = match[2] || match[4];
      const lastVerse = match[3];
      return `${book} ${chapter}${firstVerse ? `:${firstVerse}${lastVerse ? `-${lastVerse}` : ""}` : ""}`;
    }
    return "";
  }

  function renderCaptureCues() {
    const host = byId("capture-cue-list");
    byId("capture-cue-count").textContent = state.captureCues.length;
    if (!state.captureCues.length) {
      host.innerHTML = `<div class="capture-empty">Your preview queue is empty. Record or type a cue, review it, then add it here before sending it to the presentation.</div>`;
      return;
    }
    host.innerHTML = state.captureCues.map((cue) => `<article class="capture-cue"><div class="capture-cue-top"><span class="capture-cue-tag">${escapeHtml(cue.kind)}</span><span class="muted">${escapeHtml(new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(cue.createdAt)))}</span></div><h4 class="capture-cue-title">${escapeHtml(cue.title)}</h4><p class="capture-cue-copy">${escapeHtml(cue.text)}</p><div class="capture-cue-actions">${cue.passage ? `<button data-save-cue-id="${escapeHtml(cue.id)}">Save passage</button>` : ""}<button data-delete-cue="${escapeHtml(cue.id)}">Remove</button><button class="primary-cue-action" data-push-cue="${escapeHtml(cue.id)}" ${cue.added ? "disabled" : ""}>${cue.added ? "Added to presentation" : "Push to presentation →"}</button></div></article>`).join("");
  }

  async function previewCaptureCue() {
    const transcript = byId("capture-transcript").value.trim();
    const suppliedTitle = byId("capture-title").value.trim();
    if (!transcript && !suppliedTitle) {
      toast("Record or type a scripture, song title, or service announcement first.", true);
      byId("capture-transcript").focus();
      return;
    }
    const kind = byId("capture-kind").value;
    let reference = kind === "scripture" ? extractBibleReference(`${suppliedTitle} ${transcript}`) || suppliedTitle : "";
    let passage = null;
    if (kind === "scripture" && reference) {
      byId("capture-preview-button").disabled = true;
      try {
        passage = renderBiblePassage(await fetchBiblePassage(reference));
        reference = passage.reference;
      } catch (error) {
        console.error("Could not load scripture for a preview cue.", error);
        toast(`Scripture text could not be loaded: ${error.message}`, true);
      } finally {
        byId("capture-preview-button").disabled = false;
      }
    }
    const body = passage?.text || transcript || suppliedTitle;
    const firstLine = transcript.split(/\r?\n/)[0]?.trim() || "";
    const title = kind === "scripture"
      ? reference || "Scripture cue"
      : suppliedTitle || (kind === "song" ? "Song cue" : firstLine.slice(0, 100) || "Service announcement");
    const cue = {
      id: crypto.randomUUID(),
      kind,
      title,
      reference,
      passage,
      text: body,
      createdAt: new Date().toISOString(),
      added: false
    };
    state.captureCues.unshift(cue);
    if (state.captureCues.length > 50) state.captureCues.length = 50;
    if (passage) {
      state.livePreviewSlide = {
        id: "live-scripture-preview",
        type: "capture",
        title: passage.reference,
        kicker: passage.reference,
        subtitle: passage.version,
        body: passage.text,
        passage,
        live: true
      };
      renderSlides();
    }
    saveState();
    renderCaptureCues();
    toast(reference ? `Detected ${reference}. Review it in the preview queue.` : "Cue added to the preview queue. Review it before presenting.");
  }

  function pushCueToPresentation(id) {
    const cue = state.captureCues.find((item) => item.id === id);
    if (!cue || cue.added) return;
    const slidePassage = cue.passage || null;
    addSlide("capture", {
      title: cue.title,
      kicker: cue.reference || cue.kind.toUpperCase(),
      subtitle: slidePassage?.version || cue.text,
      body: slidePassage?.text || cue.text,
      cueId: cue.id,
      passage: slidePassage
    });
    cue.added = true;
    state.livePreviewSlide = null;
    saveState();
    renderCaptureCues();
    showView("presentation");
    toast("Reviewed cue pushed to your presentation.");
  }

  function updateLiveTranscript(finalText, interimText = "") {
    const combined = [state.captureTranscriptBase, finalText, interimText].map((part) => part.trim()).filter(Boolean).join(" ");
    byId("capture-transcript").value = combined;
    byId("capture-interim").textContent = interimText ? "Listening: " + interimText : "";
    const reference = extractBibleReference(combined);
    if (!reference || reference === state.liveDetectedReference) return;
    state.liveDetectedReference = reference;
    window.clearTimeout(state.liveLookupTimer);
    state.liveLookupTimer = window.setTimeout(() => lookupLiveScripture(reference), 450);
  }

  async function lookupLiveScripture(reference) {
    const translation = byId("bible-translation").value;
    try {
      const data = await fetchBiblePassage(reference, translation);
      if (state.liveDetectedReference !== reference) return;
      renderBiblePassage(data);
      const passageText = data.verses.map((verse) => verse.text.trim()).join(" ");
      const passage = {
        reference: data.reference || reference,
        version: data.translation_name || translation,
        text: passageText,
        verses: data.verses.map((verse) => ({ number: verse.verse, text: verse.text.trim() })),
        translation
      };
      state.livePreviewSlide = {
        id: "live-scripture-preview",
        type: "capture",
        title: passage.reference,
        kicker: passage.reference,
        subtitle: passage.version,
        body: passageText,
        passage,
        live: true
      };
      const existing = state.captureCues.find((cue) => cue.liveDetection);
      const cue = {
        id: existing?.id || crypto.randomUUID(),
        kind: "scripture",
        title: passage.reference,
        reference: passage.reference,
        text: passageText,
        passage,
        createdAt: existing?.createdAt || new Date().toISOString(),
        added: false,
        liveDetection: true
      };
      if (existing) Object.assign(existing, cue);
      else state.captureCues.unshift(cue);
      if (state.captureCues.length > 50) state.captureCues.length = 50;
      saveState();
      renderCaptureCues();
      renderSlides();
      byId("capture-title").value = passage.reference;
      setCaptureStatus(state.captureActive ? `Recording · detected ${passage.reference}` : `Detected ${passage.reference}`, state.captureActive);
    } catch (error) {
      console.warn("Could not load a live-detected Bible passage.", error);
      byId("capture-recognition-note").textContent = `${reference} was heard, but its text could not be loaded: ${error.message}`;
    }
  }

  function setCaptureStatus(message, recording = false) {
    const status = byId("capture-status");
    status.classList.toggle("is-recording", recording);
    status.innerHTML = `<i></i> ${escapeHtml(message)}`;
  }

  function updateCaptureTimer() {
    const elapsed = Math.floor((Date.now() - state.captureStartedAt) / 1000);
    byId("capture-timer").textContent = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;
  }

  function startCaptureRecognition() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      byId("capture-recognition-note").textContent = "Audio is recording on this device. Live speech-to-text is not supported in this browser; type or edit the transcript below.";
      return;
    }
    if (!state.captureActive || state.recognition) return;
    const recognition = new Recognition();
    state.recognition = recognition;
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const completed = [];
      const interim = [];
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) completed.push(result[0].transcript);
        else interim.push(result[0].transcript);
      }
      const completedText = completed.join(" ").trim();
      const interimText = interim.join(" ").trim();
      state.captureRecognitionFinal = completedText;
      updateLiveTranscript(completedText, interimText);
      if (completedText) {
        state.captureRetryCount = 0;
        setCaptureStatus("Recording · speech captured", true);
      }
    };
    recognition.onerror = (event) => {
      console.warn("Browser speech recognition stopped.", event.error);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        byId("capture-recognition-note").textContent = "Microphone permission for speech-to-text was denied. Audio capture can continue; type or edit the transcript below.";
        state.captureRetryCount = 3;
      } else if (event.error === "network") {
        byId("capture-recognition-note").textContent = "The browser speech service is unavailable right now. Audio recording continues; type or edit the transcript below, or wait while speech-to-text retries.";
        state.captureRetryCount += 1;
        if (state.captureActive) setCaptureStatus("Audio recording · speech retrying", true);
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        byId("capture-recognition-note").textContent = `Speech-to-text stopped (${event.error}). Audio recording continues; you can type the transcript below.`;
      }
    };
    recognition.onend = () => {
      if (state.recognition === recognition) state.recognition = null;
      if (state.captureRecognitionFinal) {
        state.captureTranscriptBase = [state.captureTranscriptBase, state.captureRecognitionFinal].filter(Boolean).join(" ").trim();
        state.captureRecognitionFinal = "";
      }
      if (!state.captureActive) return;
      if (state.captureRetryCount >= 3) {
        setCaptureStatus("Audio recording · type transcript below", true);
        return;
      }
      window.clearTimeout(state.captureRetryTimer);
      state.captureRetryTimer = window.setTimeout(startCaptureRecognition, 650);
    };
    try {
      recognition.start();
      byId("capture-recognition-note").textContent = "Listening for speech. If your browser speech service is offline, the audio recorder will keep running and the transcript can be typed or corrected.";
    } catch (error) {
      console.warn("Could not start browser speech recognition.", error);
      state.recognition = null;
      state.captureRetryCount = 3;
      byId("capture-recognition-note").textContent = "Live transcription could not start. Audio recording continues; type or edit the transcript below.";
      if (state.captureActive) setCaptureStatus("Audio recording · type transcript below", true);
    }
  }

  async function startCaptureRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setCaptureStatus("Audio recording needs localhost/HTTPS and a supported browser.");
      byId("capture-recognition-note").textContent = "Open the app at http://localhost:8080 or a secure HTTPS address and allow microphone access. You can still type cues into the preview.";
      return;
    }
    try {
      state.captureStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      state.captureChunks = [];
      state.captureTranscriptBase = byId("capture-transcript").value.trim();
      state.captureRecognitionFinal = "";
      state.liveDetectedReference = "";
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find((type) => MediaRecorder.isTypeSupported(type));
      state.captureRecorder = new MediaRecorder(state.captureStream, mimeType ? { mimeType } : undefined);
      state.captureRecorder.ondataavailable = (event) => {
        if (event.data.size) state.captureChunks.push(event.data);
      };
      state.captureRecorder.onerror = (event) => {
        console.error("Service audio recording failed.", event.error);
        setCaptureStatus("Audio recording failed. Check microphone and browser support.");
        toast("Could not record this service audio.", true);
      };
      state.captureRecorder.onstop = () => {
        const blob = new Blob(state.captureChunks, { type: state.captureRecorder?.mimeType || "audio/webm" });
        if (blob.size) {
          if (state.captureAudioUrl) URL.revokeObjectURL(state.captureAudioUrl);
          state.captureAudioBlob = blob;
          state.captureAudioUrl = URL.createObjectURL(blob);
          const extension = blob.type.includes("ogg") ? "ogg" : "webm";
          const fileName = `service-capture-${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`;
          byId("capture-audio-player").src = state.captureAudioUrl;
          byId("capture-audio-download").href = state.captureAudioUrl;
          byId("capture-audio-download").download = fileName;
          byId("audio-capture-preview").hidden = false;
          setCaptureStatus("Recording saved · preview or download audio");
        }
        state.captureStream?.getTracks().forEach((track) => track.stop());
        state.captureStream = null;
        state.captureRecorder = null;
      };
      state.captureRecorder.start(1000);
      state.captureActive = true;
      state.captureStartedAt = Date.now();
      state.captureRetryCount = 0;
      byId("capture-start-button").disabled = true;
      byId("capture-stop-button").disabled = false;
      byId("capture-timer").textContent = "00:00";
      byId("capture-interim").textContent = "";
      setCaptureStatus("Recording · listening", true);
      state.captureTimer = window.setInterval(updateCaptureTimer, 500);
      startCaptureRecognition();
    } catch (error) {
      console.error("Could not start service audio recording.", error);
      state.captureStream?.getTracks().forEach((track) => track.stop());
      state.captureStream = null;
      state.captureActive = false;
      byId("capture-start-button").disabled = false;
      byId("capture-stop-button").disabled = true;
      setCaptureStatus(error.name === "NotAllowedError" ? "Microphone access was denied." : "Could not start audio recording.");
      byId("capture-recognition-note").textContent = "Check that a microphone is connected, allow microphone access, and use localhost or HTTPS.";
    }
  }

  function stopCaptureRecording() {
    if (!state.captureActive) return;
    state.captureActive = false;
    window.clearInterval(state.captureTimer);
    window.clearTimeout(state.captureRetryTimer);
    state.recognition?.stop();
    state.recognition = null;
    byId("capture-start-button").disabled = false;
    byId("capture-stop-button").disabled = true;
    byId("capture-interim").textContent = "";
    setCaptureStatus("Finishing audio recording…");
    if (state.captureRecorder?.state === "recording") state.captureRecorder.stop();
    else {
      state.captureStream?.getTracks().forEach((track) => track.stop());
      state.captureStream = null;
      setCaptureStatus("Recording stopped.");
    }
  }

  function saveVerse(reference, passageData = null) {
    const passage = passageData || (state.currentPassage?.reference === reference
      ? state.currentPassage
      : SAMPLE_PASSAGES.find((item) => item.reference === reference));
    if (!passage) return;
    const version = passage.version || passage.translation_name || "Bible passage";
    if (state.savedVerses.some((item) => item.reference === reference && item.version === version)) {
      toast("That passage is already saved.");
      return;
    }
    state.savedVerses.unshift({
      id: crypto.randomUUID(),
      reference: passage.reference,
      text: passage.text,
      version,
      verses: passage.verses || []
    });
    saveState();
    renderSavedVerses();
    toast(`${reference} saved.`);
  }

  function renderSavedVerses() {
    const host = byId("saved-verses");
    if (!state.savedVerses.length) {
      host.innerHTML = `<div class="empty-state"><span>▧</span><strong>No saved passages yet</strong><p>Find a passage and save it for your service.</p></div>`;
      updateCounts();
      return;
    }
    host.innerHTML = state.savedVerses.map((passage) => `<article class="saved-verse-item"><strong>${escapeHtml(passage.reference)}</strong><small>${escapeHtml(passage.version || "Bible passage")}</small><p>${escapeHtml(passage.text)}</p><button data-delete-verse="${escapeHtml(passage.id)}">Remove</button></article>`).join("");
    updateCounts();
  }

  function openDatabase() {
    if (!("indexedDB" in window)) {
      toast("This browser does not support a persistent local media library.", true);
      return Promise.reject(new Error("IndexedDB is unavailable."));
    }
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("media")) database.createObjectStore("media", { keyPath: "id" });
      };
      request.onsuccess = () => {
        state.db = request.result;
        state.db.onversionchange = () => state.db.close();
        resolve(state.db);
      };
      request.onerror = () => reject(request.error || new Error("Could not open browser media storage."));
    });
  }

  function mediaTransaction(mode, action) {
    if (!state.db) return Promise.reject(new Error("Media storage is not ready."));
    return new Promise((resolve, reject) => {
      const transaction = state.db.transaction("media", mode);
      const store = transaction.objectStore("media");
      const request = action(store);
      let result;
      if (request) {
        request.onsuccess = () => { result = request.result; };
        request.onerror = () => reject(request.error || new Error("Media storage request failed."));
      }
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || new Error("Could not update media storage."));
      transaction.onabort = () => reject(transaction.error || new Error("Media storage update was cancelled."));
    });
  }

  function loadMedia() {
    return mediaTransaction("readonly", (store) => store.getAll()).then((items) => {
      state.media = items || [];
      renderMedia();
      renderSlides();
      updateCounts();
    }).catch((error) => {
      console.error("Could not load media library.", error);
      toast("Could not open the local media library.", true);
    });
  }

  function mediaKind(file) {
    if (file.type.startsWith("image/")) return "image";
    if (file.type.startsWith("video/")) return "video";
    if (file.type.startsWith("audio/")) return "audio";
    return "file";
  }

  async function addMedia(files) {
    if (!files.length) return;
    await openDatabase().catch((error) => {
      console.error("Media library initialization failed.", error);
      throw error;
    });
    let added = 0;
    const created = [];
    for (const file of files) {
      try {
        const item = { id: crypto.randomUUID(), name: file.name, type: file.type || "application/octet-stream", kind: mediaKind(file), size: file.size, addedAt: new Date().toISOString(), blob: file };
        await mediaTransaction("readwrite", (store) => store.put(item));
        created.push(item);
        added += 1;
      } catch (error) {
        console.error(`Could not add ${file.name} to the media library.`, error);
        toast(`${file.name} could not be saved. Check available browser storage.`, true);
      }
    }
    await loadMedia();
    if (added) toast(`${added} ${added === 1 ? "file" : "files"} added to your local library.`);
    return created;
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function renderMedia() {
    const items = state.media.filter((item) => state.mediaFilter === "all" || (state.mediaFilter === "other" ? !["image", "video"].includes(item.kind) : item.kind === state.mediaFilter));
    byId("media-summary").textContent = `${items.length} ${items.length === 1 ? "file" : "files"}`;
    const host = byId("media-grid");
    if (!items.length) {
      host.innerHTML = `<div class="empty-media"><div class="empty-state"><span>▣</span><strong>${state.media.length ? "No files in this filter" : "Your library is ready"}</strong><p>Add photos, backgrounds, videos, audio, or presentation files from your device.</p><button class="button button-outline button-small" id="empty-add-media">＋ Choose files</button></div></div>`;
      byId("empty-add-media")?.addEventListener("click", () => byId("media-input").click());
      updateCounts();
      return;
    }
    host.innerHTML = items.map((item) => {
      const url = URL.createObjectURL(item.blob);
      const preview = item.kind === "image" ? `<img src="${url}" alt="">` : item.kind === "video" ? `<video src="${url}" muted preload="metadata"></video>` : `<span class="media-file-icon">${item.kind === "audio" ? "♫" : "▤"}</span>`;
      const label = item.kind === "file" ? "FILE" : item.kind.toUpperCase();
      return `<article class="media-card" data-media-card="${escapeHtml(item.id)}"><div class="media-thumb">${preview}<span class="media-kind">${label}</span></div><div class="media-card-copy"><strong title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</strong><small>${formatSize(item.size)}</small><div class="media-card-actions">${item.kind === "image" ? `<button data-use-background="${escapeHtml(item.id)}">Set background</button>` : ""}<button data-add-media-slide="${escapeHtml(item.id)}">Add to slides</button><button data-delete-media="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.name)}">×</button></div></div></article>`;
    }).join("");
    updateCounts();
  }

  function addSlide(type, details = {}) {
    let slide;
    if (type === "capture") {
      slide = {
        id: crypto.randomUUID(),
        type,
        title: details.title,
        kicker: details.kicker,
        subtitle: details.subtitle,
        body: details.body,
        passage: details.passage || null,
        cueId: details.cueId
      };
    } else if (type === "scripture") {
      const passage = details.reference ? SAMPLE_PASSAGES.find((item) => item.reference === details.reference) : null;
      slide = {
        id: crypto.randomUUID(),
        type,
        title: details.passage?.text || passage?.text || details.title || "Add a scripture passage",
        kicker: details.passage?.reference || passage?.reference || details.reference || "SCRIPTURE",
        subtitle: details.passage?.version || details.version || passage?.version || "Choose a passage from Scripture."
      };
    } else if (type === "announcement") {
      slide = { id: crypto.randomUUID(), type, title: "Add your announcement", kicker: "ANNOUNCEMENT", subtitle: "Edit this slide from the slide list." };
    } else if (type === "media") {
      const item = state.media.find((media) => media.id === details.mediaId);
      if (!item) return;
      slide = { id: crypto.randomUUID(), type, title: item.name, kicker: item.kind === "image" ? "IMAGE" : "MEDIA", subtitle: "Media item from your local library.", mediaId: item.id };
    }
    if (!slide) return;
    state.slides.push(slide);
    state.currentSlide = state.slides.length - 1;
    saveState();
    renderSlides();
    toast("Slide added to your presentation.");
  }

  function slideText(slide) {
    if (slide.type === "scripture" && slide.title === "Add a scripture passage") return { title: "Choose your scripture", subtitle: "Find a passage in Scripture and add it to your presentation." };
    if (slide.type === "announcement" && slide.title === "Add your announcement") return { title: "Your announcement", subtitle: "Use Edit to customize this slide." };
    return { title: slide.title, subtitle: slide.subtitle || "" };
  }

  function renderSlides() {
    const queue = byId("slide-queue");
    if (!queue) return;
    if (!state.slides.length) {
      queue.innerHTML = `<div class="empty-state"><span>▱</span><strong>No slides yet</strong><p>Add a scripture, announcement, or item from your media library.</p></div>`;
    } else {
      queue.innerHTML = state.slides.map((slide, index) => {
        const text = slideText(slide);
        return `<article class="slide-card${index === state.currentSlide ? " selected" : ""}" data-select-slide="${index}"><span class="slide-number">${index + 1}</span><span class="slide-copy"><strong>${escapeHtml(text.title)}</strong><small>${escapeHtml(slide.kicker)}</small></span><span class="slide-actions"><button data-edit-slide="${escapeHtml(slide.id)}" aria-label="Edit slide">✎</button><button data-move-slide="${index}" data-direction="-1" aria-label="Move slide up" ${index === 0 ? "disabled" : ""}>↑</button><button data-move-slide="${index}" data-direction="1" aria-label="Move slide down" ${index === state.slides.length - 1 ? "disabled" : ""}>↓</button><button data-delete-slide="${escapeHtml(slide.id)}" aria-label="Delete slide">×</button></span></article>`;
      }).join("");
    }
    state.currentSlide = Math.max(0, Math.min(state.currentSlide, state.slides.length - 1));
    const slide = state.livePreviewSlide || state.slides[state.currentSlide];
    const slideMedia = slide?.mediaId ? state.media.find((item) => item.id === slide.mediaId) : null;
    const preview = slide ? slideText(slide) : { title: "Your presentation starts here.", subtitle: "Add slides to create a service presentation." };
    byId("screen-kicker").textContent = slide?.kicker || "WELCOME";
    byId("screen-title").textContent = slide?.body || preview.title;
    byId("screen-subtitle").textContent = preview.subtitle;
    byId("screen-counter").textContent = state.livePreviewSlide ? "LIVE PREVIEW" : `${state.slides.length ? state.currentSlide + 1 : 0} / ${state.slides.length}`;
    byId("preview-position").textContent = state.livePreviewSlide ? "Detected scripture · preview only" : state.slides.length ? `Slide ${state.currentSlide + 1} of ${state.slides.length}` : "No slides";
    if (state.slideMediaUrl) URL.revokeObjectURL(state.slideMediaUrl);
    state.slideMediaUrl = slideMedia ? URL.createObjectURL(slideMedia.blob) : "";
    if (state.backgroundUrl) URL.revokeObjectURL(state.backgroundUrl);
    const backgroundItem = state.media.find((item) => item.id === state.background);
    state.backgroundUrl = backgroundItem ? URL.createObjectURL(backgroundItem.blob) : "";
    const screenPreview = byId("screen-preview");
    const screenVideo = byId("screen-media-video");
    const screenContent = byId("screen-content");
    screenVideo.pause();
    screenVideo.hidden = slideMedia?.kind !== "video";
    screenVideo.removeAttribute("src");
    if (slideMedia?.kind === "video") screenVideo.src = state.slideMediaUrl;
    screenContent.hidden = slideMedia?.kind === "image" || slideMedia?.kind === "video";
    screenPreview.style.backgroundImage = slideMedia?.kind === "image"
      ? `linear-gradient(#12131c22,#12131c22),url("${state.slideMediaUrl}")`
      : state.backgroundUrl ? `linear-gradient(#12131c55,#12131c66),url("${state.backgroundUrl}")` : "";
    byId("live-presentation-actions").hidden = !state.livePreviewSlide;
    updateCounts();
    saveState();
  }

  function moveSlide(direction) {
    if (!state.slides.length) return;
    state.currentSlide = (state.currentSlide + direction + state.slides.length) % state.slides.length;
    renderSlides();
  }

  function editSlide(id) {
    const slide = state.slides.find((item) => item.id === id);
    if (!slide) return;
    const title = window.prompt("Slide text", slide.title);
    if (title === null) return;
    const subtitle = window.prompt("Supporting text", slide.subtitle || "");
    if (subtitle === null) return;
    slide.title = title.trim() || slide.title;
    slide.subtitle = subtitle.trim();
    saveState();
    renderSlides();
  }

  function syncPresentDialog() {
    const slide = state.livePreviewSlide || state.slides[state.currentSlide];
    const slideMedia = slide?.mediaId ? state.media.find((item) => item.id === slide.mediaId) : null;
    const text = slide ? slideText(slide) : { title: "Your presentation starts here.", subtitle: "Add slides from the presentation workspace." };
    byId("present-kicker").textContent = slide?.kicker || "WELCOME";
    byId("present-title").textContent = slide?.body || text.title;
    byId("present-subtitle").textContent = text.subtitle;
    const presentVideo = byId("present-video");
    presentVideo.pause();
    presentVideo.hidden = slideMedia?.kind !== "video";
    presentVideo.removeAttribute("src");
    if (slideMedia?.kind === "video") presentVideo.src = state.slideMediaUrl;
    const hasMediaSlide = slideMedia?.kind === "image" || slideMedia?.kind === "video";
    byId("present-kicker").hidden = hasMediaSlide;
    byId("present-title").hidden = hasMediaSlide;
    byId("present-subtitle").hidden = hasMediaSlide;
    byId("present-stage").style.backgroundImage = slideMedia?.kind === "image"
      ? `linear-gradient(#12131c22,#12131c22),url("${state.slideMediaUrl}")`
      : state.backgroundUrl ? `linear-gradient(#12131c55,#12131c66),url("${state.backgroundUrl}")` : "";
    byId("present-counter").textContent = state.livePreviewSlide ? "LIVE PREVIEW" : `${state.slides.length ? state.currentSlide + 1 : 0} / ${state.slides.length}`;
  }

  function startPresentation() {
    renderSlides();
    syncPresentDialog();
    byId("present-dialog").showModal();
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast("Camera preview needs a supported browser and a secure context (localhost or HTTPS).", true);
      return;
    }
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      byId("camera-video").srcObject = state.stream;
      byId("camera-video").hidden = false;
      byId("camera-placeholder").hidden = true;
      byId("camera-button").disabled = true;
      byId("record-button").disabled = false;
      byId("stop-camera-button").disabled = false;
      toast("Camera preview is on. Your device may show a permission indicator.");
    } catch (error) {
      console.error("Could not start camera preview.", error);
      toast(error.name === "NotAllowedError" ? "Camera or microphone permission was denied." : "Could not access your camera. Check that it is connected and available.", true);
    }
  }

  async function startRecording() {
    if (!state.stream) return;
    if (!window.MediaRecorder) {
      toast("This browser does not support local video recording.", true);
      return;
    }
    try {
      const supportedType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
      state.recorder = new MediaRecorder(state.stream, supportedType ? { mimeType: supportedType } : undefined);
      const chunks = [];
      state.recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      state.recorder.onerror = (event) => {
        console.error("The local video recording failed.", event.error);
        toast("Recording failed. Try another browser or check available storage.", true);
      };
      state.recorder.onstop = () => {
        if (!chunks.length) return;
        const blob = new Blob(chunks, { type: state.recorder.mimeType || "video/webm" });
        const url = URL.createObjectURL(blob);
        const name = `service-recording-${new Date().toISOString().replace(/[:.]/g, "-")}.webm`;
        state.recordings.unshift({ id: crypto.randomUUID(), name, url, createdAt: new Date().toISOString(), blob });
        renderRecordings();
        byId("recording-output").innerHTML = `<a href="${url}" download="${escapeHtml(name)}">Download your latest recording →</a>`;
        toast("Recording ready. Download it to keep a copy.");
      };
      state.recorder.start(1000);
      state.recordingStartedAt = Date.now();
      byId("record-button").textContent = "■ Stop recording";
      byId("record-button").classList.remove("button-primary");
      byId("recording-status").classList.add("is-recording");
      byId("recording-status").innerHTML = "<i></i> Recording";
      byId("monitor-overlay").hidden = false;
      state.recordingTimer = window.setInterval(updateRecordingTimer, 500);
    } catch (error) {
      console.error("Could not start local recording.", error);
      toast("Could not start recording. Check browser support and device permissions.", true);
    }
  }

  function updateRecordingTimer() {
    const elapsed = Math.floor((Date.now() - state.recordingStartedAt) / 1000);
    byId("recording-timer").textContent = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;
  }

  function stopRecording() {
    if (!state.recorder || state.recorder.state === "inactive") return;
    state.recorder.stop();
    window.clearInterval(state.recordingTimer);
    byId("record-button").textContent = "● Start recording";
    byId("record-button").classList.add("button-primary");
    byId("recording-status").classList.remove("is-recording");
    byId("recording-status").innerHTML = "<i></i> Not recording";
    byId("monitor-overlay").hidden = true;
  }

  function stopCamera() {
    if (state.recorder?.state === "recording") stopRecording();
    state.stream?.getTracks().forEach((track) => track.stop());
    state.stream = null;
    byId("camera-video").srcObject = null;
    byId("camera-video").hidden = true;
    byId("camera-placeholder").hidden = false;
    byId("camera-button").disabled = false;
    byId("record-button").disabled = true;
    byId("stop-camera-button").disabled = true;
  }

  function renderRecordings() {
    const host = byId("recording-list");
    if (!state.recordings.length) {
      host.innerHTML = `<div class="empty-state"><span>◉</span><strong>No recordings yet</strong><p>Recordings are temporary until downloaded.</p></div>`;
      return;
    }
    host.innerHTML = state.recordings.map((item) => `<div class="recording-item"><span>▶</span><div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(formatDate(item.createdAt.slice(0, 10)))} · Local recording</small></div><a href="${item.url}" download="${escapeHtml(item.name)}">Download</a><button data-remove-recording="${escapeHtml(item.id)}" aria-label="Remove recording">×</button></div>`).join("");
  }

  function saveStreamSetup() {
    try {
      localStorage.setItem("aletheia.stream-setup.v1", JSON.stringify({
        title: byId("stream-title").value,
        platform: byId("stream-platform").value
      }));
      toast("Streaming setup saved on this device. No stream was started.");
    } catch (error) {
      console.error("Could not save streaming setup.", error);
      toast("Could not save streaming setup.", true);
    }
  }

  function loadStreamSetup() {
    try {
      const saved = JSON.parse(localStorage.getItem("aletheia.stream-setup.v1") || "{}");
      byId("stream-title").value = saved.title || "";
      byId("stream-platform").value = saved.platform || "";
    } catch (error) {
      console.error("Could not load streaming setup.", error);
    }
  }

  function bindEvents() {
    document.addEventListener("click", async (event) => {
      const target = event.target.closest("button, a[data-view-link]");
      if (!target) return;
      if (target.dataset.viewLink) {
        event.preventDefault();
        showView(target.dataset.viewLink);
        return;
      }
      if (target.dataset.action === "new-service") { openServiceDialog(); return; }
      if (target.dataset.action === "save-featured-verse") { saveVerse("1 Corinthians 16:14"); return; }
      if (target.dataset.action === "save-verse") { saveVerse(target.dataset.reference); return; }
      if (target.dataset.action === "add-verse-slide") { addSlide("scripture", { reference: target.dataset.reference }); showView("presentation"); return; }
      if (target.dataset.action === "save-current-bible") {
        if (state.currentPassage) saveVerse(state.currentPassage.reference, state.currentPassage);
        return;
      }
      if (target.dataset.action === "add-current-bible") {
        const passage = state.currentPassage;
        if (!passage) return;
        addSlide("scripture", { reference: passage.reference, passage, title: passage.text, version: passage.version });
        state.livePreviewSlide = null;
        showView("presentation");
        return;
      }
      if (target.id === "promote-live-scripture") {
        const cue = state.captureCues.find((item) => item.liveDetection && !item.added);
        if (cue) pushCueToPresentation(cue.id);
        return;
      }
      if (target.dataset.pushCue) { pushCueToPresentation(target.dataset.pushCue); return; }
      if (target.dataset.deleteCue) {
        state.captureCues = state.captureCues.filter((cue) => cue.id !== target.dataset.deleteCue);
        saveState();
        renderCaptureCues();
        return;
      }
      if (target.dataset.saveCueId) {
        const cue = state.captureCues.find((item) => item.id === target.dataset.saveCueId);
        if (cue?.passage) saveVerse(cue.passage.reference, cue.passage);
        return;
      }
      if (target.dataset.reference && target.dataset.reference !== "undefined" && !target.dataset.action) {
        byId("verse-reference").value = target.dataset.reference;
        lookupBibleReference(target.dataset.reference);
        return;
      }
      if (target.id === "cancel-service") { byId("service-dialog").close(); return; }
      if (target.dataset.editService) { openServiceDialog(state.services.find((service) => service.id === target.dataset.editService)); return; }
      if (target.dataset.deleteService) {
        const service = state.services.find((item) => item.id === target.dataset.deleteService);
        if (service && window.confirm(`Delete “${service.name}”?`)) {
          state.services = state.services.filter((item) => item.id !== service.id);
          saveState(); renderServices(); renderOverview(); toast("Service deleted.");
        }
        return;
      }
      if (target.dataset.deleteVerse) {
        state.savedVerses = state.savedVerses.filter((item) => item.id !== target.dataset.deleteVerse);
        saveState(); renderSavedVerses(); return;
      }
      if (target.dataset.serviceFilter) {
        state.serviceFilter = target.dataset.serviceFilter;
        document.querySelectorAll("[data-service-filter]").forEach((button) => button.classList.toggle("selected", button === target));
        renderServices(); return;
      }
      if (target.dataset.mediaFilter) {
        state.mediaFilter = target.dataset.mediaFilter;
        document.querySelectorAll("[data-media-filter]").forEach((button) => button.classList.toggle("selected", button === target));
        renderMedia(); return;
      }
      if (target.dataset.useBackground) {
        const item = state.media.find((media) => media.id === target.dataset.useBackground);
        if (item) {
          state.background = item.id;
          saveState(); renderSlides(); toast("Background applied to the presentation.");
        }
        return;
      }
      if (target.dataset.addMediaSlide) { addSlide("media", { mediaId: target.dataset.addMediaSlide }); return; }
      if (target.dataset.deleteMedia) {
        try {
          await mediaTransaction("readwrite", (store) => store.delete(target.dataset.deleteMedia));
          state.media = state.media.filter((item) => item.id !== target.dataset.deleteMedia);
          renderMedia(); renderSlides(); toast("File removed from your library.");
        } catch (error) {
          console.error("Could not remove media item.", error); toast("Could not remove that file.", true);
        }
        return;
      }
      if (target.dataset.slideType) {
        if (target.dataset.slideType === "media") { showView("media"); toast("Choose Add to slides on an item in your library."); }
        else addSlide(target.dataset.slideType);
        return;
      }
      if (target.id === "add-slide-button") { addSlide("announcement"); return; }
      if (target.id === "present-button") { startPresentation(); return; }
      if (target.id === "previous-slide" || target.id === "present-previous") { moveSlide(-1); syncPresentDialog(); return; }
      if (target.id === "next-slide" || target.id === "present-next") { moveSlide(1); syncPresentDialog(); return; }
      if (target.id === "exit-present") { byId("present-dialog").close(); return; }
      if (target.dataset.selectSlide !== undefined) { state.currentSlide = Number(target.dataset.selectSlide); renderSlides(); return; }
      if (target.dataset.moveSlide !== undefined) {
        const index = Number(target.dataset.moveSlide);
        const next = index + Number(target.dataset.direction);
        if (next >= 0 && next < state.slides.length) {
          [state.slides[index], state.slides[next]] = [state.slides[next], state.slides[index]];
          state.currentSlide = next; saveState(); renderSlides();
        }
        return;
      }
      if (target.dataset.editSlide) { editSlide(target.dataset.editSlide); return; }
      if (target.dataset.deleteSlide) {
        state.slides = state.slides.filter((slide) => slide.id !== target.dataset.deleteSlide);
        renderSlides(); return;
      }
      if (target.id === "background-button") { byId("background-input").click(); return; }
      if (target.id === "add-media-button") { byId("media-input").click(); return; }
      if (target.id === "capture-start-button") { startCaptureRecording(); return; }
      if (target.id === "capture-stop-button") { stopCaptureRecording(); return; }
      if (target.id === "capture-preview-button") { previewCaptureCue(); return; }
      if (target.id === "capture-clear-button") {
        byId("capture-title").value = "";
        byId("capture-transcript").value = "";
        byId("capture-interim").textContent = "";
        return;
      }
      if (target.id === "capture-audio-library-button") {
        if (!state.captureAudioBlob) { toast("There is no audio recording to save.", true); return; }
        try {
          const extension = state.captureAudioBlob.type.includes("ogg") ? "ogg" : "webm";
          const file = new File([state.captureAudioBlob], `service-capture-${Date.now()}.${extension}`, { type: state.captureAudioBlob.type || "audio/webm" });
          await addMedia([file]);
          toast("Audio recording saved to your media library.");
        } catch (error) {
          console.error("Could not save capture audio to the media library.", error);
          toast("Could not save audio to your media library.", true);
        }
        return;
      }
      if (target.id === "camera-button") { startCamera(); return; }
      if (target.id === "record-button") { state.recorder?.state === "recording" ? stopRecording() : startRecording(); return; }
      if (target.id === "stop-camera-button") { stopCamera(); return; }
      if (target.id === "save-stream-button") { saveStreamSetup(); return; }
      if (target.id === "mobile-menu") { byId("sidebar").classList.toggle("open"); return; }
      if (target.id === "profile-button") {
        const current = byId("profile-name").textContent;
        const name = window.prompt("Name for this local workspace", current === "Welcome" ? "" : current);
        if (name?.trim()) { byId("profile-name").textContent = name.trim().slice(0, 50); saveState(); }
        return;
      }
      if (target.id === "today-button") { toast(new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(new Date())); return; }
      if (target.dataset.removeRecording) {
        state.recordings = state.recordings.filter((item) => item.id !== target.dataset.removeRecording);
        renderRecordings(); return;
      }
    });

    byId("service-form").addEventListener("submit", saveService);
    byId("verse-form").addEventListener("submit", (event) => {
      event.preventDefault();
      lookupBibleReference(byId("verse-reference").value);
    });
    byId("browse-chapter-button").addEventListener("click", () => {
      const book = byId("bible-book").value;
      const chapter = byId("bible-chapter").value;
      const verses = byId("bible-verses").value.trim();
      if (!book || !chapter || Number(chapter) < 1) {
        toast("Choose a Bible book and enter a chapter number.", true);
        return;
      }
      const reference = `${book} ${chapter}${verses ? `:${verses}` : ""}`;
      byId("verse-reference").value = reference;
      lookupBibleReference(reference);
    });
    byId("bible-translation").addEventListener("change", () => {
      if (state.currentPassage?.reference) lookupBibleReference(state.currentPassage.reference);
    });
    byId("bible-book").addEventListener("change", () => {
      byId("verse-reference").value = "";
      byId("bible-verses").value = "";
    });
    byId("bible-chapter").addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        byId("browse-chapter-button").click();
      }
    });
    byId("capture-kind").addEventListener("change", () => {
      const placeholders = {
        scripture: "e.g. John 3:16, Psalm 23, or a spoken Bible reference",
        song: "e.g. song title or worship set item",
        announcement: "e.g. youth project, community outreach, or service update"
      };
      byId("capture-title").placeholder = placeholders[byId("capture-kind").value];
    });
    byId("media-input").addEventListener("change", async (event) => {
      try { await addMedia(Array.from(event.target.files || [])); }
      catch (error) { console.error("Could not add selected media.", error); toast("Could not open the local media library.", true); }
      event.target.value = "";
    });
    byId("upload-zone").addEventListener("click", (event) => {
      if (!event.target.closest("button")) byId("media-input").click();
    });
    byId("upload-zone").addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); byId("media-input").click(); }
    });
    byId("upload-zone").addEventListener("dragover", (event) => { event.preventDefault(); byId("upload-zone").classList.add("dragover"); });
    byId("upload-zone").addEventListener("dragleave", () => byId("upload-zone").classList.remove("dragover"));
    byId("upload-zone").addEventListener("drop", async (event) => {
      event.preventDefault(); byId("upload-zone").classList.remove("dragover");
      try { await addMedia(Array.from(event.dataTransfer.files || [])); }
      catch (error) { console.error("Could not add dropped media.", error); toast("Could not open the local media library.", true); }
    });
    byId("background-input").addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) { toast("Choose an image file for the presentation background.", true); return; }
      addMedia([file]).then((created) => {
        if (!created.length) return;
        state.background = created[0].id;
        saveState();
        renderSlides();
        toast("Presentation background updated.");
      }).catch((error) => {
        console.error("Could not add presentation background.", error);
        toast("Could not save that background image.", true);
      });
      event.target.value = "";
    });
    document.addEventListener("keydown", (event) => {
      if (byId("present-dialog").open) {
        if (event.key === "ArrowRight") { moveSlide(1); syncPresentDialog(); }
        if (event.key === "ArrowLeft") { moveSlide(-1); syncPresentDialog(); }
        if (event.key === "Escape") byId("present-dialog").close();
      }
    });
    window.addEventListener("beforeunload", () => {
      if (state.captureActive) stopCaptureRecording();
      stopCamera();
      state.media.forEach((item) => {
        const card = document.querySelector(`[data-media-card="${CSS.escape(item.id)}"]`);
        const source = card?.querySelector("img,video")?.src;
        if (source?.startsWith("blob:")) URL.revokeObjectURL(source);
      });
      if (state.backgroundUrl) URL.revokeObjectURL(state.backgroundUrl);
      if (state.slideMediaUrl) URL.revokeObjectURL(state.slideMediaUrl);
      if (state.captureAudioUrl) URL.revokeObjectURL(state.captureAudioUrl);
    });
  }

  function init() {
    loadState();
    byId("bible-book").innerHTML = BIBLE_BOOKS.map((book) => `<option value="${escapeHtml(book)}">${escapeHtml(book)}</option>`).join("");
    byId("today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase();
    renderOverview();
    renderServices();
    renderSavedVerses();
    renderCaptureCues();
    renderSlides();
    renderRecordings();
    loadStreamSetup();
    bindEvents();
    openDatabase().then(loadMedia).catch((error) => {
      console.error("Media storage initialization failed.", error);
      toast("Local media storage is unavailable in this browser.", true);
    });
  }

  init();
})();
