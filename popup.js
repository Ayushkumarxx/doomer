const btn = document.getElementById('btn');
const chips = document.querySelectorAll('.chip');
const zen = document.getElementById('zen');
const noir = document.getElementById('noir');
const fab = document.getElementById('fab');
const shadow = document.getElementById('shadow');
const shadowType = document.getElementById('shadowType');
const widthSlider = document.getElementById('width');
const rotRandom = document.getElementById('rotRandom');
const gamify = document.getElementById('gamify');
const resetBtn = document.getElementById('reset-visuals');
const err = document.getElementById('err');
const bmList = document.getElementById('bmList');
const shareStats = document.getElementById('shareStats');

// Stats Elements
const sToday = document.getElementById('s-today');
const sLife = document.getElementById('s-life');
const sTime = document.getElementById('s-time');
const sSess = document.getElementById('s-sess');

let currentUrl = "";

// Initialize Popup
(async function init() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if(tabs[0] && tabs[0].url) { 
    currentUrl = tabs[0].url.split(/[#&?]?t=/)[0]; 
    loadBookmarks(); 
  }
  
  // Sync Button State immediately with Content Script
  if (tabs[0] && tabs[0].id) {
    chrome.tabs.sendMessage(tabs[0].id, { action: "getState" }, (res) => {
        if (!chrome.runtime.lastError && res && res.active) {
            btn.textContent = "Deactivate"; 
            btn.classList.add("active"); 
        }
    });
  }

  // Load Settings from Storage
  chrome.storage.local.get([
    'r_dur', 'r_zen', 'r_shadow', 'r_shadowType', 'r_noir', 'r_fab', 
    'r_stats', 'r_width', 'r_rotRandom', 'r_gamify'
  ], (d) => {
    // UI Settings
    updateChips(d.r_dur || "30");
    zen.checked = d.r_zen || false;
    noir.checked = d.r_noir || false;
    fab.checked = d.r_fab !== false;
    shadow.value = d.r_shadow !== undefined ? d.r_shadow : 1.0;
    shadowType.checked = d.r_shadowType === "dynamic";
    widthSlider.value = d.r_width !== undefined ? d.r_width : 500;
    rotRandom.checked = d.r_rotRandom || true;
    gamify.checked = d.r_gamify || false;
    
    // Stats Display
    const stats = d.r_stats || { today: "", todayCount: 0, lifeCount: 0, timeWatched: 0, sessions: 0 };
    if(stats.today !== new Date().toLocaleDateString()) { stats.todayCount = 0; }
    
    sToday.innerText = stats.todayCount;
    sLife.innerText = stats.lifeCount;
    sTime.innerText = Math.floor(stats.timeWatched || 0) + "m";
    sSess.innerText = stats.sessions || 0;
  });
})();

// Copy Stats to Clipboard
shareStats.onclick = async () => {
  const d = await chrome.storage.local.get({ r_stats: { todayCount:0, timeWatched:0, sessions:0 } });
  const text = `Doomer Stats\nScrolls: ${d.r_stats.todayCount}\nTime: ${Math.floor(d.r_stats.timeWatched)}m\nSessions: ${d.r_stats.sessions}`;
  navigator.clipboard.writeText(text);
  shareStats.style.color = "#fff";
  setTimeout(() => shareStats.style.color = "#888", 500);
};

// Reset Visual Settings
resetBtn.onclick = () => {
    shadow.value = 1.0;
    shadowType.checked = false;
    widthSlider.value = 500;
    
    chrome.storage.local.set({ 
        r_shadow: 1.0, 
        r_shadowType: 'static', 
        r_width: 500,
        r_reset: true // Signal to content script
    });
};

// Duration Chips Logic
chips.forEach(c => c.onclick = () => {
  const val = c.dataset.val;
  updateChips(val);
  chrome.storage.local.set({ r_dur: val });
});

function updateChips(val) {
  chips.forEach(c => c.classList.remove('selected'));
  document.querySelector(`.chip[data-val="${val}"]`)?.classList.add('selected');
}

// Event Listeners (Immediate Storage Update)
zen.onchange = () => chrome.storage.local.set({ r_zen: zen.checked });
noir.onchange = () => chrome.storage.local.set({ r_noir: noir.checked });
shadow.oninput = () => chrome.storage.local.set({ r_shadow: shadow.value });
shadowType.onchange = () => chrome.storage.local.set({ r_shadowType: shadowType.checked ? 'dynamic' : 'static' });
widthSlider.oninput = () => chrome.storage.local.set({ r_width: widthSlider.value });
rotRandom.onchange = () => chrome.storage.local.set({ r_rotRandom: rotRandom.checked });
gamify.onchange = () => chrome.storage.local.set({ r_gamify: gamify.checked });

fab.onchange = () => {
  chrome.storage.local.set({ r_fab: fab.checked });
  sendMessage({ action: "updateFab" });
};

btn.onclick = () => sendMessage({ action: "toggle" });

// Message Sender
function sendMessage(msg) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    
    chrome.tabs.sendMessage(tabs[0].id, msg, (res) => {
      // Error Handling
      if (chrome.runtime.lastError) {
        if(msg.action === "toggle") {
           err.textContent = "Refresh page to init."; 
           err.style.display = 'block';
        }
        return;
      }
      // UI Update based on response
      if (res && res.stat === "ON") {
          btn.textContent = "Deactivate"; 
          btn.classList.add("active");
      }
      else if (res && res.stat === "OFF") {
          btn.textContent = "Activate";
          btn.classList.remove("active");
      }
    });
  });
}

// Bookmark Loader
async function loadBookmarks() {
  const data = await chrome.storage.local.get({ r_bookmarks: [] });
  const pageBms = data.r_bookmarks.filter(b => b.url === currentUrl);
  pageBms.sort((a,b) => b.date - a.date);

  bmList.innerHTML = "";
  if (pageBms.length === 0) { 
    bmList.innerHTML = `<div class="bm-empty">No bookmarks</div>`; 
    return; 
  }

  const svgTrash = `<svg viewBox="0 0 24 24"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;

  pageBms.forEach((bm) => {
    const div = document.createElement('div');
    div.className = 'bm-item';
    div.innerHTML = `<div class="bm-info">Timestamp: ${formatTime(bm.time)}</div><div class="bm-del">${svgTrash}</div>`;
    
    // Seek on click
    div.onclick = (e) => {
      if(e.target.closest('.bm-del')) return;
      sendMessage({action: "seek", time: bm.time});
    };
    
    // Delete
    div.querySelector('.bm-del').onclick = async () => {
      const all = (await chrome.storage.local.get({ r_bookmarks: [] })).r_bookmarks;
      const newAll = all.filter(b => b.date !== bm.date);
      await chrome.storage.local.set({ r_bookmarks: newAll });
      loadBookmarks();
    };
    
    bmList.appendChild(div);
  });
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}