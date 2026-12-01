# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.2.0] - 2026-12-01

### Added
- Chrome **side panel** mode, opened from the right-click menu, the toolbar icon's context menu, or `⌘/Ctrl + Shift + Y`.
- The side panel's request list follows the active tab of its window.
- Works on pages where scripts cannot be injected (e.g. `chrome://` pages).

### Removed
- The floating mini panel injected into web pages (replaced by the side panel).
- `scripting` permission and `web_accessible_resources`, no longer needed.

## [1.1.0]

### Added
- Floating mini panel with per-tab Fetch/XHR capture.
- Import cURL from the clipboard via right-click menu or keyboard shortcut.

## [1.0.0]

### Added
- Initial release: full-tab tester and DevTools panel, cURL / fetch / raw HTTP import, restricted-header support, response viewer, history, cURL export.
