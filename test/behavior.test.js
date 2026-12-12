"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "content.js"), "utf8");

function loadApi(extraWindow = {}, extraSandbox = {}) {
  let api;
  const sandbox = {
    window: { addEventListener() {}, ...extraWindow },
    document: { addEventListener() {} },
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3, DOCUMENT_FRAGMENT_NODE: 11 },
    DOMParser: class { parseFromString() { return { body: { textContent: "" } }; } },
    setTimeout,
    clearTimeout,
    console,
    __texpeelTestHook(value) { api = value; },
    ...extraSandbox
  };
  vm.runInNewContext(source, sandbox, { filename: "content.js" });
  assert.ok(api);
  return api;
}

test("framework reset reapplies once and stops if the page undoes it immediately", () => {
  const api = loadApi();
  assert.equal(api.frameworkReset("<em>edited</em>", "<em>original</em>", 0, 1000), "keep");
  assert.equal(api.frameworkReset("<em>original</em>", "<em>original</em>", 0, 1000), "reapply");
  assert.equal(api.frameworkReset("<em>original</em>", "<em>original</em>", 900, 1000), "give-up");
  assert.equal(api.frameworkReset("<em>original</em>", "<em>original</em>", 100, 1000), "reapply");
});

test("body overflow does not clip when it propagates to the viewport", () => {
  const api = loadApi();
  const html = { localName: "html" };
  const body = { localName: "body" };
  const div = { localName: "div" };
  const rootStyle = { overflowX: "visible", overflowY: "visible", contain: "none" };
  const bodyStyle = { overflowX: "hidden", overflowY: "hidden", contain: "none", display: "block" };
  const box = { root: html, body, rootStyle, bodyStyle };
  const bodyClip = api.elementClipsOverflow(body, bodyStyle, box);
  assert.equal(bodyClip.x, false);
  assert.equal(bodyClip.y, false);
  const rootClip = api.elementClipsOverflow(html, { overflowX: "hidden", overflowY: "scroll" }, box);
  assert.equal(rootClip.x, false);
  assert.equal(rootClip.y, false);
  const divClip = api.elementClipsOverflow(div, { overflowX: "auto", overflowY: "visible" }, box);
  assert.equal(divClip.x, true);
  assert.equal(divClip.y, false);
  const contained = api.elementClipsOverflow(body, bodyStyle, { root: html, body, rootStyle: { ...rootStyle, contain: "paint" }, bodyStyle });
  assert.equal(contained.x, true);
  assert.equal(contained.y, true);

});

test("katex edits keep the first renderer that emits KaTeX HTML", () => {
  const api = loadApi();
  const calls = [];
  const real = {
    render(tex) { calls.push(["real", tex]); },
    renderToString() { return '<span class="katex">1</span>'; }
  };
  const pinned = api.katexApi(real);
  pinned.render("x", null, {});
  const wrapped = {
    render(tex) { calls.push(["wrapped", tex]); },
    renderToString() { return '<span class="katex">1</span>'; }
  };
  api.katexApi(wrapped).render("y", null, {});
  assert.deepEqual(calls, [["real", "x"], ["real", "y"]]);
  assert.equal(api.katexApi({
    render() {},
    renderToString() { return '<script class="katex"></script>'; }
  }), pinned);
});

test("mathjax typeset function is pinned after a safe probe", async () => {
  const api = loadApi();
  const calls = [];
  const node = {
    localName: "mjx-container",
    outerHTML: "<mjx-container></mjx-container>",
    querySelector() { return null; }
  };
  const owner = {
    tex2svgPromise(tex) { calls.push(tex); return Promise.resolve(node); },
    chtmlStylesheet() { return { id: "MJX" }; }
  };
  const first = await api.mathJaxApi("tex2svgPromise", owner);
  await first("x^2", { display: false });
  const wrapped = {
    tex2svgPromise(tex) { calls.push("wrapped:" + tex); return Promise.resolve(node); }
  };
  const second = await api.mathJaxApi("tex2svgPromise", wrapped);
  await second("y", { display: false });
  assert.deepEqual(calls, ["1", "x^2", "y"]);
  assert.equal(await api.mathJaxApi("tex2chtmlPromise", {
    tex2chtmlPromise() { return Promise.resolve({ localName: "div", outerHTML: "<div></div>", querySelector() { return null; } }); }
  }), null);
});

test("mathjax 2 keeps the first Text function", () => {
  const api = loadApi();
  const calls = [];
  const first = { Text(tex) { calls.push(["first", this, tex]); } };
  const second = { Text(tex) { calls.push(["second", this, tex]); } };
  const pinned = api.rememberMathJax2(first, { Queue() {} });
  api.rememberMathJax2(second, { Queue() {} });
  pinned.text(first, "a+b");
  pinned.text(second, "c+d");
  assert.deepEqual(calls, [["first", first, "a+b"], ["first", second, "c+d"]]);
});

function loadMathJax2Page() {
  const windowListeners = new Map();
  const documentListeners = new Map();
  const observers = [];
  const rafs = [];
  const copied = [];

  class ClassList {
    constructor(owner, names = []) {
      this.owner = owner;
      this.names = [...names];
    }
    contains(name) { return this.names.includes(name); }
    add(...names) {
      for (const name of names) if (!this.contains(name)) this.names.push(name);
      this.owner._syncClass();
    }
    remove(...names) {
      this.names = this.names.filter(name => !names.includes(name));
      this.owner._syncClass();
    }
    replace(oldName, newName) {
      const idx = this.names.indexOf(oldName);
      if (idx >= 0) this.names[idx] = newName;
      this.owner._syncClass();
    }
    [Symbol.iterator]() { return this.names[Symbol.iterator](); }
  }

  function makeStyle() {
    const map = new Map();
    return {
      setProperty(k, v) { map.set(k, String(v)); },
      removeProperty(k) { map.delete(k); },
      getPropertyValue(k) { return map.get(k) || ""; },
      getPropertyPriority() { return ""; }
    };
  }

  function matchSimple(node, part) {
    if (!part) return false;
    if (part.startsWith(".")) return node.classList.contains(part.slice(1));
    if (part.startsWith("[")) {
      const attrMatch = part.match(/^\[([^\]=^]+)(\^)?=["']?([^"'\]]*)["']?\]$/);
      if (!attrMatch) return false;
      const val = node.getAttribute(attrMatch[1]);
      if (val === null) return false;
      return attrMatch[2] === "^" ? val.startsWith(attrMatch[3]) : val === attrMatch[3];
    }
    const bracket = part.indexOf("[");
    const head = bracket >= 0 ? part.slice(0, bracket) : part;
    const rest = bracket >= 0 ? part.slice(bracket) : "";
    const [tag, ...classes] = head.split(".");
    if (tag && node.localName !== tag) return false;
    for (const cls of classes) if (!node.classList.contains(cls)) return false;
    return rest ? matchSimple(node, rest) : true;
  }

  function collectDescendants(node, out = []) {
    for (const child of node.childNodes) {
      if (child.nodeType === 1) {
        out.push(child);
        collectDescendants(child, out);
      }
    }
    return out;
  }

  function makeText(data) {
    return {
      nodeType: 3,
      data,
      get textContent() { return this.data; },
      set textContent(v) { this.data = String(v); },
      parentElement: null,
      parentNode: null,
      get isConnected() {
        for (let p = this.parentNode; p; p = p.parentNode) if (p === documentElement) return true;
        return false;
      },
      getRootNode() { return document; },
      cloneNode() { return makeText(this.data); },
      remove() {
        if (!this.parentNode) return;
        this.parentNode.childNodes = this.parentNode.childNodes.filter(c => c !== this);
        this.parentNode = null;
        this.parentElement = null;
      }
    };
  }

  function makeElement(localName, attrs = {}, classes = []) {
    const elListeners = new Map();
    const el = {
      nodeType: 1,
      localName,
      nodeName: localName.toUpperCase(),
      attrs: { ...attrs },
      dataset: {},
      style: makeStyle(),
      childNodes: [],
      parentElement: null,
      parentNode: null,
      isContentEditable: false,
      hidden: false,
      tabIndex: 0,
      value: "",
      offsetWidth: 200,
      offsetHeight: 80,
      clientWidth: 180,
      clientHeight: 40,
      scrollHeight: 40,
      shadowRoot: null,
      get id() { return this.attrs.id || ""; },
      set id(v) { this.attrs.id = String(v); },
      get className() { return this.classList.names.join(" "); },
      set className(v) { this.classList.names = String(v).split(/\s+/).filter(Boolean); },
      _syncClass() { this.attrs.class = this.classList.names.join(" "); },
      get attributes() {
        return Object.entries(this.attrs).map(([name, value]) => ({ name, value: String(value) }));
      },
      getAttributeNames() { return Object.keys(this.attrs); },
      getAttribute(name) {
        if (name === "class") return this.classList.names.length ? this.className : (this.attrs.class ?? null);
        return Object.prototype.hasOwnProperty.call(this.attrs, name) ? String(this.attrs[name]) : null;
      },
      setAttribute(name, value) {
        this.attrs[name] = String(value);
        if (name === "class") this.className = value;
      },
      removeAttribute(name) {
        delete this.attrs[name];
        if (name === "class") this.classList.names = [];
      },
      hasAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name); },
      toggleAttribute(name, force) {
        const has = this.hasAttribute(name);
        const next = force === undefined ? !has : Boolean(force);
        if (next) this.setAttribute(name, "");
        else this.removeAttribute(name);
        return next;
      },
      get children() { return this.childNodes.filter(c => c.nodeType === 1); },
      get firstElementChild() { return this.children[0] || null; },
      get previousElementSibling() {
        if (!this.parentNode) return null;
        const sibs = this.parentNode.children;
        const idx = sibs.indexOf(this);
        return idx > 0 ? sibs[idx - 1] : null;
      },
      get nextElementSibling() {
        if (!this.parentNode) return null;
        const sibs = this.parentNode.children;
        const idx = sibs.indexOf(this);
        return idx >= 0 && idx + 1 < sibs.length ? sibs[idx + 1] : null;
      },
      get isConnected() {
        for (let p = this; p; p = p.parentNode) if (p === documentElement) return true;
        return false;
      },
      get textContent() { return this.childNodes.map(c => c.textContent).join(""); },
      set textContent(v) {
        this.replaceChildren(v ? makeText(String(v)) : undefined);
      },
      get innerHTML() {
        return this.childNodes.map(c => c.nodeType === 3 ? c.data : `<${c.localName} class="${c.className}">${c.innerHTML}</${c.localName}>`).join("");
      },
      get outerHTML() { return `<${this.localName}>${this.innerHTML}</${this.localName}>`; },
      matches(selector) {
        return selector.split(",").some(part => matchSimple(this, part.trim()));
      },
      closest(selector) {
        for (let n = this; n; n = n.parentElement) if (n.matches?.(selector)) return n;
        return null;
      },
      querySelector(selector) { return collectDescendants(this).find(n => n.matches(selector)) || null; },
      querySelectorAll(selector) { return collectDescendants(this).filter(n => n.matches(selector)); },
      contains(node) {
        for (let n = node; n; n = n.parentNode) if (n === this) return true;
        return false;
      },
      getRootNode() {
        for (let p = this; p; p = p.parentNode) if (p.nodeType === 11) return p;
        return document;
      },
      getBoundingClientRect() { return { left: 10, top: 20, width: 40, height: 18, right: 50, bottom: 38 }; },
      attachShadow() {
        const root = makeElement("#shadow");
        root.nodeType = 11;
        root.host = this;
        root.adoptedStyleSheets = [];
        Object.defineProperty(root, "activeElement", {
          get() { return collectDescendants(root).find(n => n === document.activeElement) || null; }
        });
        this.shadowRoot = root;
        return root;
      },
      append(...nodes) {
        for (const n of nodes) {
          if (n === undefined || n === null) continue;
          const node = typeof n === "string" ? makeText(n) : n;
          node.remove?.();
          node.parentNode = this;
          node.parentElement = this.nodeType === 11 ? null : this;
          this.childNodes.push(node);
        }
      },
      insertBefore(node, ref) {
        node.remove?.();
        node.parentNode = this;
        node.parentElement = this.nodeType === 11 ? null : this;
        const idx = ref ? this.childNodes.indexOf(ref) : -1;
        if (idx >= 0) this.childNodes.splice(idx, 0, node);
        else this.childNodes.push(node);
      },
      replaceChildren(...nodes) {
        for (const c of [...this.childNodes]) { c.parentNode = null; c.parentElement = null; }
        this.childNodes = [];
        this.append(...nodes);
      },
      remove() {
        if (!this.parentNode) return;
        this.parentNode.childNodes = this.parentNode.childNodes.filter(c => c !== this);
        this.parentNode = null;
        this.parentElement = null;
      },
      cloneNode(deep = false) {
        const copy = makeElement(this.localName, { ...this.attrs }, [...this.classList.names]);
        if (deep) for (const c of this.childNodes) copy.append(c.cloneNode(true));
        return copy;
      },
      addEventListener(type, fn) {
        if (!elListeners.has(type)) elListeners.set(type, []);
        elListeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!elListeners.has(type)) return;
        elListeners.set(type, elListeners.get(type).filter(f => f !== fn));
      },
      dispatchEvent(event) {
        event.target ??= this;
        event.composedPath ??= () => [this];
        event.preventDefault ??= () => {};
        event.stopPropagation ??= () => {};
        for (const fn of elListeners.get(event.type) || []) fn(event);
      },
      focus() { document.activeElement = this; },
      setPointerCapture() {},
      releasePointerCapture() {},
      hasPointerCapture() { return false; }
    };
    el.classList = new ClassList(el, classes);
    if (classes.length) el._syncClass();
    return el;
  }

  const documentElement = makeElement("html");
  const head = makeElement("head");
  const body = makeElement("body");
  documentElement.append(head, body);

  const jaxByNode = new WeakMap();
  const document = {
    readyState: "complete",
    activeElement: body,
    documentElement,
    head,
    body,
    addEventListener(type, fn) {
      if (!documentListeners.has(type)) documentListeners.set(type, []);
      documentListeners.get(type).push(fn);
    },
    createElement(tag) { return makeElement(tag); },
    createElementNS(_ns, tag) { return makeElement(tag); },
    getElementById(id) { return collectDescendants(documentElement).find(n => n.id === id) || null; },
    querySelector(selector) { return collectDescendants(documentElement).find(n => n.matches(selector)) || null; },
    querySelectorAll(selector) { return collectDescendants(documentElement).filter(n => n.matches(selector)); }
  };

  function runCallback(spec) {
    if (typeof spec === "function") return spec();
    if (Array.isArray(spec)) {
      const [fn, ...args] = spec;
      if (typeof fn === "function") return fn(...args);
      if (typeof fn === "string" && args[0] && typeof args[0][fn] === "function") {
        return args[0][fn](...args.slice(1));
      }
    }
  }

  const window = {
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    removeEventListener() {},
    getSelection() { return { isCollapsed: true, removeAllRanges() {} }; },
    MathJax: {
      Hub: {
        getJaxFor(node) { return jaxByNode.get(node) || null; },
        Queue(...items) {
          return Promise.resolve().then(async () => {
            for (const item of items) await runCallback(item);
          });
        }
      }
    }
  };

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      this.disconnected = false;
      observers.push(this);
    }
    observe(target) { this.targets.push(target); }
    disconnect() { this.disconnected = true; this.targets = []; }
    trigger() { if (!this.disconnected) this.cb([]); }
  }

  let api;
  const sandbox = {
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3, DOCUMENT_FRAGMENT_NODE: 11 },
    CSS: { supports: () => false },
    CSSStyleSheet: class { replaceSync() {} },
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    MutationObserver: FakeMutationObserver,
    DOMParser: class { parseFromString() { return { body: { textContent: "" } }; } },
    getComputedStyle() {
      return {
        backgroundColor: "rgb(255, 255, 255)",
        color: "rgb(0, 0, 0)",
        colorScheme: "light",
        fontSize: "16px",
        overflowX: "visible",
        overflowY: "visible",
        contain: "none",
        display: "block",
        getPropertyValue() { return ""; }
      };
    },
    navigator: { clipboard: { writeText(text) { copied.push(text); return Promise.resolve(); } } },
    innerWidth: 800,
    innerHeight: 600,
    scrollX: 0,
    scrollY: 0,
    requestAnimationFrame(fn) { rafs.push(fn); return rafs.length; },
    cancelAnimationFrame() {},
    setTimeout,
    clearTimeout,
    console,
    window,
    document,
    globalThis: null,
    __texpeelTestHook(value) { api = value; }
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox, { filename: "content.js" });

  class FakeTeXJax {
    constructor(id, initialTex, script, display) {
      this.inputJax = "TeX";
      this.id = id;
      this.originalText = initialTex;
      this._script = script;
      this._display = display;
    }
    SourceElement() { return this._script; }
    Text(newTex) {
      const str = String(newTex);
      this.originalText = str;
      this._script.textContent = str;
      const freshFrame = makeElement("span", { id: `${this.id}-Frame` }, ["MathJax"]);
      freshFrame.append(makeText(str));
      const freshOuter = this._display ? makeElement("div", {}, ["MathJax_Display"]) : freshFrame;
      if (this._display) freshOuter.append(freshFrame);
      const currentOuter = this._script.previousElementSibling;
      if (currentOuter) currentOuter.remove();
      body.insertBefore(freshOuter, this._script);
      jaxByNode.set(freshFrame, this);
      return Promise.resolve();
    }
  }

  function mountMathJax2Formula(id, initialTex, display = false) {
    const container = makeElement("span", { id: `${id}-Frame` }, ["MathJax"]);
    container.append(makeText(initialTex));
    const outer = display ? makeElement("div", {}, ["MathJax_Display"]) : container;
    if (display) outer.append(container);
    const script = makeElement("script", { id, type: display ? "math/tex; mode=display" : "math/tex" });
    script.append(makeText(initialTex));
    body.append(outer, script);

    const jax = new FakeTeXJax(id, initialTex, script, display);
    jaxByNode.set(container, jax);
    jaxByNode.set(script, jax);
    return { outer, container, script, jax };
  }

  return {
    api,
    body,
    documentElement,
    observers,
    rafs,
    flushRaf() { while (rafs.length) rafs.shift()(); },
    copied,
    makeElement,
    mountMathJax2Formula,
    fire(type, event) {
      for (const fn of windowListeners.get(type) || []) fn(event);
    }
  };
}

test("mathjax 2 renderEdited updates the targeted formula without stringifying jax", async () => {
  const page = loadMathJax2Page();
  const f1 = page.mountMathJax2Formula("MathJax-Element-1", "n");
  const f2 = page.mountMathJax2Formula("MathJax-Element-2", "x");
  const disp = page.mountMathJax2Formula("MathJax-Element-3", "a+b", true);

  const next1 = await page.api.renderEdited(f1.outer, { tex: "m", display: false }, "mathjax-svg", {});
  assert.equal(f1.jax.originalText, "m");
  assert.equal(next1, f1.script.previousElementSibling);
  assert.equal(next1.textContent, "m");

  const next2 = await page.api.renderEdited(f2.outer, { tex: "y", display: false }, "mathjax-svg", {});
  assert.equal(f2.jax.originalText, "y");
  assert.equal(f1.jax.originalText, "m");
  assert.equal(next2, f2.script.previousElementSibling);

  const nextDisp = await page.api.renderEdited(disp.outer, { tex: "c+d", display: true }, "mathjax-svg", {});
  assert.equal(disp.jax.originalText, "c+d");
  assert.equal(nextDisp, disp.script.previousElementSibling);
  assert.equal(nextDisp.matches(".MathJax_Display"), true);
});

test("mathjax 2 edit and cross-session restore cleanly reverts DOM, source and edit hold", async () => {
  const page = loadMathJax2Page();
  const f1 = page.mountMathJax2Formula("MathJax-Element-1", "n");

  const eventBase = target => ({
    button: 0,
    detail: 1,
    pointerId: 1,
    pointerType: "mouse",
    clientX: 1,
    clientY: 1,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    composedPath: () => [target],
    preventDefault() {},
    stopImmediatePropagation() {}
  });

  // Session 1: right-click formula, edit to "m", click Render.
  page.fire("contextmenu", eventBase(f1.outer));
  let editorHost = page.documentElement.children.find(c => c.classList.contains("texpeel-editor"));
  assert.ok(editorHost);
  let textarea = editorHost.shadowRoot.querySelector("textarea");
  assert.equal(textarea.value, "n");
  textarea.value = "m";
  const renderBtn = editorHost.shadowRoot.querySelector("button.primary");
  renderBtn.dispatchEvent({ type: "click" });
  await new Promise(r => setTimeout(r, 20));

  const editedNode = f1.script.previousElementSibling;
  assert.equal(f1.jax.originalText, "m");
  assert.equal(editedNode.textContent, "m");
  const holdObserver = page.observers.find(o => o.targets.includes(editedNode) && !o.disconnected);
  assert.ok(holdObserver);

  // Re-installing holdEdited on the same node disconnects the previous hold.
  const replacedHold = page.api.holdEdited(editedNode, { tex: "m", display: false }, editedNode.cloneNode(true), "mathjax-svg", {});
  assert.equal(holdObserver.disconnected, true);
  replacedHold.disconnect();
  // Re-attach one hold so session 2's Restore has to clear a live cross-session hold.
  const crossSessionHold = page.api.holdEdited(editedNode, { tex: "m", display: false }, f1.outer.cloneNode(true), "mathjax-svg", {});
  const crossObserver = page.observers.at(-1);
  assert.equal(crossObserver.disconnected, false);

  // Session 2: reopen editor on editedNode, verify source is "m", click Restore.
  page.fire("contextmenu", eventBase(editedNode));
  editorHost = page.documentElement.children.find(c => c.classList.contains("texpeel-editor"));
  assert.ok(editorHost);
  textarea = editorHost.shadowRoot.querySelector("textarea");
  assert.equal(textarea.value, "m");
  const restoreBtn = editorHost.shadowRoot.querySelectorAll("button").find(b => b.textContent === "Restore");
  restoreBtn.dispatchEvent({ type: "click" });
  await new Promise(r => setTimeout(r, 20));

  assert.equal(crossObserver.disconnected, true);
  crossObserver.trigger();
  await new Promise(r => setTimeout(r, 20));

  assert.equal(f1.jax.originalText, "n");
  const restoredNode = f1.script.previousElementSibling;
  assert.equal(restoredNode.textContent, "n");

  // Left-click copies the restored source "n", not "m".
  page.fire("pointerdown", eventBase(restoredNode));
  page.fire("click", eventBase(restoredNode));
  await Promise.resolve();
  assert.deepEqual(page.copied, ["n"]);
  crossSessionHold.disconnect();
});

test("safety checks reject inline event handlers beyond onerror", () => {
  const api = loadApi();
  assert.equal(api.katexMarkupSafe('<span class="katex">1</span>'), true);
  assert.equal(api.katexMarkupSafe('<span class="katex" onload="alert(1)">1</span>'), false);
  assert.equal(api.katexMarkupSafe('<span class="katex" onfocus="x">1</span>'), false);
  assert.equal(api.mathJaxNodeSafe({
    localName: "mjx-container",
    outerHTML: '<mjx-container onload="x"></mjx-container>',
    querySelector() { return null; }
  }), false);
});

test("needsPageSources skips MathJax v3 assistive MathML and scriptMarkdown skips non-math JSON", () => {
  let parseCalls = 0;
  const container = {
    nodeType: 1,
    localName: "mjx-container",
    parentElement: null,
    parentNode: null,
    matches: sel => sel.split(",").some(s => s.trim() === "mjx-container"),
    closest: () => null,
    getAttribute: () => null,
    querySelector: () => null,
    getRootNode: () => ({ host: null })
  };
  const assistive = {
    nodeType: 1,
    localName: "mjx-assistive-mml",
    parentElement: container,
    matches: sel => sel.split(",").some(s => s.trim() === "mjx-assistive-mml"),
    closest: sel => (sel.includes("mjx-assistive-mml") ? assistive : null)
  };
  const math = {
    nodeType: 1,
    localName: "math",
    parentElement: assistive,
    matches: sel => sel.split(",").some(s => s.trim() === "math"),
    closest: sel => (sel.includes("mjx-assistive-mml") ? assistive : null),
    getAttribute: () => null,
    querySelector: () => null,
    getRootNode: () => ({ host: null })
  };
  const api = loadApi({
    MathJax: {
      startup: {
        document: {
          getMathItemsWithin() {
            return [{ inputJax: { name: "TeX" }, typesetRoot: container, math: "x^2", display: false }];
          }
        }
      }
    }
  }, {
    document: {
      addEventListener() {},
      documentElement: {
        matches: () => false,
        querySelector: sel => (sel === "mjx-container" ? container : null)
      },
      querySelectorAll: () => [container, math]
    },
    JSON: {
      parse(...args) {
        parseCalls++;
        return JSON.parse(...args);
      }
    }
  });
  assert.equal(api.needsPageSources(), false);
  assert.equal(api.scriptMarkdown({ textContent: '{"hello":"world"}' }).length, 0);
  assert.equal(parseCalls, 0);
});

test("renderEdited ignores late MathJax v3 results when isStale is true", async () => {
  let resolveRender;
  let stale = false;
  const target = {
    nodeType: 1,
    localName: "mjx-container",
    style: {},
    replaced: false,
    matches: sel => sel.split(",").some(s => s.trim() === "mjx-container"),
    querySelector: () => null,
    getAttribute: () => null,
    setAttribute() {},
    replaceChildren() { this.replaced = true; }
  };
  const api = loadApi({
    MathJax: {
      tex2svgPromise(tex) {
        if (tex === "1") {
          return Promise.resolve({
            localName: "mjx-container",
            outerHTML: "<mjx-container></mjx-container>",
            querySelector: () => null
          });
        }
        return new Promise(resolve => { resolveRender = resolve; });
      }
    }
  });
  const pending = api.renderEdited(target, { tex: "y", display: false }, "mathjax-svg", { visualSize: "1em" }, () => stale);
  await new Promise(r => setTimeout(r, 10));
  stale = true;
  resolveRender({
    localName: "mjx-container",
    style: {},
    attributes: [],
    childNodes: [{ nodeType: 1 }],
    querySelector: () => null
  });
  await pending;
  assert.equal(target.replaced, false);
});

test("darkTheme parses CSS Color 4 backgrounds and editHolds uses WeakMap", () => {
  const styles = new WeakMap();
  const api = loadApi({}, {
    getComputedStyle: node => styles.get(node) || { backgroundColor: "rgba(0, 0, 0, 0)", color: "rgb(0, 0, 0)", colorScheme: "light" }
  });
  assert.equal(Object.prototype.toString.call(api.editHolds), "[object WeakMap]");
  const makeNode = (bg, parent = null) => {
    const node = { nodeType: 1, parentElement: parent, getRootNode: () => ({ host: null }) };
    styles.set(node, { backgroundColor: bg, color: "rgb(0, 0, 0)", colorScheme: "light" });
    return node;
  };
  assert.equal(api.darkTheme(makeNode("oklch(0.985 0.002 247.839)")), false);
  assert.equal(api.darkTheme(makeNode("oklch(0.2 0.02 250)")), true);
  assert.equal(api.darkTheme(makeNode("color(srgb 1 1 1)")), false);
  const darkParent = makeNode("rgb(20, 20, 20)");
  assert.equal(api.darkTheme(makeNode("oklch(0.98 0.01 250 / 0.1)", darkParent)), true);
});

test("holdEdited disconnect cancels in-flight MathJax 3 render before DOM overwrite", async () => {
  let resolveRender;
  let observer;
  const target = {
    nodeType: 1,
    localName: "mjx-container",
    isConnected: true,
    innerHTML: "pristine",
    style: {},
    parentNode: null,
    childNodes: [],
    attributes: [],
    replaced: false,
    getAttributeNames: () => [],
    getAttribute: () => null,
    setAttribute() {},
    removeAttribute() {},
    matches: sel => sel.split(",").some(s => s.trim() === "mjx-container"),
    querySelector: () => null,
    cloneNode() { return { ...this, innerHTML: this.innerHTML, attributes: [], childNodes: [] }; },
    replaceChildren() { this.replaced = true; }
  };
  const api = loadApi({
    MathJax: {
      tex2svgPromise(tex) {
        if (tex === "1") {
          return Promise.resolve({
            localName: "mjx-container",
            outerHTML: "<mjx-container></mjx-container>",
            querySelector: () => null
          });
        }
        return new Promise(resolve => { resolveRender = resolve; });
      }
    }
  }, {
    MutationObserver: class {
      constructor(cb) { this.cb = cb; observer = this; }
      observe() {}
      disconnect() {}
    }
  });
  const holder = api.holdEdited(target, { tex: "y", display: false }, { innerHTML: "pristine" }, "mathjax-svg", { visualSize: "1em" });
  observer.cb([]);
  await new Promise(r => setTimeout(r, 10));
  holder.disconnect();
  resolveRender({
    localName: "mjx-container",
    style: {},
    attributes: [],
    childNodes: [{ nodeType: 1 }],
    querySelector: () => null
  });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(target.replaced, false);
});

test("holdEdited disconnect prevents zombie follow after pending MathJax 2 render", async () => {
  const page = loadMathJax2Page();
  const f1 = page.mountMathJax2Formula("MathJax-Element-1", "n");
  const pristine = f1.outer.cloneNode(true);
  let releaseText;
  const origText = f1.jax.Text.bind(f1.jax);
  f1.jax.Text = newTex => new Promise(resolve => {
    releaseText = () => resolve(origText(newTex));
  });

  const holder = page.api.holdEdited(f1.outer, { tex: "m", display: false }, pristine, "mathjax-svg", {});
  const holdObs = page.observers.at(-1);
  holdObs.trigger();
  await new Promise(r => setTimeout(r, 10));

  holder.disconnect();
  releaseText();
  await new Promise(r => setTimeout(r, 10));

  const nextNode = f1.script.previousElementSibling;
  assert.equal(holdObs.disconnected, true);
  assert.deepEqual(holdObs.targets, []);
  assert.equal(page.api.editHolds.get(nextNode), undefined);
});

test("editor omits Render/Restore on non-renderable engines and exposes Copy", async () => {
  const page = loadMathJax2Page();
  const formula = page.makeElement("span", { "data-latex": "x+y" }, ["mwe-math-element"]);
  page.body.append(formula);
  page.fire("contextmenu", {
    button: 0, detail: 1, pointerId: 1, pointerType: "mouse", clientX: 1, clientY: 1,
    ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
    composedPath: () => [formula], preventDefault() {}, stopImmediatePropagation() {}
  });
  const editorHost = page.documentElement.children.find(c => c.classList.contains("texpeel-editor"));
  assert.ok(editorHost);
  const buttons = editorHost.shadowRoot.querySelector("footer").querySelectorAll("button");
  assert.deepEqual(buttons.map(b => b.textContent), ["Copy"]);
  assert.equal(buttons[0].classList.contains("primary"), true);
  buttons[0].dispatchEvent({ type: "click" });
  await Promise.resolve();
  assert.deepEqual(page.copied, ["x+y"]);
});

test("editor opens Wikipedia Parsoid block math as live MathML with Copy and Restore", async () => {
  const page = loadMathJax2Page();
  const formula = page.makeElement("math", {
    display: "block",
    "data-mw": JSON.stringify({ name: "math", attrs: { display: "block" }, body: { extsrc: "I = \\sqrt{\\pi}" } })
  }, ["mwe-math-element", "mwe-math-element-block"]);
  page.body.append(formula);
  page.fire("contextmenu", {
    button: 0, detail: 1, pointerId: 1, pointerType: "mouse", clientX: 1, clientY: 1,
    ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
    composedPath: () => [formula], preventDefault() {}, stopImmediatePropagation() {}
  });
  const editorHost = page.documentElement.children.find(c => c.classList.contains("texpeel-editor"));
  assert.ok(editorHost);
  assert.equal(editorHost.dataset.display, "true");
  assert.equal(editorHost.shadowRoot.querySelector(".title").textContent, "MathML");
  assert.equal(editorHost.shadowRoot.querySelector(".badge").textContent, "Block formula");
  assert.equal(editorHost.shadowRoot.querySelector("textarea").value, "I = \\sqrt{\\pi}");
  const buttons = editorHost.shadowRoot.querySelector("footer").querySelectorAll("button");
  assert.deepEqual(buttons.map(b => b.textContent), ["Copy", "Restore"]);
  buttons[0].dispatchEvent({ type: "click" });
  await Promise.resolve();
  assert.deepEqual(page.copied, ["I = \\sqrt{\\pi}"]);
});

test("Wikipedia client-side MathJax renders KaTeX MathML via mathml2svgPromise and Restores", async () => {
  const probeInputs = [];
  const mathmlCalls = [];
  const makeMathNode = tex => ({
    nodeType: 1,
    localName: "math",
    outerHTML: `<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>${tex}</mi></math>`,
    childNodes: [{ nodeType: 1, localName: "mi", textContent: tex, cloneNode() { return { ...this }; } }],
    querySelector: () => null
  });
  const api = loadApi({
    katex: {
      render() {},
      renderToString(tex, opts) {
        if (opts?.output === "mathml") return makeMathNode(tex).outerHTML;
        return '<span class="katex">1</span>';
      }
    },
    MathJax: {
      mathml2svgPromise(mml, opts) {
        if (opts?.display === false && mml.includes("<mn>1</mn>")) {
          probeInputs.push(mml);
          return Promise.resolve({
            localName: "mjx-container",
            outerHTML: "<mjx-container><svg></svg></mjx-container>",
            querySelector: sel => (sel.includes("svg") ? { localName: "svg" } : null)
          });
        }
        mathmlCalls.push({ mml, opts });
        return Promise.resolve({
          localName: "mjx-container",
          style: {},
          attributes: [
            { name: "jax", value: "SVG" },
            { name: "class", value: "MathJax" },
            { name: "display", value: "true" }
          ],
          childNodes: [{ nodeType: 1, localName: "svg", id: "edited-svg" }],
          querySelector: sel => (sel.includes("svg") ? { localName: "svg" } : null)
        });
      }
    }
  }, {
    DOMParser: class {
      parseFromString(html) {
        const match = html.match(/<mi>(.*?)<\/mi>/);
        const node = match ? makeMathNode(match[1]) : null;
        return { body: { textContent: "", querySelector: sel => (sel === "math" ? node : null) } };
      }
    }
  });

  const pinned = await api.mathJaxApi("mathml2svgPromise");
  assert.ok(pinned);
  assert.equal(probeInputs.length, 1);

  const classes = new Set(["MathJax", "texpeel-editing"]);
  const attrs = { jax: "SVG", display: "true", class: "MathJax texpeel-editing" };
  let children = [{ nodeType: 1, localName: "svg", id: "orig-svg" }];
  const mjxTarget = {
    nodeType: 1,
    localName: "mjx-container",
    style: {},
    classList: {
      contains: c => classes.has(c),
      [Symbol.iterator]: () => classes[Symbol.iterator]()
    },
    matches: sel => sel.split(",").some(s => s.trim() === "mjx-container"),
    querySelector: () => null,
    getAttribute: name => (name in attrs ? attrs[name] : null),
    setAttribute(name, val) {
      attrs[name] = String(val);
      if (name === "class") {
        classes.clear();
        for (const c of String(val).split(/\s+/).filter(Boolean)) classes.add(c);
      }
    },
    replaceChildren(...next) { children = next; }
  };

  await api.renderEdited(mjxTarget, { tex: "x+a", display: true }, "mathjax-svg", { visualSize: "1em" });
  assert.equal(mathmlCalls.length, 1);
  assert.equal(mathmlCalls[0].mml.includes("<mi>x+a</mi>"), true);
  assert.equal(classes.has("texpeel-editing"), true);
  assert.equal(children[0].id, "edited-svg");
});

test("visualRect measures tall KaTeX bases, tight MathJax SVG, and MathML content", () => {
  const api = loadApi();
  const makeBox = (rect, localName = "span", classes = [], children = []) => ({
    nodeType: 1,
    localName,
    children,
    classList: { contains: c => classes.includes(c) },
    matches: sel => sel.split(",").some(s => {
      s = s.trim();
      return s.startsWith(".") ? classes.includes(s.slice(1)) : localName === s;
    }),
    querySelector(sel) {
      for (const c of this.children) {
        if (c.matches?.(sel)) return c;
        const hit = c.querySelector?.(sel);
        if (hit) return hit;
      }
      return null;
    },
    getBoundingClientRect: () => rect
  });

  // 1. KaTeX inline formula taller than line box
  const b1 = makeBox({ left: 10, top: 80, right: 60, bottom: 130, width: 50, height: 50 }, "span", ["base"]);
  const b2 = makeBox({ left: 60, top: 90, right: 110, bottom: 120, width: 50, height: 30 }, "span", ["katex-base"]);
  const kHtml = makeBox({ left: 10, top: 95, right: 110, bottom: 121, width: 100, height: 26 }, "span", ["katex-html"], [b1, b2]);
  const katexNode = makeBox({ left: 10, top: 95, right: 110, bottom: 121, width: 100, height: 26 }, "span", ["katex"], [kHtml]);
  assert.deepEqual({ ...api.visualRect(katexNode) }, { left: 10, top: 80, right: 110, bottom: 130, width: 100, height: 50 });

  // 2. Full-width block MathJax container with tight SVG inside
  const mjxSvg = makeBox({ left: 40, top: 200, right: 220, bottom: 260, width: 180, height: 60 }, "svg");
  const mjxBlock = makeBox({ left: 20, top: 195, right: 920, bottom: 265, width: 900, height: 70 }, "mjx-container", ["MathJax"], [mjxSvg]);
  assert.deepEqual({ ...api.visualRect(mjxBlock) }, { left: 40, top: 200, right: 220, bottom: 260, width: 180, height: 60 });

  // 3. Native MathML ignoring <annotation>
  const mrow = makeBox({ left: 30, top: 300, right: 140, bottom: 350, width: 110, height: 50 }, "mrow");
  const ann = makeBox({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }, "annotation");
  const sem = makeBox({ left: 30, top: 300, right: 140, bottom: 350, width: 110, height: 50 }, "semantics", [], [mrow, ann]);
  const mathNode = makeBox({ left: 0, top: 310, right: 800, bottom: 340, width: 800, height: 30 }, "math", [], [sem]);
  assert.deepEqual({ ...api.visualRect(mathNode) }, { left: 30, top: 300, right: 140, bottom: 350, width: 110, height: 50 });
});

test("runtime katex hook captures sanitized macros, passes fresh clones during renderEdited, and pins katexApi", async () => {
  const win = { addEventListener() {} };
  const api = loadApi({}, {
    window: win,
    getComputedStyle: () => ({ fontSize: "16px", backgroundColor: "rgb(255,255,255)", color: "rgb(0,0,0)", colorScheme: "light" })
  });
  const renderCalls = [];
  const makeKatexSpan = () => {
    const html = { nodeType: 1, localName: "span", matches: () => false, querySelector: () => null };
    return {
      nodeType: 1,
      localName: "span",
      classList: new Set(["katex"]),
      attributes: [],
      childNodes: [html],
      matches: sel => sel.split(",").some(s => s.trim() === ".katex"),
      querySelector: () => null
    };
  };
  win.katex = {
    render(tex, target, opts) {
      renderCalls.push({ tex, macrosSnapshot: opts?.macros ? { ...opts.macros } : null, opts });
      if (opts?.macros && tex.includes("edited")) opts.macros["\\leak"] = "must-not-leak";
    },
    renderToString(tex, opts) {
      return '<span class="katex">1</span>';
    }
  };
  const classes = new Set(["katex"]);
  const host = {
    nodeType: 1,
    localName: "span",
    parentElement: null,
    classList: {
      add: (...xs) => xs.forEach(x => classes.add(x)),
      remove: (...xs) => xs.forEach(x => classes.delete(x)),
      contains: x => classes.has(x),
      [Symbol.iterator]: () => classes[Symbol.iterator]()
    },
    attributes: [],
    childNodes: [],
    firstElementChild: null,
    style: {},
    matches: sel => sel.split(",").some(s => s.trim() === ".katex"),
    querySelector: () => null,
    querySelectorAll: () => [],
    hasAttribute: () => false,
    getAttribute: () => null,
    replaceChildren(...nodes) { this.childNodes = nodes; this.firstElementChild = nodes[0] || null; }
  };

  // Site renders formula on host with valid macro, invalid non-backslash key, and function-valued entry.
  win.katex.render("\\f{x}", host, {
    macros: { "\\f": "#1f(#2)", badKey: "ignore", "\\fn": () => "ignore" }
  });
  assert.deepEqual({ ...api.macrosFor(host) }, { "\\f": "#1f(#2)" });

  host.firstElementChild = makeKatexSpan();
  await api.renderEdited(host, { tex: "edited-1 \\f{y}", display: false }, "katex", {
    output: "html", fleqn: false, leqno: false, visualSize: "1em", fontSize: "1em", mathSize: "1em", classes: [], aliases: []
  });
  host.firstElementChild = makeKatexSpan();
  await api.renderEdited(host, { tex: "edited-2 \\f{z}", display: false }, "katex", {
    output: "html", fleqn: false, leqno: false, visualSize: "1em", fontSize: "1em", mathSize: "1em", classes: [], aliases: []
  });

  assert.equal(renderCalls.length, 3);
  assert.deepEqual(renderCalls[1].macrosSnapshot, { "\\f": "#1f(#2)" });
  assert.deepEqual(renderCalls[2].macrosSnapshot, { "\\f": "#1f(#2)" });
  assert.notEqual(renderCalls[1].opts.macros, renderCalls[2].opts.macros);
  assert.deepEqual({ ...api.macrosFor(host) }, { "\\f": "#1f(#2)" });

  // Pinning stays intact even if window.katex is reassigned.
  let secondaryCalled = false;
  win.katex = {
    render() { secondaryCalled = true; },
    renderToString() { return '<span class="katex">2</span>'; }
  };
  host.firstElementChild = makeKatexSpan();
  await api.renderEdited(host, { tex: "1", display: false }, "katex", {
    output: "html", fleqn: false, leqno: false, visualSize: "1em", fontSize: "1em", mathSize: "1em", classes: [], aliases: []
  });
  assert.equal(secondaryCalled, false);
});

test("formatRenderError appends inline \\def hint for undefined control sequences only", () => {
  const api = loadApi();
  const macroErr = api.formatRenderError(new Error("KaTeX parse error: Undefined control sequence: \\f at position 0"));
  assert.equal(macroErr.includes("\\def\\f{...}"), true);
  const syntaxErr = api.formatRenderError(new Error("KaTeX parse error: Expected '}', got 'EOF'"));
  assert.equal(syntaxErr, "KaTeX parse error: Expected '}', got 'EOF'");
});

test("hitVisualBox rejects blank block margins while allowing tight visual hits and synthetic coords", () => {
  const api = loadApi();
  const makeBox = (rect, localName = "mjx-container", children = []) => ({
    nodeType: 1,
    localName,
    children,
    classList: { contains: () => false },
    matches: sel => sel.split(",").some(s => s.trim() === localName),
    querySelector: sel => children.find(c => c.matches?.(sel)) || null,
    getBoundingClientRect: () => rect
  });
  const svg = makeBox({ left: 100, top: 200, right: 260, bottom: 250, width: 160, height: 50 }, "svg");
  const block = makeBox({ left: 80, top: 195, right: 880, bottom: 255, width: 800, height: 60 }, "mjx-container", [svg]);

  assert.equal(api.hitVisualBox(block, { clientX: 180, clientY: 225 }), true);
  assert.equal(api.hitVisualBox(block, { clientX: 267, clientY: 225 }), true);
  assert.equal(api.hitVisualBox(block, { clientX: 450, clientY: 225 }), false);
  assert.equal(api.hitVisualBox(block, { clientX: 1, clientY: 1 }), true);

  const inline = makeBox({ left: 100, top: 300, right: 140, bottom: 320, width: 40, height: 20 }, "mjx-container", [
    makeBox({ left: 102, top: 301, right: 138, bottom: 319, width: 36, height: 18 }, "svg")
  ]);
  assert.equal(api.hitVisualBox(inline, { clientX: 145, clientY: 310 }), true);
});

test("KaTeX calls pass strict ignore to avoid unicode math warnings", async () => {
  const win = { addEventListener() {} };
  const api = loadApi({}, {
    window: win,
    getComputedStyle: () => ({ fontSize: "16px", backgroundColor: "rgb(255,255,255)", color: "rgb(0,0,0)", colorScheme: "light" })
  });
  const strictValues = [];
  const katexSpan = { nodeType: 1, localName: "span", matches: () => false, querySelector: () => null };
  win.katex = {
    render(_tex, _el, opts) { strictValues.push(["render", opts?.strict]); },
    renderToString(_tex, opts) { strictValues.push(["renderToString", opts?.strict]); return '<span class="katex">1</span>'; }
  };
  const classes = new Set(["katex"]);
  const host = {
    nodeType: 1,
    localName: "span",
    parentElement: null,
    classList: { add: x => classes.add(x), remove: x => classes.delete(x), contains: x => classes.has(x), [Symbol.iterator]: () => classes[Symbol.iterator]() },
    attributes: [],
    childNodes: [],
    firstElementChild: { nodeType: 1, localName: "span", classList: new Set(["katex"]), attributes: [], childNodes: [katexSpan], matches: sel => sel.includes(".katex"), querySelector: () => null },
    style: {},
    matches: sel => sel.includes(".katex"),
    querySelector: () => null,
    querySelectorAll: () => [],
    hasAttribute: () => false,
    getAttribute: () => null,
    replaceChildren() {}
  };
  await api.renderEdited(host, { tex: "x、y", display: false }, "katex", {
    output: "html", fleqn: false, leqno: false, visualSize: "1em", fontSize: "1em", mathSize: "1em", classes: [], aliases: []
  });
  assert.deepEqual(strictValues, [["renderToString", "ignore"], ["render", "ignore"]]);
});

test("mathjax 2 Render freezes editor tether during DOM teardown and closes without bouncing", async () => {
  const page = loadMathJax2Page();
  const f1 = page.mountMathJax2Formula("MathJax-Element-1", "a");
  const origText = f1.jax.Text.bind(f1.jax);
  let mode = "pause";
  let releaseTeardown;
  f1.jax.Text = newTex => {
    if (mode === "pause") {
      f1.outer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 });
      f1.outer.remove();
      return new Promise(resolve => {
        releaseTeardown = () => resolve(origText(newTex));
      });
    }
    return origText(newTex).then(() => {
      const badNode = f1.script.previousElementSibling;
      const errEl = page.makeElement("span", {}, ["MathJax_Error"]);
      errEl.textContent = "Syntax failure";
      badNode.append(errEl);
    });
  };

  page.fire("contextmenu", {
    button: 0, detail: 1, pointerId: 1, pointerType: "mouse", clientX: 1, clientY: 1,
    ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
    composedPath: () => [f1.outer], preventDefault() {}, stopImmediatePropagation() {}
  });
  const editorHost = page.documentElement.children.find(c => c.classList.contains("texpeel-editor"));
  assert.ok(editorHost);
  const initialLeft = editorHost.style.left;
  const initialTop = editorHost.style.top;
  assert.equal(editorHost.hasAttribute("data-out-of-view"), false);

  editorHost.shadowRoot.querySelector("textarea").value = "b";
  editorHost.shadowRoot.querySelector("button.primary").dispatchEvent({ type: "click" });
  await new Promise(r => setTimeout(r, 15));

  for (const obs of page.observers) obs.trigger();
  page.flushRaf();
  assert.equal(page.rafs.length, 0);
  assert.equal(editorHost.hasAttribute("data-out-of-view"), false);
  assert.equal(editorHost.style.left, initialLeft);
  assert.equal(editorHost.style.top, initialTop);

  releaseTeardown();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(editorHost.isConnected, false);
  const nextNode = f1.script.previousElementSibling;
  assert.equal(nextNode.textContent, "b");
  page.api.editHolds.get(nextNode)?.disconnect();

  mode = "error";
  page.fire("contextmenu", {
    button: 0, detail: 1, pointerId: 1, pointerType: "mouse", clientX: 1, clientY: 1,
    ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
    composedPath: () => [nextNode], preventDefault() {}, stopImmediatePropagation() {}
  });
  const errHost = page.documentElement.children.find(c => c.classList.contains("texpeel-editor"));
  assert.ok(errHost);
  errHost.shadowRoot.querySelector("textarea").value = "bad";
  errHost.shadowRoot.querySelector("button.primary").dispatchEvent({ type: "click" });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(errHost.isConnected, true);
  assert.equal(errHost.shadowRoot.querySelector("[role=alert]").hidden, false);
  assert.equal(errHost.shadowRoot.querySelector("[role=alert]").textContent, "Syntax failure");
  assert.ok(page.rafs.length > 0);
  page.flushRaf();
});
