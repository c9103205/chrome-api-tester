<div align="center">

<img src="icons/128.png" alt="API Tester logo" width="96" height="96">

# API Tester

**內建在 Chrome 裡的輕量版 Postman。**
從 DevTools、右鍵選單或快捷鍵抓下任何請求，修改後一鍵重送。

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![Chrome 116+](https://img.shields.io/badge/Chrome-116%2B-34A853?logo=googlechrome&logoColor=white)](#安裝)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](#專案結構)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[English](README.md) · **繁體中文**

</div>

---

## 目錄

- [為什麼做這個？](#為什麼做這個)
- [功能特色](#功能特色)
- [安裝](#安裝)
- [使用方式](#使用方式)
- [快捷鍵](#快捷鍵)
- [支援的匯入格式](#支援的匯入格式)
- [權限說明](#權限說明)
- [隱私](#隱私)
- [運作原理](#運作原理)
- [專案結構](#專案結構)
- [參與貢獻](#參與貢獻)
- [授權](#授權)

## 為什麼做這個？

除錯 API 時，通常要先從 DevTools 複製請求、貼到另一個應用程式、手動補 Headers，還得祈禱 Cookie 有跟著過去。API Tester 把這些步驟都省掉：它直接跑在**你正在除錯的瀏覽器裡**，可以直接讀取網頁發出的請求，也能送出一般網頁不允許設定的標頭，例如 `Cookie`、`Origin`、`Referer`、`User-Agent`。

不用註冊帳號、不同步雲端、不用建置，也沒有任何第三方套件。

## 功能特色

| | |
|---|---|
| 🧭 **三種開啟方式** | 獨立分頁（工具列圖示）、**Chrome 側邊欄**（右鍵選單／快捷鍵），或是 **DevTools（F12）裡的「API Tester」分頁**。 |
| 📡 **即時擷取請求** | 側邊欄會列出目前分頁的 Fetch／XHR 請求，切換分頁時清單也會跟著切換；DevTools 分頁則顯示完整的網路紀錄（HAR）。 |
| 📋 **一鍵匯入** | 貼上 cURL、`fetch()`、原始 HTTP 請求或網址，自動帶入 Method、URL、Query 參數、Headers 和 Body。 |
| 🛡️ **解鎖受限標頭** | `Cookie`、`Origin`、`Referer`、`User-Agent`、`Sec-*` 等標頭透過 `declarativeNetRequest` session rule 設定，而且**只套用在本擴充功能自己發出的請求**。 |
| 🧾 **完整的請求編輯器** | 支援常用 HTTP Method；Params 與 Headers 的 key/value 編輯器（可切換批次編輯）；Body 支援 raw（JSON／XML／HTML／JavaScript／Text）、`x-www-form-urlencoded`，以及可上傳檔案的 `multipart/form-data`。 |
| 🔍 **回應檢視** | 狀態碼、耗時、大小與回應標頭；JSON 自動美化並上色；Raw 原始內容；HTML（沙箱）與圖片預覽。 |
| 🔁 **匯出與歷史紀錄** | 可把任何請求複製成 cURL 指令；保留最近 100 筆歷史紀錄，草稿自動儲存。 |
| ⚙️ **設定** | 可調整逾時秒數，以及是否自動跟隨 3xx 重新導向。 |

## 安裝

> 需要 **Google Chrome 116 以上**（或其他支援側邊欄的 Chromium 瀏覽器，例如 Edge）。

1. 下載這個專案：點 **Code → Download ZIP** 後解壓縮，或執行：
   ```bash
   git clone https://github.com/c9103205/chrome-api-tester.git
   ```
2. 在 Chrome 開啟 `chrome://extensions`。
3. 打開右上角的 **開發人員模式**。
4. 點 **載入未封裝項目**，選擇 `chrome-api-tester` 資料夾。
5. （選用）從工具列的拼圖選單把 **API Tester** 釘選到工具列。

更新時，拉取最新版本後，在擴充功能卡片上按 **⟳ 重新載入** 即可。

## 使用方式

### 1. 側邊欄：邊瀏覽邊測試

在網頁任意處按右鍵，選 **在側邊欄開啟 API Tester**（在工具列圖示上按右鍵也有）。請求清單會即時列出目前分頁發出的 Fetch／XHR 請求，點一筆就會帶入編輯器，修改後按 **送出**。

### 2. 從 DevTools 透過剪貼簿帶入

1. 在 DevTools →「Network（網路）」裡對請求按右鍵 → **Copy → Copy as cURL**。
2. 按 <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>Y</kbd>（macOS）／ <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Y</kbd>（Windows／Linux），或按右鍵 → **從剪貼簿帶入 cURL**。
3. 側邊欄會打開，並自動帶入剛才複製的請求。

### 3. DevTools 分頁

按 <kbd>F12</kbd> 開啟 DevTools，切到 **API Tester** 分頁。左側會列出 DevTools 開啟期間擷取到的所有網路請求，點任何一筆即可帶入。

### 4. 獨立分頁

點工具列圖示，就會用獨立分頁開啟 API Tester，適合處理比較大的 Body 和回應。在頁面上任何地方直接貼上 cURL／`fetch()` 也會自動匯入。

## 快捷鍵

| 功能 | macOS | Windows／Linux |
|---|---|---|
| 從剪貼簿帶入 cURL 並開啟側邊欄 | <kbd>⌘</kbd> <kbd>⇧</kbd> <kbd>Y</kbd> | <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Y</kbd> |
| 送出請求 | <kbd>⌘</kbd> <kbd>Enter</kbd> | <kbd>Ctrl</kbd> <kbd>Enter</kbd> |

可以到 `chrome://extensions/shortcuts` 修改快捷鍵。

## 支援的匯入格式

| 格式 | 範例 |
|---|---|
| cURL（bash，含 `$'…'` 引號寫法，以及 `curl.exe`） | `curl 'https://api.example.com/users' -H 'Authorization: Bearer …'` |
| JavaScript `fetch()` | `fetch("https://api.example.com/users", { method: "POST", body: "…" })` |
| 原始 HTTP 請求 | `POST /users HTTP/1.1`<br>`Host: api.example.com` |
| 網址 | `https://api.example.com/users?page=2` |

## 權限說明

API Tester 只要求必要的權限，各項用途如下：

| 權限 | 用途 |
|---|---|
| `sidePanel` | 在 Chrome 側邊欄顯示測試工具。 |
| `webRequest` + `<all_urls>` | 記錄目前分頁的 Fetch／XHR 請求，供側邊欄的請求清單使用；並允許對你指定的任何 API 發送請求。 |
| `declarativeNetRequestWithHostAccess` | 為**本擴充功能發出的請求**設定瀏覽器限制的標頭（`Cookie`、`Origin` 等）。規則只存在於當次 session，每次請求結束後就移除。 |
| `contextMenus` | 加入右鍵選單項目。 |
| `clipboardRead`／`clipboardWrite`／`offscreen` | 透過隱藏的 offscreen 頁面讀取剪貼簿中的 cURL，以及把請求複製成 cURL。 |
| `storage` | 在 service worker 重啟後保留已擷取的請求清單，並把指令傳給側邊欄。 |

## 隱私

- 除了你主動送出的請求之外，**不會有任何資料離開你的電腦**。
- 沒有分析、追蹤或遠端程式碼，也不需要帳號。
- 擷取到的請求存在 session storage，分頁或瀏覽器關閉後就會清除。
- 歷史紀錄、草稿和設定存在擴充功能自己的 `localStorage`，只保存在你的裝置上。

> ⚠️ 擷取到的請求和歷史紀錄可能含有 Token 或 Cookie，匯出的 cURL 指令請小心保管。

## 運作原理

```text
 ┌──────────────┐  webRequest   ┌──────────────────────┐   runtime messages   ┌──────────────────────┐
 │  網頁        │ ────────────▶ │  background.js       │ ◀──────────────────▶ │  tester.html         │
 │ (Fetch/XHR)  │               │  (service worker)    │                      │  側邊欄／分頁／      │
 └──────────────┘               │  • 依分頁擷取請求    │                      │  DevTools 分頁       │
                                │  • sender.js：fetch  │                      └──────────────────────┘
                                │  • DNR 標頭規則      │
                                │  • offscreen ⇢ 剪貼簿│
                                └──────────────────────┘
```

- **送出請求：** 介面把請求交給背景 service worker 執行 `fetch`。受限的標頭由暫時的 `declarativeNetRequest` session rule 加上，這條規則只會比對本擴充功能自己的請求；如果你沒有自訂 `Origin`，會移除瀏覽器自動加上的 `chrome-extension://` Origin。
- **擷取請求：** 用 `webRequest` 記錄每個分頁最近 100 筆 Fetch／XHR 請求的 Method、URL、Headers 和 Body（最多 200 KB）。
- **剪貼簿：** service worker 無法存取剪貼簿，所以在需要時由隱藏的 offscreen 頁面代為讀取。

## 專案結構

```text
chrome-api-tester/
├── manifest.json     # 擴充功能設定檔（MV3）
├── background.js     # Service worker：右鍵選單、快捷鍵、側邊欄、請求擷取、訊息處理
├── sender.js         # 實際發送 HTTP 請求；透過 declarativeNetRequest 設定受限標頭
├── tester.html       # 測試工具介面（分頁、側邊欄、DevTools 共用）
├── tester.js         # 編輯器、匯入解析、回應檢視、歷史紀錄、匯出 cURL
├── netlist.js        # 請求清單（DevTools HAR 或背景擷取）
├── devtools.html/js  # 註冊 DevTools 裡的「API Tester」分頁
├── offscreen.html/js # 用來讀取剪貼簿的隱藏頁面
└── icons/            # 圖示（16／48／128）
```

純 JavaScript、HTML、CSS：沒有框架、沒有打包工具，也不需要 `npm install`。

## 參與貢獻

歡迎提出 Issue 和 Pull Request！

1. Fork 這個專案並建立分支：`git checkout -b feature/my-change`
2. 用「載入未封裝項目」載入資料夾，開始修改。
3. 在 `chrome://extensions` 重新載入擴充功能來測試。
4. 用清楚的訊息 commit，並開 Pull Request，說明**改了什麼**以及**為什麼改**。

回報問題時，請附上 Chrome 版本、重現步驟，以及（可以的話）出錯的請求內容，記得先移除 Token 等敏感資料。

## 授權

本專案以 [MIT License](LICENSE) 授權釋出。
