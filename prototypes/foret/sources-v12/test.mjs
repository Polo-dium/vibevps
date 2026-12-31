// Exécuter la logique réelle dans un DOM minimal sans GPU.
import * as three from "three";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
export function tester(code) {
  const contexte = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
  const elements = new Map();
  function element() {
    return {
      style: {},
      firstElementChild: { style: {} },
      getContext: () => contexte,
    };
  }
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
    createElement: element,
    body: { appendChild() {} },
  };
  const T = {
    ...three,
    ShaderChunk: { ...three.ShaderChunk },
    WebGLRenderer: class {
      domElement = element();
      setSize() {}
      setPixelRatio() {}
      setAnimationLoop() {}
    },
  };
  const simulation = code.replace(/import \* as T from ["']three["'];/, "");
  const suite = readFileSync("parcours.js", "utf8");
  new Function(
    "T",
    "document",
    "assert",
    "getComputedStyle",
    "innerWidth",
    "innerHeight",
    "devicePixelRatio",
    '"use strict";let onresize,onblur,onkeyup,onkeydown;\n' +
      simulation +
      "\n" +
      suite,
  )(T, document, assert, () => ({ display: "block" }), 720, 390, 1);
}
