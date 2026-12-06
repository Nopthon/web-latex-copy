# LaTeX Copy

[English](#english) | [中文](#中文)

## English

Copy, edit, and re-render math formulas on web pages.

### How to Use

| Action | How |
| :--- | :--- |
| **Copy LaTeX** | Left-click a formula |
| **Copy with `$...$` / `$$...$$`** | `Alt` + Left-click a formula |
| **Copy text & formulas as Markdown** | Select across text and formulas, then press `Ctrl/⌘+C` |
| **Inspect or edit in place** | Right-click a formula, or long-press on touch |

Inside the floating editor:
- **KaTeX** updates live as you type; **MathJax** applies changes on **Render** or `Ctrl/⌘+Enter`.
- Click **Copy** to copy the current source, **Restore** to revert to the original formula, or press `Esc` to close.
- Right-clicking inside selected text or holding `Shift` opens the browser's normal context menu.

### Compatibility

- **Math engines**: KaTeX, MathJax v2–v4, Wikipedia math, MathML, and common SVG math on static pages and SPAs.
- **Themes**: Matches the page's light or dark background.
- **Browsers**: Chromium 111+ and Firefox 140+.

### Install

Download the unsigned package from [Releases](../../releases):

- **Chromium**: Open `chrome://extensions/`, enable **Developer mode**, unzip the `.zip`, and load the unpacked folder or drag it onto the page.
- **Firefox**: Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and select the `.xpi`. Release Firefox does not install unsigned add-ons from `about:addons`.

---

## 中文

在网页上复制、编辑并就地重渲染数学公式。

### 使用方式

| 功能 | 操作 |
| :--- | :--- |
| **复制裸 LaTeX 源码** | 左键单击公式 |
| **复制带 `$...$` / `$$...$$` 源码** | `Alt` + 左键单击公式 |
| **划选内容复制为 Markdown** | 框选包含公式的文本后按 `Ctrl/⌘+C` |
| **查看或就地编辑公式** | 右键单击公式，触控设备长按 |

在悬浮编辑器中：
- **KaTeX** 输入时实时预览；**MathJax** 修改后点击 **Render** 或按 `Ctrl/⌘+Enter` 生效。
- 可随时点击 **Copy** 复制当前源码、**Restore** 恢复原始公式，或按 `Esc` 关闭。
- 在已划选文本上右键，或按住 `Shift` 右键，可打开浏览器原生菜单。

### 兼容性

- **公式类型**：KaTeX、MathJax v2–v4、维基百科公式、MathML 及常见 SVG 公式，支持静态页与单页应用。
- **外观**：自动适配网页的浅色或深色背景。
- **浏览器**：Chromium 111+ 与 Firefox 140+。

### 安装

前往 [Releases](../../releases) 下载未签名打包文件：

- **Chromium**：打开 `chrome://extensions/`，开启**开发者模式**，解压 `.zip` 后加载该目录或直接拖入页面。
- **Firefox**：打开 `about:debugging#/runtime/this-firefox`，点击**临时载入附加组件**并选择 `.xpi`。正式版 Firefox 不支持从 `about:addons` 安装未签名扩展。

---

## License

[MIT](LICENSE)

## Contributing?

It's just another AI-slop project, so use your AI agent to improve it as well (yep).

这只是又一个 AI-slop 项目，所以你也可以直接让你的 AI 助手去改进它。
