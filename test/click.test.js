"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "content.js"), "utf8");

function loadClickPage() {
  const listeners = new Map();
  function listen(type, fn) {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(fn);
  }
  class ClassList {
    constructor(names) { this.names = [...names]; }
    contains(name) { return this.names.includes(name); }
    add(...names) { for (const name of names) if (!this.contains(name)) this.names.push(name); }
    remove(...names) { this.names = this.names.filter(name => !names.includes(name)); }
    [Symbol.iterator]() { return this.names[Symbol.iterator](); }
  }
  function make(localName, attrs = {}, classes = []) {
    return {
      nodeType: 1,
      localName,
      attrs: { ...attrs },
      classList: new ClassList(classes),
      parentElement: null,
      parentNode: null,
      previousElementSibling: null,
      childNodes: [],
      children: [],
      isConnected: true,
      isContentEditable: false,
      hidden: false,
      style: {},
      className: classes.join(" "),
      getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null; },
      setAttribute(name, value) { this.attrs[name] = String(value); },
      matches(selector) {
        return selector.split(",").some(part => {
          part = part.trim();
          if (part.startsWith(".")) return this.classList.contains(part.slice(1));
          const role = part.match(/^\[role="([^"]+)"\]$/);
          if (role) return this.getAttribute("role") === role[1];
          if (part.startsWith("[")) return false;
          const tag = part.split(/[.:[#]/)[0];
          return Boolean(tag) && this.localName === tag;
        });
      },
      closest(selector) {
        for (let node = this; node; node = node.parentElement) if (node.matches?.(selector)) return node;
        return null;
      },
      querySelector(selector) {
        for (const child of this.children) {
          if (child.matches?.(selector)) return child;
          const nested = child.querySelector?.(selector);
          if (nested) return nested;
        }
        return null;
      },
      getRootNode() { return { host: null }; },
      getBoundingClientRect() { return { left: 10, top: 20, width: 30, height: 16, right: 40, bottom: 36 }; },
      attachShadow() { return { adoptedStyleSheets: [], append() {} }; },
      append() {},
      remove() {}
    };
  }
  function adopt(parent, child) {
    child.parentElement = parent;
    child.parentNode = parent;
    child.previousElementSibling = parent.children.at(-1) ?? null;
    parent.childNodes.push(child);
    parent.children.push(child);
  }
  const copied = [];
  const documentElement = make("html");
  const body = make("body");
  adopt(documentElement, body);
  let selection = { isCollapsed: true, rangeCount: 0, removeAllRanges() {} };
  const sandbox = {
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3, DOCUMENT_FRAGMENT_NODE: 11 },
    ShadowRoot: class {},
    console,
    setTimeout() {},
    clearTimeout() {},
    innerWidth: 800,
    innerHeight: 600,
    CSSStyleSheet: class { replaceSync() {} },
    getComputedStyle() {
      return {
        backgroundColor: "rgba(0, 0, 0, 0)",
        color: "rgb(0, 0, 0)",
        colorScheme: "light",
        overflowX: "visible",
        overflowY: "visible",
        contain: "none",
        display: "block",
        getPropertyValue() { return ""; }
      };
    },
    navigator: { clipboard: { writeText(text) { copied.push(text); return Promise.resolve(); } } },
    window: {
      addEventListener(type, fn) { listen(type, fn); },
      getSelection() { return selection; }
    },
    document: {
      addEventListener() {},
      documentElement,
      body,
      createElement() { return make("span"); },
      getElementById() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    }
  };
  vm.runInNewContext(source, sandbox, { filename: "content.js" });
  return {
    copied,
    body,
    make,
    adopt,
    setSelection(next) { selection = next; },
    fire(type, event) {
      for (const fn of listeners.get(type) || []) fn(event);
    }
  };
}

function clickEvent(target) {
  return {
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
    preventDefault() { this.defaultPrevented = true; },
    stopImmediatePropagation() { this.stopped = true; }
  };
}

test("clicking a formula copies its bare source", async () => {
  const page = loadClickPage();
  const formula = page.make("span", { "data-latex": "a+b" }, ["katex"]);
  page.adopt(page.body, formula);
  page.fire("pointerdown", clickEvent(formula));
  const click = clickEvent(formula);
  page.fire("click", click);
  await Promise.resolve();
  assert.equal(click.defaultPrevented, true);
  assert.deepEqual(page.copied, ["a+b"]);
});

test("a formula inside role=button keeps the control's click", async () => {
  const page = loadClickPage();
  const button = page.make("div", { role: "button" });
  const formula = page.make("span", { "data-latex": "a+b" }, ["katex"]);
  page.adopt(page.body, button);
  page.adopt(button, formula);
  page.fire("pointerdown", clickEvent(formula));
  const click = clickEvent(formula);
  page.fire("click", click);
  await Promise.resolve();
  assert.notEqual(click.defaultPrevented, true);
  assert.deepEqual(page.copied, []);
});

test("Alt+Click copies formula with LaTeX delimiters", async () => {
  const page = loadClickPage();
  const inline = page.make("span", { "data-latex": "a+b" }, ["katex"]);
  const block = page.make("span", { "data-latex": "c+d" }, ["katex-display"]);
  page.adopt(page.body, inline);
  page.adopt(page.body, block);

  page.fire("pointerdown", clickEvent(inline));
  page.fire("click", { ...clickEvent(inline), altKey: true });
  page.fire("pointerdown", clickEvent(block));
  page.fire("click", { ...clickEvent(block), altKey: true });
  await Promise.resolve();
  assert.deepEqual(page.copied, ["$a+b$", "$$\nc+d\n$$"]);
});

test("contextmenu keeps an active selection that covers the formula", () => {
  const page = loadClickPage();
  const formula = page.make("span", { "data-latex": "a+b" }, ["katex"]);
  page.adopt(page.body, formula);
  let cleared = false;
  page.setSelection({
    isCollapsed: false,
    rangeCount: 1,
    getRangeAt: () => ({ intersectsNode: node => node === formula }),
    removeAllRanges() { cleared = true; }
  });
  const menu = clickEvent(formula);
  page.fire("contextmenu", menu);
  assert.notEqual(menu.defaultPrevented, true);
  assert.equal(cleared, false);
});

test("clicking and Alt+clicking Wikipedia Parsoid MathML copies LaTeX, chem, and sibling data-mw", async () => {
  const page = loadClickPage();
  const inline = page.make("math", {
    "data-mw": JSON.stringify({ name: "math", attrs: {}, body: { extsrc: "f(x) = e^{-x^2}" } })
  }, ["mwe-math-element", "mwe-math-element-inline"]);
  const block = page.make("math", {
    display: "block",
    "data-mw": JSON.stringify({ name: "math", attrs: { display: "block" }, body: { extsrc: "\\int_{-\\infty}^\\infty e^{-x^2}\\,dx = \\sqrt{\\pi}" } })
  }, ["mwe-math-element", "mwe-math-element-block"]);
  const chemPlain = page.make("math", {
    "data-mw": JSON.stringify({ name: "chem", attrs: {}, body: { extsrc: "H2O" } })
  }, ["mwe-math-element", "mwe-math-element-inline"]);
  const chemWrapped = page.make("math", {
    "data-mw": JSON.stringify({ name: "chem", attrs: {}, body: { extsrc: "\\ce{CO2}" } })
  }, ["mwe-math-element", "mwe-math-element-inline"]);

  const wrapper = page.make("div");
  const siblingMeta = page.make("span", {
    about: "#mwt1366",
    "data-mw": JSON.stringify({ name: "math", attrs: { qid: "Q35875" }, body: { extsrc: "{\\displaystyle E = mc^2}" } })
  });
  const sharedMath = page.make("math", { about: "#mwt1366" }, ["mwe-math-element", "mwe-math-element-inline"]);
  page.adopt(wrapper, siblingMeta);
  page.adopt(wrapper, sharedMath);

  for (const node of [inline, block, chemPlain, chemWrapped, wrapper]) page.adopt(page.body, node);

  for (const [node, altKey] of [[inline, false], [inline, true], [block, true], [chemPlain, false], [chemWrapped, false], [sharedMath, false]]) {
    page.fire("pointerdown", clickEvent(node));
    page.fire("click", { ...clickEvent(node), altKey });
  }
  await Promise.resolve();
  assert.deepEqual(page.copied, [
    "f(x) = e^{-x^2}",
    "$f(x) = e^{-x^2}$",
    "$$\n\\int_{-\\infty}^\\infty e^{-x^2}\\,dx = \\sqrt{\\pi}\n$$",
    "\\ce{H2O}",
    "\\ce{CO2}",
    "E = mc^2"
  ]);
});

test("clicking Wikipedia client-side MathJax mjx-container resolves sibling a11y MathML source", async () => {
  const page = loadClickPage();

  const blockA11y = page.make("span", {}, ["mwe-math-mathml-a11y"]);
  const blockMath = page.make("math", {
    display: "block",
    "data-mw": JSON.stringify({ name: "math", attrs: { display: "block" }, body: { extsrc: "\\int_{-\\infty}^\\infty e^{-x^2}\\,dx" } })
  }, ["mwe-math-element", "mwe-math-element-block", "mathjax_ignore"]);
  page.adopt(blockA11y, blockMath);
  const blockMjx = page.make("mjx-container", { jax: "SVG", display: "true" }, ["MathJax"]);
  page.adopt(page.body, blockA11y);
  page.adopt(page.body, blockMjx);

  const inlineA11y = page.make("span", {}, ["mwe-math-mathml-a11y"]);
  const inlineMath = page.make("math", {
    "data-mw": JSON.stringify({ name: "math", attrs: {}, body: { extsrc: "e^{-x^2}" } })
  }, ["mwe-math-element", "mwe-math-element-inline", "mathjax_ignore"]);
  page.adopt(inlineA11y, inlineMath);
  const inlineMjx = page.make("mjx-container", { jax: "SVG" }, ["MathJax"]);
  page.adopt(page.body, inlineA11y);
  page.adopt(page.body, inlineMjx);

  const sharedWrapper = page.make("div");
  const sharedMeta = page.make("span", {
    about: "#mwt99",
    "data-mw": JSON.stringify({ name: "math", attrs: { qid: "Q35875" }, body: { extsrc: "{\\displaystyle E = mc^2}" } })
  });
  const sharedA11y = page.make("span", {}, ["mwe-math-mathml-a11y"]);
  const sharedMath = page.make("math", { about: "#mwt99" }, ["mwe-math-element", "mwe-math-element-inline", "mathjax_ignore"]);
  page.adopt(sharedA11y, sharedMath);
  const sharedMjx = page.make("mjx-container", { jax: "SVG" }, ["MathJax"]);
  page.adopt(sharedWrapper, sharedMeta);
  page.adopt(sharedWrapper, sharedA11y);
  page.adopt(sharedWrapper, sharedMjx);
  page.adopt(page.body, sharedWrapper);

  for (const [node, altKey] of [[blockMjx, false], [blockMjx, true], [inlineMjx, false], [inlineMjx, true], [sharedMjx, false]]) {
    page.fire("pointerdown", clickEvent(node));
    page.fire("click", { ...clickEvent(node), altKey });
  }
  await Promise.resolve();
  assert.deepEqual(page.copied, [
    "\\int_{-\\infty}^\\infty e^{-x^2}\\,dx",
    "$$\n\\int_{-\\infty}^\\infty e^{-x^2}\\,dx\n$$",
    "e^{-x^2}",
    "$e^{-x^2}$",
    "E = mc^2"
  ]);
});
