# DOOMER v29 💀

**The final cinema engine.**

The modern web is absolutely cooked. You try to watch a tutorial or a movie, and you're bombarded with sidebar ads, toxic comments, and "recommended" trash trying to break your focus.

**Doomer** aggressively hijacks the video player from the DOM, rips it out of the page, and forces a void-black cinema environment. It turns linear video into a vertical scroll feed so you can actually lock in.

**No distractions. No bloat. Pure focus.** 🗿

---

## ⚡ Key Features

### 1. The Stage (Void Mode)
We nuke the website's CSS and isolate the `<video>` element. It’s centered on a pure `#000000` background with a dynamic shadow glow. It’s just you and the content.

### 2. Brainrot Mode 🧠
Attention span fried? We got you.
Click the **Brain** icon to split the viewport.
* **Top:** Your main video (Lecture/Movie).
* **Bottom:** Subway Surfers / Minecraft Parkour gameplay.
* **Sync:** Pauses when you pause. Plays when you play. Keeps your dopamine receptors occupied so you don't tab out.

### 3. Vertical Chunk Scrolling
Traditional seek bars are boring. Doomer splits long videos into **30, 45, or 60-second chunks**.
* **Scroll Down:** Go to the next chunk.
* **Scroll Up:** Go back.
* **Vibe:** Feels like scrolling TikTok, but you're actually watching a 3-hour documentary.

### 4. Zen Mode 🤫
For the true monks. When this is active:
* **Play Video:** The UI, dock, and cursor vanish **instantly**.
* **Pause Video:** The controls reappear.
* Zero on-screen clutter while the content is moving.

### 5. Noir Mode 🦅
Applies a high-contrast grayscale filter to the video engine. Pure aesthetic. Looks distinct.

---

## 🎮 Control Scheme

Mouse clicking is slow. Use the keyboard to maintain high APM.

| Key / Action | Result |
| :--- | :--- |
| **Scroll Wheel** | Navigate Timeline (Next/Prev Chunk) |
| **Arrow ↓** | Next Chunk (Bounce Animation) |
| **Arrow ↑** | Previous Chunk |
| **Arrow ← / →** | Precision Seek (±5s) |
| **K** | Play / Pause |
| **Hold Click** | **2x Speed** (Releases to 1x instantly) |
| **Esc** | **Nuke it.** (Exits engine, restores DOM) |

---

## 🛠️ The Dock

Located at the bottom right. Hover to reveal.

* 🧠 **Brainrot:** Toggle the split-screen stimulation.
* 🔁 **Loop:** Traps you in the current chunk. Great for analyzing a specific scene.
* 🔖 **Bookmark:** Saves the exact timestamp to the extension memory.
* 🔇 **Mute:** Kill the audio.
* 🔗 **Share:** Copies a URL with the timestamp to your clipboard.

---

## 📊 Stats Tracking

We track your grind locally (stored in `chrome.storage`):
* **Lifetime Scrolls:** How many chunks you've consumed.
* **Time Watched:** Total minutes locked in.
* **Sessions:** How many times you've activated the engine.

---

## 🚀 Installation (Dev Mode)

This isn't on the store. It's too powerful. Load it manually:

1.  **Download** this repository and unzip it.
2.  Open Chrome/Brave/Edge and navigate to `chrome://extensions`.
3.  Toggle **Developer Mode** (Top right corner switch).
4.  Click **Load Unpacked**.
5.  Select the folder containing `manifest.json`.
6.  Go to a site with a video (YouTube, Vimeo, etc.), pin the skull icon, and click **Activate**.

---

### ⚠️ Technical Notes

* **Performance:** The engine uses `requestAnimationFrame` and `will-change` CSS properties to ensure the overlay renders at 60FPS without lagging the video.
* **Zen Logic:** The UI hiding logic is event-driven. It doesn't use timers anymore. If the video plays, the UI is gone. Immediate response.

---

**Designed by Ayush.** 🗿🍷
*Code optimized. Bloat removed. We move.*