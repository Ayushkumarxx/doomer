// --- CONFIGURATION DEFAULTS ---
const DEFAULTS = {
  duration: 30,
  crop: false,
  shadow: 1.0,
  zen: false,
  noir: false,
  fab: true,
};

/**
 * Core Engine Class
 */
class DoomerEngine {
  constructor() {
    // Core state variables
    this.active = false;
    this.video = null;
    this.placeholder = null;
    this.fab = null;
    this.savedProps = {};
    this.config = { ...DEFAULTS };

    // Playback State
    this.index = 0;        
    this.total = 0;        
    this.isLocked = false; 
    this.rafId = null;     
    this.loopMode = false; 

    // Optimization State
    this.lastRenderWidth = -1; 

    // Brainrot State
    this.isBrainrot = false;
    this.rotVideo = null;
    this.syncPlay = null;
    this.syncPause = null;

    // Timers
    this.statTimer = null;
    this.toastTimer = null;
    this.speedTimer = null;
    // Note: zenTimer removed as per request

    // UI Cache
    this.ui = {};

    // Interaction State
    this.clickStartTime = 0;
    this.isSpeeding = false;
    this.lastVolume = 1.0;
    this.lastActivity = Date.now();
    this.lastToggleTime = 0;

    this.binds(); 
    this.initFab(); 
  }

  binds() {
    this.onWheel = this.onWheel.bind(this);
    this.onKey = this.onKey.bind(this);
    this.loop = this.loop.bind(this);
    this.onStorage = this.onStorage.bind(this);
    this.handleDown = this.handleDown.bind(this);
    this.handleUp = this.handleUp.bind(this);
    this.checkZen = this.checkZen.bind(this); // Renamed from wakeZen
    this.handleProgressClick = this.handleProgressClick.bind(this);
    this.heartbeat = this.heartbeat.bind(this);
    this.handleVideoChange = this.handleVideoChange.bind(this);
    this.toggleBrainrot = this.toggleBrainrot.bind(this);
  }

  // --- FLOATING ACTION BUTTON (FAB) LOGIC ---
  async initFab() {
    try {
      const data = await chrome.storage.local.get(["r_fab"]);
      this.config.fab = data.r_fab !== false;
      this.updateFabState();
    } catch (e) {
      console.warn("Doomer: Storage read failed", e);
    }
  }

  updateFabState() {
    const videoExists = document.querySelector("video");
    if ((!this.config.fab || this.active) && this.fab) {
      this.fab.remove();
      this.fab = null;
      return;
    }
    if (this.config.fab && videoExists && !this.active && !this.fab) {
      this.fab = document.createElement("div");
      this.fab.className = "doomer-fab";
      this.fab.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg> <span>DOOM</span>`;
      this.fab.title = "Enable Doomer";
      this.fab.onclick = () => this.toggle();
      document.body.appendChild(this.fab);
    }
  }

  // --- ENGINE ACTIVATION ---
  async toggle() {
    if (this.active) {
      this.shutdown();
      return "OFF";
    }

    try {
      const data = await chrome.storage.local.get([
        "r_dur", "r_crop", "r_shadow", "r_zen", "r_noir", "r_fab",
      ]);
      this.config.duration = parseInt(data.r_dur) || 30;
      this.config.crop = data.r_crop || false;
      this.config.shadow = data.r_shadow !== undefined ? parseFloat(data.r_shadow) : 1.0;
      this.config.zen = data.r_zen || false;
      this.config.noir = data.r_noir || false;
      this.config.fab = data.r_fab !== false;

      return (await this.boot()) ? "ON" : "ERR";
    } catch (e) {
      console.error("Doomer: Toggle failed", e);
      return "ERR";
    }
  }

  async boot() {
    const v = this.findVideo();
    if (!v) return false;

    if (v.readyState < 1) {
      try {
        await new Promise((resolve, reject) => {
          v.onloadedmetadata = resolve;
          setTimeout(reject, 2000);
        });
      } catch (e) { return false; }
    }
    if (!v.duration || isNaN(v.duration) || v.duration === Infinity) return false;

    this.active = true;
    this.updateFabState();

    this.video = v;
    this.lastVolume = this.video.volume || 1.0;
    this.recalc();
    this.saveState();
    this.buildUI(); 
    this.hijack();  
    this.applySettings();
    this.attachListeners();

    this.video.play().catch(() => {});
    this.rafId = requestAnimationFrame(this.loop);
    this.statTimer = setInterval(this.heartbeat, 5000);
    this.updateSessionStats();

    // Check Zen State immediately on boot
    this.checkZen();
    
    this.checkBookmarkState();
    this.checkMuteState();

    return true;
  }

  findVideo() {
    const all = Array.from(document.querySelectorAll("video"));
    const playing = all.find(v => !v.paused && v.readyState > 1 && v.videoWidth > 100);
    if (playing) return playing;

    return all.sort((a, b) => {
      const areaA = (a.videoWidth || a.clientWidth) * (a.videoHeight || a.clientHeight);
      const areaB = (b.videoWidth || b.clientWidth) * (b.videoHeight || b.clientHeight);
      return areaB - areaA;
    })[0];
  }

  recalc() {
    if (!this.video) return;
    this.total = Math.ceil(this.video.duration / this.config.duration);
    this.index = Math.floor(this.video.currentTime / this.config.duration);
    if (this.index < 0) this.index = 0;
  }

  handleVideoChange() {
    this.recalc();
    if (this.ui.count) this.updateCounter();
    this.checkBookmarkState();
    if (this.video.currentTime < 2) this.index = 0;
  }

  saveState() {
    this.savedProps = {
      parent: this.video.parentNode,
      next: this.video.nextSibling,
      controls: this.video.controls,
      style: this.video.getAttribute("style"),
      width: this.video.getAttribute("width"),
      height: this.video.getAttribute("height"),
      muted: this.video.muted,
      playsInline: this.video.getAttribute("playsinline"),
    };
  }

  hijack() {
    this.placeholder = document.createElement("div");
    this.placeholder.style.display = "none";
    this.video.parentNode.insertBefore(this.placeholder, this.video);
    
    this.video.removeAttribute("style");
    this.video.removeAttribute("width");
    this.video.removeAttribute("height");
    this.video.controls = false;
    this.video.muted = false;
    this.video.classList.add("doomer-video");
    
    this.ui.frame.insertBefore(this.video, this.ui.frame.firstChild);
  }

  buildUI() {
    const I = {
      loop: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
      share: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
      save: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`,
      mute: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`,
      unmute: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`,
      back: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M11 17l-5-5 5-5"/><path d="M18 17l-5-5 5-5"/></svg>`,
      fwd: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M13 17l5-5-5-5"/><path d="M6 17l5-5-5-5"/></svg>`,
      brain: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="12" x2="21" y2="12"></line></svg>`
    };

    const root = document.createElement("div");
    root.className = "doomer-backdrop doomer-reset";

    root.innerHTML = `
      <div class="doomer-stage" id="d-stage">
        <div class="doomer-dock" id="d-dock">
          <div class="doomer-dock-btn" id="d-brain" title="Brainrot Mode">${I.brain}</div>
          <div class="doomer-dock-btn" id="d-loop" title="Toggle Loop">${I.loop}</div>
          <div class="doomer-dock-btn" id="d-bm" title="Bookmark Segment">${I.save}</div>
          <div class="doomer-dock-btn" id="d-mute" title="Mute/Unmute Audio">${I.unmute}</div>
          <div class="doomer-dock-btn" id="d-share" title="Share Video Link">${I.share}</div>
        </div>

        <div class="doomer-frame" id="d-frame">
          <div class="doomer-mask" id="d-mask"></div>
          <div class="doomer-vignette"></div>
          
          <div class="doomer-play-icon" id="d-play-icon"></div>
          <div class="doomer-speed-pill" id="d-speed"><div class="doomer-pulse-dot"></div> 2x SPEED</div>
          <div class="doomer-toast" id="d-toast"><span id="d-toast-icon"></span> <span id="d-toast-text"></span></div>

          <div class="doomer-ui-inner" id="d-inner">
            <div class="doomer-header" id="d-header">
              <div class="doomer-counter" id="d-count" title="Current Chunk">1 / ${this.total}</div>
              <div class="doomer-close" id="d-close" title="Exit Doomer Mode">✕</div>
            </div>
            <div class="doomer-time-controls" id="d-nav">
              <div class="doomer-nav-btn" id="d-rewind" title="Back 5s">${I.back}</div>
              <div class="doomer-nav-btn" id="d-fwd" title="Skip 5s">${I.fwd}</div>
            </div>
            <div class="doomer-progress-bg" id="d-prog-bg" title="Click to Seek">
              <div class="doomer-progress-fill" id="d-fill"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(root);

    const q = (s) => root.querySelector(s);
    this.ui = {
      root,
      stage: q("#d-stage"), frame: q("#d-frame"), inner: q("#d-inner"),
      header: q("#d-header"), nav: q("#d-nav"), dock: q("#d-dock"),
      mask: q("#d-mask"), count: q("#d-count"), fill: q("#d-fill"),
      close: q("#d-close"), loop: q("#d-loop"), bm: q("#d-bm"),
      mute: q("#d-mute"), share: q("#d-share"), brain: q("#d-brain"),
      toast: q("#d-toast"), toastText: q("#d-toast-text"), toastIcon: q("#d-toast-icon"),
      rew: q("#d-rewind"), fwd: q("#d-fwd"), speedPill: q("#d-speed"),
      progBg: q("#d-prog-bg"), playIcon: q("#d-play-icon"),
    };

    this.icons = { mute: I.mute, unmute: I.unmute };

    this.ui.close.onclick = () => this.shutdown();
    this.ui.loop.onclick = () => {
      this.loopMode = !this.loopMode;
      this.ui.loop.classList.toggle("active");
      this.showToast(this.loopMode ? "Loop On" : "Loop Off");
    };
    this.ui.brain.onclick = () => this.toggleBrainrot();

    this.ui.rew.onclick = (e) => { e.stopImmediatePropagation(); this.skip(-5); };
    this.ui.fwd.onclick = (e) => { e.stopImmediatePropagation(); this.skip(5); };

    this.ui.mute.onclick = () => this.toggleMute();
    this.ui.share.onclick = () => {
      const u = new URL(window.location.href);
      u.searchParams.set("t", Math.floor(this.video.currentTime) + "s");
      navigator.clipboard.writeText(u.toString());
      this.showToast("Link Copied");
    };
    this.ui.bm.onclick = () => this.toggleBookmark();
    this.ui.progBg.onclick = this.handleProgressClick;

    this.updateCounter();
  }

  // --- BRAINROT MODE ---
  toggleBrainrot() {
    this.isBrainrot = !this.isBrainrot;
    
    if (this.isBrainrot) {
      this.ui.brain.classList.add("active");
      this.ui.frame.classList.add("brainrot-active");
      
      this.rotVideo = document.createElement("video");
      this.rotVideo.className = "doomer-brainrot-iframe";
      this.rotVideo.src = chrome.runtime.getURL("brainrot.mp4");
      
      this.rotVideo.loop = true;
      this.rotVideo.muted = true;    
      this.rotVideo.playsInline = true;

      if (this.config.noir) {
        this.rotVideo.classList.add("doomer-noir");
      }
      
      this.ui.frame.appendChild(this.rotVideo);
      
      // SYNC: Ensure Brainrot matches main video state immediately
      if (this.video.paused) {
        this.rotVideo.pause();
        this.rotVideo.autoplay = false;
      } else {
        this.rotVideo.play().catch(e => console.log("Autoplay blocked:", e));
      }

      this.bindBrainrotSync();
      this.showToast("Brainrot Mode: ON");
    } else {
      this.cleanupBrainrot();
      this.showToast("Brainrot Mode: OFF");
    }
  }

  bindBrainrotSync() {
    this.syncPlay = () => this.rotVideo?.play().catch(() => {});
    this.syncPause = () => this.rotVideo?.pause();

    this.video.addEventListener("play", this.syncPlay);
    this.video.addEventListener("pause", this.syncPause);
    this.video.addEventListener("waiting", this.syncPause);
    this.video.addEventListener("playing", this.syncPlay);
  }

  cleanupBrainrot() {
    this.isBrainrot = false;
    this.ui.brain.classList.remove("active");
    this.ui.frame.classList.remove("brainrot-active");
    
    if (this.rotVideo) {
      this.rotVideo.pause();
      this.rotVideo.src = "";
      this.rotVideo.remove();
      this.rotVideo = null;
    }

    if (this.syncPlay) {
      this.video.removeEventListener("play", this.syncPlay);
      this.video.removeEventListener("pause", this.syncPause);
      this.video.removeEventListener("waiting", this.syncPause);
      this.video.removeEventListener("playing", this.syncPlay);
      this.syncPlay = null;
      this.syncPause = null;
    }
  }

  // --- PLAYBACK ---
  togglePlay() {
    const now = Date.now();
    if (now - this.lastToggleTime < 250) return;

    this.lastToggleTime = now;
    if (this.video.paused) this.video.play();
    else this.video.pause();
    this.animatePlayIcon(!this.video.paused);
  }

  // --- STATISTICS ---
  async heartbeat() {
    if (!this.active || this.video.paused) return;
    try {
      const data = await chrome.storage.local.get({
        r_stats: { today: "", todayCount: 0, lifeCount: 0, timeWatched: 0, sessions: 0 },
      });
      let s = data.r_stats;
      s.timeWatched = (s.timeWatched || 0) + 5 / 60;
      await chrome.storage.local.set({ r_stats: s });
    } catch(e) {}
  }

  async updateScrollStats() {
    const today = new Date().toLocaleDateString();
    const data = await chrome.storage.local.get({
      r_stats: { today: "", todayCount: 0, lifeCount: 0, timeWatched: 0, sessions: 0 },
    });
    let s = data.r_stats;
    if (s.today !== today) { s.today = today; s.todayCount = 0; }
    s.todayCount++;
    s.lifeCount++;
    await chrome.storage.local.set({ r_stats: s });
  }

  async updateSessionStats() {
    const data = await chrome.storage.local.get({
      r_stats: { today: "", todayCount: 0, lifeCount: 0, timeWatched: 0, sessions: 0 },
    });
    let s = data.r_stats;
    s.sessions = (s.sessions || 0) + 1;
    await chrome.storage.local.set({ r_stats: s });
  }

  // --- AUDIO CONTROL ---
  toggleMute() {
    if (this.video.muted) {
      this.video.muted = false;
      this.video.volume = this.lastVolume || 1.0;
      this.ui.mute.innerHTML = this.icons.unmute;
      this.showToast("Unmuted");
    } else {
      this.lastVolume = this.video.volume;
      this.video.muted = true;
      this.ui.mute.innerHTML = this.icons.mute;
      this.showToast("Muted");
    }
  }

  checkMuteState() {
    if (this.video.muted) this.ui.mute.innerHTML = this.icons.mute;
    else this.ui.mute.innerHTML = this.icons.unmute;
  }

  // --- VISUAL FEEDBACK ---
  showToast(msg, iconHtml = "") {
    if (!this.ui.toastText) return;
    this.ui.toastText.textContent = msg;
    this.ui.toastIcon.innerHTML = iconHtml;
    this.ui.toast.classList.add("visible");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.ui.toast.classList.remove("visible"), 1500);
  }

  skip(amt) {
    if (!this.video) return;
    this.video.currentTime += amt;
    this.showToast(amt > 0 ? "+5s" : "-5s");
  }

  handleProgressClick(e) {
    const rect = this.ui.progBg.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const perc = Math.max(0, Math.min(1, x / rect.width));
    this.video.currentTime = this.index * this.config.duration + perc * this.config.duration;
  }

  // --- BOOKMARKING ---
  async toggleBookmark() {
    const url = window.location.href.split(/[#&?]?t=/)[0];
    const data = await chrome.storage.local.get({ r_bookmarks: [] });
    let list = data.r_bookmarks;
    const idx = list.findIndex((b) => b.url === url && b.index === this.index);
    if (idx >= 0) {
      list.splice(idx, 1);
      this.ui.bm.classList.remove("bookmarked");
      this.showToast("Removed");
    } else {
      list.push({
        url,
        index: this.index,
        time: this.index * this.config.duration,
        title: document.title.substring(0, 50),
        date: Date.now(),
      });
      this.ui.bm.classList.add("bookmarked");
      this.showToast("Saved");
    }
    await chrome.storage.local.set({ r_bookmarks: list });
  }

  async checkBookmarkState() {
    const url = window.location.href.split(/[#&?]?t=/)[0];
    const data = await chrome.storage.local.get({ r_bookmarks: [] });
    const exists = data.r_bookmarks.some((b) => b.url === url && b.index === this.index);
    if (exists) this.ui.bm.classList.add("bookmarked");
    else this.ui.bm.classList.remove("bookmarked");
  }

  // --- ZEN MODE CHECKER (Instant) ---
  checkZen() {
    // 1. If Zen is DISABLED, ensure UI is Visible
    if (!this.config.zen) {
      this.ui.inner.classList.remove("doomer-zen-hidden");
      this.ui.dock.classList.remove("doomer-zen-hidden");
      this.ui.speedPill.classList.remove("doomer-zen-hidden");
      return;
    }

    // 2. If Zen is ENABLED:
    if (this.video.paused) {
      // If Paused: SHOW UI
      this.ui.inner.classList.remove("doomer-zen-hidden");
      this.ui.dock.classList.remove("doomer-zen-hidden");
      this.ui.speedPill.classList.remove("doomer-zen-hidden");
    } else {
      // If Playing: HIDE UI INSTANTLY
      this.ui.inner.classList.add("doomer-zen-hidden");
      this.ui.dock.classList.add("doomer-zen-hidden");
      this.ui.speedPill.classList.add("doomer-zen-hidden");
    }
  }

  // --- INPUT HANDLING ---
  attachListeners() {
    window.addEventListener("wheel", this.onWheel, { passive: false });
    window.addEventListener("keydown", this.onKey, { capture: true });
    
    // Zen Mode Syncs with Play/Pause events only
    this.video.addEventListener("play", this.checkZen);
    this.video.addEventListener("pause", this.checkZen);
    this.video.addEventListener("playing", this.checkZen);
    
    chrome.storage.onChanged.addListener(this.onStorage);

    this.ui.frame.addEventListener("mousedown", this.handleDown);
    this.ui.frame.addEventListener("mouseup", this.handleUp);
    this.ui.frame.addEventListener("mouseleave", this.handleUp);

    this.video.addEventListener("durationchange", this.handleVideoChange);
    this.video.addEventListener("loadeddata", this.handleVideoChange);
  }

  handleDown(e) {
    if (e.target.closest(".doomer-nav-btn, .doomer-dock-btn, .doomer-close, .doomer-progress-bg")) return;
        
    this.clickStartTime = Date.now();
    this.speedTimer = setTimeout(() => {
      this.isSpeeding = true;
      this.video.playbackRate = 2.0;
      this.ui.speedPill.classList.add("visible");
    }, 200);
  }

  handleUp(e) {
    if (e.target.closest(".doomer-nav-btn, .doomer-dock-btn, .doomer-close, .doomer-progress-bg")) return;
        
    clearTimeout(this.speedTimer);
    if (this.isSpeeding) {
      this.video.playbackRate = 1.0;
      this.isSpeeding = false;
      this.ui.speedPill.classList.remove("visible");
    } else {
      if (Date.now() - this.clickStartTime < 200) {
        this.togglePlay();
      }
    }
  }

  // --- VISUAL (Icon only if paused) ---
  animatePlayIcon(isPlaying) {
    if (isPlaying) return; 

    const iPause = `<svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;
    
    this.ui.playIcon.innerHTML = iPause;
    this.ui.playIcon.classList.add("visible");
    setTimeout(() => this.ui.playIcon.classList.remove("visible"), 500);
  }

  // --- SETTINGS UPDATE ---
  onStorage(c) {
    if (c.r_dur) {
      this.config.duration = parseInt(c.r_dur.newValue);
      this.recalc();
      this.updateCounter();
    }
    if (c.r_crop !== undefined) {
      this.config.crop = c.r_crop.newValue;
      this.applySettings();
    }
    if (c.r_shadow !== undefined) {
      this.config.shadow = c.r_shadow.newValue;
      this.applySettings();
    }
    if (c.r_noir !== undefined) {
      this.config.noir = c.r_noir.newValue;
      this.applySettings();
    }
    if (c.r_zen !== undefined) {
      this.config.zen = c.r_zen.newValue;
      this.checkZen(); // Apply new Zen state immediately
    }
    if (c.r_fab !== undefined) {
      this.config.fab = c.r_fab.newValue;
      this.updateFabState();
    }
  }

  applySettings() {
    this.video.classList.remove("doomer-fit-cover", "doomer-fit-contain");
    if (this.config.crop) this.video.classList.add("doomer-fit-cover");
    else this.video.classList.add("doomer-fit-contain");

    this.ui.root.style.setProperty("--shadow-str", this.config.shadow);
    
    if (this.config.noir) {
        this.video.classList.add("doomer-noir");
        if (this.rotVideo) this.rotVideo.classList.add("doomer-noir");
    } else {
        this.video.classList.remove("doomer-noir");
        if (this.rotVideo) this.rotVideo.classList.remove("doomer-noir");
    }
  }

  // --- RENDER LOOP ---
  loop() {
    if (!this.active) return;

    const start = this.index * this.config.duration;
    const progress = Math.max(0, Math.min(100, ((this.video.currentTime - start) / this.config.duration) * 100));

    if (Math.abs(progress - this.lastRenderWidth) > 0.1) {
      this.ui.fill.style.width = `${progress}%`;
      this.lastRenderWidth = progress;
    }

    if (progress >= 100 && !this.isLocked) {
      if (this.loopMode) this.video.currentTime = start;
      else this.go(this.index + 1);
    }

    this.rafId = requestAnimationFrame(this.loop);
  }

  // --- NAVIGATION ---
  onWheel(e) {
    if (!this.active) return;
    e.preventDefault();
    if (this.isLocked) return;
    
    if (e.deltaY > 50) {
      this.bounce("down");
      this.go(this.index + 1);
    } else if (e.deltaY < -50) {
      this.bounce("up");
      this.go(this.index - 1);
    }
  }

  onKey(e) {
    if (!this.active) return;

    const tag = document.activeElement.tagName.toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || document.activeElement.isContentEditable) return;
    if (e.repeat) return;

    if (e.code === "ArrowDown") {
      e.preventDefault(); e.stopImmediatePropagation();
      this.bounce("down");
      this.go(this.index + 1);
    } else if (e.code === "ArrowUp") {
      e.preventDefault(); e.stopImmediatePropagation();
      this.bounce("up");
      this.go(this.index - 1);
    } else if (e.code === "ArrowLeft") {
      e.preventDefault(); e.stopImmediatePropagation();
      this.skip(-5);
    } else if (e.code === "ArrowRight") {
      e.preventDefault(); e.stopImmediatePropagation();
      this.skip(5);
    } else if (e.code === "KeyK") { 
      e.preventDefault(); e.stopImmediatePropagation();
      this.togglePlay();
    } else if (e.code === "Escape") {
      this.shutdown();
    }
  }

  bounce(dir) {
    const cls = dir === "down" ? "doomer-bounce-up" : "doomer-bounce-down";
    this.ui.frame.classList.add(cls);
    setTimeout(() => this.ui.frame.classList.remove(cls), 250);
  }

  async go(idx) {
    if (idx < 0 || idx >= this.total) return;
    this.isLocked = true;
    this.ui.mask.classList.add("doomer-blur-active");
    this.index = idx;
    
    if (idx > 0) this.updateScrollStats();
    this.checkBookmarkState();
    this.video.currentTime = this.index * this.config.duration;
    
    try {
      await Promise.race([
        new Promise((r) => this.video.addEventListener("seeked", r, { once: true })),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    } catch(e) {}
    
    this.ui.mask.classList.remove("doomer-blur-active");
    this.updateCounter();
    setTimeout(() => (this.isLocked = false), 500);
  }

  seekTo(time) {
    this.video.currentTime = time;
    this.index = Math.floor(time / this.config.duration);
    this.checkBookmarkState();
    this.updateCounter();
  }

  updateCounter() {
    if(this.ui.count) this.ui.count.innerText = `${this.index + 1} / ${this.total}`;
  }

  // --- SHUTDOWN ---
  shutdown() {
    this.cleanupBrainrot();
    this.active = false;
    this.loopMode = false;
    
    if(this.rafId) cancelAnimationFrame(this.rafId);
    if(this.statTimer) clearInterval(this.statTimer);
    
    this.heartbeat();

    if (this.placeholder && this.placeholder.parentNode) {
      this.placeholder.parentNode.insertBefore(this.video, this.placeholder);
      this.placeholder.remove();
    }

    this.updateFabState();

    this.video.classList.remove("doomer-video", "doomer-fit-cover", "doomer-fit-contain", "doomer-noir");
    
    if (this.savedProps.style) this.video.setAttribute("style", this.savedProps.style);
    else this.video.removeAttribute("style");
    
    if (this.savedProps.width) this.video.setAttribute("width", this.savedProps.width);
    if (this.savedProps.height) this.video.setAttribute("height", this.savedProps.height);
    
    this.video.controls = this.savedProps.controls;
    this.video.playbackRate = 1.0;
    this.video.muted = this.savedProps.muted;

    if(this.ui.root) this.ui.root.remove();

    window.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("keydown", this.onKey, { capture: true });
    // Remove listeners used by previous zen logic if they persist in cache
    window.removeEventListener("mousemove", this.wakeZen, { capture: true });
    window.removeEventListener("click", this.wakeZen, { capture: true });
    window.removeEventListener("keydown", this.wakeZen, { capture: true });
    
    this.video.removeEventListener("durationchange", this.handleVideoChange);
    this.video.removeEventListener("loadeddata", this.handleVideoChange);
    chrome.storage.onChanged.removeListener(this.onStorage);
  }
}

const engine = new DoomerEngine();

chrome.runtime.onMessage.addListener((req, s, res) => {
  if (req.action === "toggle") {
    engine.toggle().then((stat) => res({ stat }));
    return true;
  }
  if (req.action === "seek" && req.time !== undefined) {
    engine.seekTo(req.time);
    return true;
  }
  if (req.action === "updateFab") {
    engine.initFab();
    return true;
  }
});