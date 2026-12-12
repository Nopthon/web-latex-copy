<div align="center">
  <img src="icons/icon.svg" alt="TeXpeel" width="128" height="128" />
  <h1>TeXpeel</h1>
  <p>
    Copy LaTeX from web formulas, keep math intact when selecting text, and edit in place.<br />
    从网页文本中提取 LaTeX 源码，划选复制时保留公式源码，并支持页面内临时编辑与重渲染。
  </p>
  <p>
    <a href="https://microsoftedge.microsoft.com/addons/detail/texpeel/elmdojohhkdpgaccfpmdmneiocehmjfo"><img src="https://img.shields.io/badge/Edge%20Add--ons-Install-0078D7?style=flat-square" alt="Edge Add-ons" /></a>
    <a href="https://addons.mozilla.org/firefox/addon/texpeel/"><img src="https://img.shields.io/badge/Firefox%20Add--ons-Install-FF7139?style=flat-square" alt="Firefox Add-ons" /></a>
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

### Install

- **Edge**: Install from [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/texpeel/elmdojohhkdpgaccfpmdmneiocehmjfo).
- **Firefox**: Install from [Firefox Add-ons (AMO)](https://addons.mozilla.org/firefox/addon/texpeel/).
- **Chrome / other Chromium browsers**: Download the `.zip` from [Releases](https://github.com/Nopthon/TeXpeel/releases), unzip it, open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked**.

### Usage

| Action | How |
| :--- | :--- |
| **Copy raw LaTeX** | Left-click a formula |
| **Copy with `$...$` / `$$...$$`** | `Alt` + Left-click a formula |
| **Copy text & formulas as Markdown** | Select across text and formulas, then press `Ctrl/⌘+C` |
| **Inspect or edit in place** | Right-click a formula (or long-press on touch) |
| **Open native context menu** | Right-click inside selected text, or hold `Shift` + Right-click |

- Dragging across a formula to select text does not trigger click-to-copy.
- Selections without formulas fall back to native browser copy. Selections containing formulas preserve headings, emphasis, links, lists, quotes, code blocks, and tables as Markdown.
- Inside the floating editor, **KaTeX**, **MathJax v3–v4** (including Wikipedia), and **native MathML** (such as arXiv HTML) update live as you type; **MathJax v2** updates on **Render** or `Ctrl/⌘+Enter`; and static SVG/image formulas open for viewing and copying. *(Note: runtime KaTeX macros passed to `window.katex` are captured automatically, while SSR-only custom macros such as `\newcommand` or niche LaTeX extension packages can be expanded or defined inline with `\def`.)*
- Floating editors can be dragged and opened side by side. Closing (`×` or `Esc`) keeps temporary edits on the page; **Restore** reverts to the original formula.

### Compatibility & Privacy

- **Math formats**: KaTeX, MathJax v2–v4 (CHTML & SVG), Wikipedia math, MathML (`<annotation>`), `[data-latex]` / `[data-tex]`, common SVG math, plus SPA, Shadow DOM, and local `file://` pages.
- **Appearance**: Automatically matches light and dark page backgrounds.
- **Browsers**: Chromium 111+ (Chrome, Edge, Brave, etc.) and Firefox 140+.
- **Privacy**: Runs strictly locally with no tracking, persistent storage, or network requests ([Privacy Policy](PRIVACY.md)).

---

## 中文

### 安装

- **Edge**：前往 [Microsoft Edge 加载项商店](https://microsoftedge.microsoft.com/addons/detail/texpeel/elmdojohhkdpgaccfpmdmneiocehmjfo) 直接安装。
- **Firefox**：前往 [Firefox 附加组件商店 (AMO)](https://addons.mozilla.org/firefox/addon/texpeel/) 直接安装。
- **Chrome / 其他 Chromium 浏览器**：从 [Releases](https://github.com/Nopthon/TeXpeel/releases) 下载 `.zip` 并解压，打开 `chrome://extensions`，开启**开发者模式**后点击**加载已解压的扩展程序**。

### 使用方式

| 操作 | 方式 |
| :--- | :--- |
| **复制裸 LaTeX 源码** | 左键单击公式 |
| **复制带 `$...$` / `$$...$$` 源码** | `Alt` + 左键单击公式 |
| **划选文本与公式复制为 Markdown** | 框选后按 `Ctrl/⌘+C` |
| **查看源码或页面内临时编辑** | 右键单击公式（触控设备长按） |
| **打开浏览器原生右键菜单** | 在已选文本上右键，或按住 `Shift` 右键 |

- 划选拖动经过公式时不会误触单击复制。
- 选区不含公式时保持浏览器原生复制；包含公式时转为 Markdown，并保留标题、粗斜体、链接、列表、引用、代码块与表格格式。
- 在悬浮编辑器中，**KaTeX**、**MathJax v3–v4**（含维基百科）与**原生 MathML**（如 arXiv HTML）均支持输入时实时预览；**MathJax v2** 修改后点击 **Render** 或按 `Ctrl/⌘+Enter` 生效；静态 SVG/图片公式支持查看与复制源码。（注：通过 `window.katex` 运行时传入的宏会自动捕获复用；服务端预渲染的自定义宏或冷门 LaTeX 扩展包暂不支持，可展开或用 `\def` 在公式内临时定义。）
- 悬浮编辑器支持拖拽定位与多窗口同时打开；点击 `×` 或按 `Esc` 关闭后会保留当前临时修改，点击 **Restore** 可恢复原始公式。

### 兼容性与隐私

- **公式支持**：KaTeX、MathJax v2–v4（CHTML 与 SVG）、维基百科公式、MathML（`<annotation>`）、`[data-latex]` / `[data-tex]`、常见 SVG 公式，兼容 React 等单页应用、Shadow DOM 与本地 `file://` 页面。
- **外观适配**：自动适配网页浅色或深色背景。
- **浏览器**：Chromium 111+（Chrome、Edge、Brave 等）与 Firefox 140+。
- **隐私**：纯本地运行，无统计追踪、无持久化存储、无网络请求（详见[隐私政策](PRIVACY.md)）。

---

## License

[MIT](LICENSE)

## Contributing?

It's just another AI-slop project, so use your AI agent to improve it as well (yep).

这只是又一个 AI-slop 项目，所以你也可以直接让你的 AI 助手去改进它。
