(() => {
  "use strict";
  let library;
  const katexUrl = (() => {
    try { return chrome.runtime.getURL("vendor/katex.min.js"); } catch { return ""; }
  })();
  window.addEventListener("texpeel-render", async event => {
    const target = event.composedPath()[0];
    if (!(target instanceof HTMLElement) || target.dataset.texpeelRequest === undefined) return;
    const request = target.dataset.texpeelRequest;
    const tex = target.dataset.texpeelTex;
    const displayMode = target.dataset.texpeelDisplay === "true";
    const cancelDisconnected = () => {
      target.dataset.texpeelStatus = "error";
      target.dataset.texpeelError = "Rendering was cancelled.";
      target.dispatchEvent(new Event("texpeel-rendered"));
    };
    try {
      if (typeof self.katex?.render !== "function") {
        if (!library) {
          if (!katexUrl) throw new Error("The extension context is no longer valid. Reload this page with F5 and try again.");
          library = import(katexUrl);
        }
        try {
          await library;
        } catch (cause) {
          library = undefined;
          throw new Error("The extension was updated or reloaded. Reload this page with F5 and try again.");
        }
      }
      if (!target.isConnected || target.dataset.texpeelRequest !== request) {
        if (!target.isConnected) cancelDisconnected();
        return;
      }
      if (typeof self.katex?.render !== "function") throw new Error("The bundled KaTeX failed to load.");
      // Match the original KaTeX HTML and reuse the document's CSS and fonts.
      const output = target.dataset.texpeelOutput;
      let macros;
      if (target.dataset.texpeelMacros) {
        try {
          const parsed = JSON.parse(target.dataset.texpeelMacros);
          if (parsed && typeof parsed === "object") {
            const clean = Object.create(null);
            let count = 0;
            for (const [k, v] of Object.entries(parsed)) {
              if (k.startsWith("\\") && k.length <= 64 && typeof v === "string" && v.length <= 2000) {
                clean[k] = v;
                if (++count >= 200) break;
              }
            }
            if (count) macros = clean;
          }
        } catch { /* Ignore invalid serialized macros. */ }
      }
      self.katex.render(tex, target, {
        displayMode,
        output: output === "html" || output === "mathml" ? output : "htmlAndMathml",
        throwOnError: true, strict: "ignore", trust: false,
        fleqn: target.dataset.texpeelFleqn === "true", leqno: target.dataset.texpeelLeqno === "true",
        ...(macros ? { macros } : {})
      });
      target.dataset.texpeelStatus = "ok";
    } catch (cause) {
      if (!target.isConnected) { cancelDisconnected(); return; }
      if (target.dataset.texpeelRequest !== request) return;
      target.dataset.texpeelStatus = "error";
      target.dataset.texpeelError = cause.message || "Could not render this formula.";
    }
    target.dispatchEvent(new Event("texpeel-rendered"));
  }, true);
})();
