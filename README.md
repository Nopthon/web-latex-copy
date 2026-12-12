<div align="center">
  <img src="icons/icon.svg" alt="TeXpeel" width="128" height="128" />
  <h1>TeXpeel</h1>
  <p>
    Copy LaTeX from web formulas, keep math intact when selecting text, and edit in place.<br />
    从网页文本中提取 LaTeX 源码，划选复制时保留公式源码，并支持页面内临时编辑与重渲染。
  </p>
  <p>
    <a href="https://microsoftedge.microsoft.com/addons/detail/texpeel/elmdojohhkdpgaccfpmdmneiocehmjfo"><img src="https://img.shields.io/badge/Edge%20Add--ons-Install-0078D7?style=flat-square&logo=microsoftedge&logoColor=white" alt="Edge Add-ons" /></a>
    <a href="https://addons.mozilla.org/firefox/addon/texpeel/"><img src="https://img.shields.io/badge/Firefox%20Add--ons-Install-FF7139?style=flat-square&logo=firefox&logoColor=white" alt="Firefox Add-ons" /></a>
    <a href="https://github.com/Nopthon/TeXpeel/releases"><img src="https://img.shields.io/github/v/release/Nopthon/TeXpeel?style=flat-square&color=111B2E" alt="Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/Nopthon/TeXpeel?style=flat-square&color=425065" alt="License" /></a>
  </p>
  <p>
    <a href="#english">English</a> · <a href="#中文">中文</a> · <a href="https://github.com/Nopthon/TeXpeel/releases">Releases</a> · <a href="PRIVACY.md">Privacy</a>
  </p>
</div>

<p align="center">
  <img src="assets/demo.webp" alt="TeXpeel Demo" width="100%" />
</p>

---

## English

### Features

- **One-click LaTeX extraction** — Left-click any rendered formula to copy its raw LaTeX source, or `Alt` + Left-click to include `$...$` / `$$...$$` delimiters. Dragging to select text never triggers accidental copies.
- **Math-safe text selection** — Select passages containing both text and formulas and press `Ctrl/⌘+C`. Formulas are preserved as `$...$` / `$$...$$` instead of garbled glyphs, alongside headings, emphasis, links, lists, quotes, code blocks, and tables as Markdown. Selections without formulas fall back directly to native copy.
- **In-place inspection & live editing** — Right-click a formula (or long-press on touch) to open a draggable, tethered floating editor. Multiple editors can stay open at once, edits hold against SPA re-renders, and **Restore** reverts to the page's original formula at any time.
- **Broad recovery & local-only privacy** — Extracts LaTeX from DOM annotations, MathJax instances, framework props, and page payloads. Runs 100% locally with zero telemetry or network requests ([Privacy Policy](PRIVACY.md)).

### Usage

| Action | How |
| :--- | :--- |
| **Copy raw LaTeX** | Left-click a formula |
| **Copy with `$...$` / `$$...$$`** | `Alt` + Left-click a formula |
| **Copy text & formulas as Markdown** | Select across text and formulas, then press `Ctrl/⌘+C` |
| **Inspect or edit in place** | Right-click a formula, or long-press on touch |
| **Open native browser menu** | Right-click inside a text selection, or hold `Shift` + Right-click |

Inside the floating editor:
- **KaTeX** live-previews changes as you type (using the page's KaTeX or the bundled offline KaTeX fallback).
- **MathJax (v2–v4)** applies edits on **Render** or `Ctrl/⌘+Enter` when the page exposes MathJax.
- **Read-only formulas** (such as static MathML or SVG math without an active renderer) open cleanly for inspecting and copying source.
- Drag the panel header or footer to reposition it; click **Copy** to copy the current source, **Restore** to revert to the original formula, or press `Esc` to close.

### Compatibility

- **Math engines & formats**: KaTeX, MathJax v2–v4 (CHTML & SVG), Wikipedia math, MathML (`<annotation>`), `[data-latex]` / `[data-tex]`, common SVG math, and SPA/framework-rendered formulas (including Shadow DOM and local `file://` pages).
- **Appearance**: Automatically matches the page's light or dark background.
- **Browsers**: Chromium 111+ (Chrome, Edge, Brave, etc.) and Firefox 140+.

### Install

- **Microsoft Edge**: Install from [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/texpeel/elmdojohhkdpgaccfpmdmneiocehmjfo).
- **Firefox**: Install from [Firefox Add-ons (AMO)](https://addons.mozilla.org/firefox/addon/texpeel/).
- **Manual / Chromium**: Download the latest `.zip` or `.xpi` from [GitHub Releases](https://github.com/Nopthon/TeXpeel/releases).

---

## 中文

### 功能特性

- **单击提取 LaTeX 源码** — 左键单击网页上的公式即可复制裸 LaTeX 源码，`Alt` + 左键单击可附带 `$...$` / `$$...$$` 分隔符；划选拖动不会误触单击复制。
- **划选文本保护公式** — 框选包含文字与公式的段落后按 `Ctrl/⌘+C`，公式会保留为 `$...$` / `$$...$$` 源码而不是渲染后的乱码，同时保留标题、加粗/斜体、链接、列表、引用、代码块与表格的 Markdown 格式；不含公式的选区保持浏览器原生复制。
- **页面内临时编辑与重渲染** — 右键单击公式（触控设备长按）打开可拖拽、带连线指示的悬浮编辑器，支持同时打开多个编辑器、在 SPA 重渲染下保持修改，并可随时一键 **Restore** 还原原始公式。
- **广泛恢复与纯本地运行** — 支持从 DOM 标注、MathJax 实例、前端框架属性及页面数据中恢复公式源码；完全本地运行，无任何统计或网络请求（详见[隐私政策](PRIVACY.md)）。

### 使用方式

| 功能 | 操作 |
| :--- | :--- |
| **复制裸 LaTeX 源码** | 左键单击公式 |
| **复制带 `$...$` / `$$...$$` 源码** | `Alt` + 左键单击公式 |
| **划选文本与公式复制为 Markdown** | 框选包含公式的文本后按 `Ctrl/⌘+C` |
| **查看或页面内临时编辑公式** | 右键单击公式，触控设备长按 |
| **打开浏览器原生右键菜单** | 在已划选文本上右键，或按住 `Shift` 右键 |

在悬浮编辑器中：
- **KaTeX** 输入时实时预览（自动使用页面 KaTeX 或内置离线 KaTeX 渲染）。
- **MathJax（v2–v4）** 在页面暴露 MathJax 实例时，修改后点击 **Render** 或按 `Ctrl/⌘+Enter` 重渲染生效。
- **静态公式**（如无活跃渲染器的 MathML、维基百科或 SVG 公式）支持打开查看与复制源码。
- 可拖动浮窗标题栏或底栏调整位置；随时点击 **Copy** 复制当前源码、**Restore** 恢复原始公式，或按 `Esc` 关闭。

### 兼容性

- **公式类型**：KaTeX、MathJax v2–v4（CHTML 与 SVG）、维基百科公式、MathML（`<annotation>`）、`[data-latex]` / `[data-tex]`、常见 SVG 公式，以及 React 等 SPA/Shadow DOM 与本地 `file://` 页面中的公式。
- **外观适配**：自动识别并适配网页的浅色或深色背景。
- **浏览器**：Chromium 111+（Chrome、Edge、Brave 等）与 Firefox 140+。

### 安装

- **Microsoft Edge**：前往 [Microsoft Edge 加载项商店](https://microsoftedge.microsoft.com/addons/detail/texpeel/elmdojohhkdpgaccfpmdmneiocehmjfo) 直接安装。
- **Firefox**：前往 [Firefox 附加组件商店 (AMO)](https://addons.mozilla.org/firefox/addon/texpeel/) 直接安装。
- **手动安装（Chrome / 未签名包）**：前往 [GitHub Releases](https://github.com/Nopthon/TeXpeel/releases) 下载最新 `.zip` 或 `.xpi` 打包文件。

---

## License

[MIT](LICENSE)

## Contributing?

It's just another AI-slop project, so use your AI agent to improve it as well (yep).

这只是又一个 AI-slop 项目，所以你也可以直接让你的 AI 助手去改进它。
