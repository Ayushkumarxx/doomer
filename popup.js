const btn = document.getElementById('btn');
const chips = document.querySelectorAll('.chip');
const crop = document.getElementById('crop');
const zen = document.getElementById('zen');
const noir = document.getElementById('noir');
const fab = document.getElementById('fab');
const shadow = document.getElementById('shadow');
const err = document.getElementById('err');
const bmList = document.getElementById('bmList');
const shareStats = document.getElementById('shareStats');

// Stats Elements
const sToday = document.getElementById('s-today');
const sLife = document.getElementById('s-life');
const sTime = document.getElementById('s-time');
const sSess = document.getElementById('s-sess');

let currentUrl = "";

// Initialize
(async function init() {
  // 1. Get Tab URL safely
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if(tabs[0] && tabs[0].url) {
    currentUrl = tabs[0].url.split(/[#&?]?t=/)[0];
    loadBookmarks();
  }

  // 2. Load Settings & Stats in one batch
  chrome.storage.local.get(['r_dur', 'r_crop', 'r_zen', 'r_shadow', 'r_noir', 'r_fab', 'r_stats'], (d) => {
    // UI Settings
    updateChips(d.r_dur || "30");
    crop.checked = d.r_crop || false;
    zen.checked = d.r_zen || false;
    noir.checked = d.r_noir || false;
    fab.checked = d.r_fab !== false;
    shadow.value = d.r_shadow !== undefined ? d.r_shadow : 1.0;
    
    // Stats Logic
    const stats = d.r_stats || { today: "", todayCount: 0, lifeCount: 0, timeWatched: 0, sessions: 0 };
    if(stats.today !== new Date().toLocaleDateString()) { stats.todayCount = 0; }
    
    sToday.innerText = stats.todayCount;
    sLife.innerText = stats.lifeCount;
    sTime.innerText = Math.floor(stats.timeWatched || 0) + "m";
    sSess.innerText = stats.sessions || 0;
  });
})();

// Share Stats
shareStats.onclick = async () => {
  const d = await chrome.storage.local.get({ r_stats: { todayCount:0, timeWatched:0, sessions:0 } });
  const text = `Doomer Stats\nScrolls: ${d.r_stats.todayCount}\nTime: ${Math.floor(d.r_stats.timeWatched)}m\nSessions: ${d.r_stats.sessions}`;
  navigator.clipboard.writeText(text);
  shareStats.style.color = "#fff";
  setTimeout(() => shareStats.style.color = "#888", 500);
};

// Duration Chips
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
crop.onchange = () => chrome.storage.local.set({ r_crop: crop.checked });
zen.onchange = () => chrome.storage.local.set({ r_zen: zen.checked });
noir.onchange = () => chrome.storage.local.set({ r_noir: noir.checked });
shadow.oninput = () => chrome.storage.local.set({ r_shadow: shadow.value });
fab.onchange = () => {
  chrome.storage.local.set({ r_fab: fab.checked });
  sendMessage({ action: "updateFab" });
};

btn.onclick = () => sendMessage({ action: "toggle" });

// Connection Handler
function sendMessage(msg) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    
    chrome.tabs.sendMessage(tabs[0].id, msg, (res) => {
      // Error Handling
      if (chrome.runtime.lastError) {
        if(msg.action === "toggle") {
           err.textContent = "Please refresh the page."; 
           err.style.display = 'block';
        }
        return;
      }
      
      // Update Button State
      if (res && res.stat === "ON") btn.textContent = "Deactivate"; 
      else if (res && res.stat === "OFF") btn.textContent = "Activate";
      else if (msg.action === "toggle") btn.textContent = "Activate";
    });
  });
}

// Bookmarks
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
    
    // Click to seek
    div.onclick = (e) => {
      if(e.target.closest('.bm-del')) return;
      sendMessage({action: "seek", time: bm.time});
    };
    
    // Delete handler
    div.querySelector('.bm-del').onclick = async () => {
      const all = (await chrome.storage.local.get({ r_bookmarks: [] })).r_bookmarks;
      // Filter out by exact date stamp (unique ID)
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