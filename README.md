<div align="center">

<img src="icons/128.png" alt="API Tester logo" width="96" height="96">

# API Tester

**A lightweight, Postman-style API client that lives inside Chrome.**
Grab any request from DevTools, the right-click menu, or a keyboard shortcut — tweak it — and resend it in one click.

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![Chrome 116+](https://img.shields.io/badge/Chrome-116%2B-34A853?logo=googlechrome&logoColor=white)](#installation)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](#project-structure)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**English** · [繁體中文](README.zh-TW.md)

</div>

---

## Table of Contents

- [Why API Tester?](#why-api-tester)
- [Features](#features)
- [Installation](#installation)
- [Usage](#usage)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Supported Import Formats](#supported-import-formats)
- [Permissions](#permissions)
- [Privacy](#privacy)
- [How It Works](#how-it-works)
- [Project Structure](#project-structure)
- [Contributing](#contributing)
- [License](#license)

## Why API Tester?

Debugging an API usually means copying a request out of DevTools, pasting it into a separate app, fixing up headers, and hoping the cookies came along. API Tester removes those steps: it runs **inside the browser you are already debugging in**, reads requests straight from the page, and can send headers that a normal web page is not allowed to set — such as `Cookie`, `Origin`, `Referer` and `User-Agent`.

No account, no sync, no build step, no third-party dependencies.

## Features

| | |
|---|---|
| 🧭 **Three ways to open it** | A full tab (toolbar icon), a **Chrome side panel** (right-click menu / shortcut), or an **"API Tester" panel inside DevTools (F12)**. |
| 📡 **Live request capture** | The side panel lists the Fetch/XHR requests of the tab you are viewing and follows you as you switch tabs. The DevTools panel shows the full network log (HAR). |
| 📋 **One-click import** | Paste a cURL command, a `fetch()` call, a raw HTTP request, or a plain URL — method, URL, query params, headers and body are filled in automatically. |
| 🛡️ **Forbidden headers unlocked** | `Cookie`, `Origin`, `Referer`, `User-Agent`, `Sec-*` and others are applied through `declarativeNetRequest` session rules, scoped **only** to requests sent by this extension. |
| 🧾 **Full request editor** | All common HTTP methods, a key/value editor for params and headers (with bulk-edit mode), and request bodies as raw (JSON / XML / HTML / JavaScript / Text), `x-www-form-urlencoded`, or `multipart/form-data` with file upload. |
| 🔍 **Response viewer** | Status, timing, size and headers; JSON pretty-printing with syntax highlighting; Raw view; sandboxed HTML preview and image preview. |
| 🔁 **Export & history** | Copy any request back out as a cURL command. The last 100 requests are kept in local history; drafts are autosaved. |
| ⚙️ **Settings** | Configurable timeout and redirect handling (follow or stop on 3xx). |

## Installation

> ℹ️ The user interface is currently in Traditional Chinese. English labels are shown next to the Chinese ones in this guide.

> Requires **Google Chrome 116 or later** (or another Chromium-based browser with Side Panel support, such as Edge).

1. Download this repository — **Code → Download ZIP** and unzip it, or:
   ```bash
   git clone https://github.com/c9103205/chrome-api-tester.git
   ```
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top-right corner).
4. Click **Load unpacked** and select the `chrome-api-tester` folder.
5. *(Optional)* Pin **API Tester** to the toolbar from the puzzle-piece menu.

To update, pull the latest changes and click the **⟳ Reload** button on the extension card.

## Usage

### 1. Side panel — test while you browse

Right-click anywhere on a page and choose **在側邊欄開啟 API Tester** (*Open API Tester in side panel*; also available by right-clicking the toolbar icon). The request list shows every Fetch/XHR request made by the current tab, updating in real time. Click one to load it into the editor, change what you need, and press **送出** (*Send*).

### 2. Import from DevTools via the clipboard

1. In DevTools → **Network**, right-click a request → **Copy → Copy as cURL**.
2. Press <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>Y</kbd> (macOS) / <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Y</kbd> (Windows/Linux), or right-click → **從剪貼簿帶入 cURL** (*Import cURL from clipboard*).
3. The side panel opens with the request already filled in.

### 3. DevTools panel

Open DevTools (<kbd>F12</kbd>) and switch to the **API Tester** tab. The left column lists all network requests captured while DevTools is open; click any of them to load it.

### 4. Full-page tab

Click the toolbar icon to open API Tester in its own tab, with the most room for large request bodies and responses. You can also paste a cURL / `fetch()` command anywhere on the page to import it.

## Keyboard Shortcuts

| Action | macOS | Windows / Linux |
|---|---|---|
| Import cURL from clipboard & open side panel | <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>Y</kbd> | <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Y</kbd> |
| Send request | <kbd>⌘</kbd> <kbd>Enter</kbd> | <kbd>Ctrl</kbd> <kbd>Enter</kbd> |

Shortcuts can be changed at `chrome://extensions/shortcuts`.

## Supported Import Formats

| Format | Example |
|---|---|
| cURL (bash, including `$'…'` quoting, and `curl.exe`) | `curl 'https://api.example.com/users' -H 'Authorization: Bearer …'` |
| JavaScript `fetch()` | `fetch("https://api.example.com/users", { method: "POST", body: "…" })` |
| Raw HTTP request | `POST /users HTTP/1.1`<br>`Host: api.example.com` |
| Plain URL | `https://api.example.com/users?page=2` |

## Permissions

API Tester asks only for what it needs. Here is why each permission is used:

| Permission | Purpose |
|---|---|
| `sidePanel` | Show the tester in Chrome's side panel. |
| `webRequest` + `<all_urls>` | Record the current tab's Fetch/XHR requests for the side-panel request list, and send requests to any API you choose. |
| `declarativeNetRequestWithHostAccess` | Set browser-restricted headers (`Cookie`, `Origin`, …) on requests **sent by this extension only**. Rules are session-scoped and removed after each request. |
| `contextMenus` | Add the right-click menu entries. |
| `clipboardRead` / `clipboardWrite` / `offscreen` | Read a copied cURL command from the clipboard (via a hidden offscreen document) and copy requests out as cURL. |
| `storage` | Keep the captured request list across service-worker restarts and pass commands to the side panel. |

## Privacy

- **Nothing leaves your machine** except the requests you explicitly send.
- No analytics, no telemetry, no remote code, no account.
- Captured requests are held in session storage and discarded when the tab or browser closes.
- Request history, drafts and settings are stored in the extension's own `localStorage` on your device.

> ⚠️ Captured requests and history may contain tokens or cookies. Treat exported cURL commands as sensitive.

## How It Works

```text
 ┌──────────────┐  webRequest   ┌──────────────────────┐   runtime messages   ┌──────────────────────┐
 │  Web page    │ ────────────▶ │  background.js       │ ◀──────────────────▶ │  tester.html         │
 │ (Fetch/XHR)  │               │  (service worker)    │                      │  side panel / tab /  │
 └──────────────┘               │  • per-tab capture   │                      │  DevTools panel      │
                                │  • sender.js: fetch  │                      └──────────────────────┘
                                │  • DNR header rules  │
                                │  • offscreen ⇢ clip  │
                                └──────────────────────┘
```

- **Sending:** the UI posts the request to the background service worker, which performs the `fetch` there. Restricted headers are injected by a temporary `declarativeNetRequest` session rule that matches only this extension's own requests; the extension's `chrome-extension://` `Origin` is stripped unless you set one yourself.
- **Capturing:** `webRequest` listeners record method, URL, headers and body (up to 200 KB) of the last 100 Fetch/XHR requests per tab.
- **Clipboard:** service workers cannot touch the clipboard, so a hidden offscreen document reads it on demand.

## Project Structure

```text
chrome-api-tester/
├── manifest.json     # Extension manifest (MV3)
├── background.js     # Service worker: menus, shortcuts, side panel, request capture, messaging
├── sender.js         # Performs HTTP requests; applies restricted headers via declarativeNetRequest
├── tester.html       # The tester UI (shared by tab, side panel and DevTools panel)
├── tester.js         # Editor, import parsers, response viewer, history, cURL export
├── netlist.js        # Request list (DevTools HAR or background capture)
├── devtools.html/js  # Registers the "API Tester" DevTools panel
├── offscreen.html/js # Hidden page used to read the clipboard
└── icons/            # Extension icons (16 / 48 / 128)
```

Plain JavaScript, HTML and CSS — no framework, no bundler, no `npm install`.

## Contributing

Issues and pull requests are welcome!

1. Fork the repository and create a branch: `git checkout -b feature/my-change`
2. Load the folder as an unpacked extension and make your changes.
3. Reload the extension on `chrome://extensions` to test them.
4. Commit with a clear message and open a pull request describing **what** changed and **why**.

When reporting a bug, please include your Chrome version, the steps to reproduce, and (if possible) the request that failed — with any tokens removed.

## License

Released under the [MIT License](LICENSE).
