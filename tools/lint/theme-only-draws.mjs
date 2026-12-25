import path from "node:path";

/** What a theme may use besides its own code: the language itself, and nothing of the browser. */
const ALLOWED_GLOBALS = new Set(
  (
    "undefined NaN Infinity isNaN isFinite parseInt parseFloat Object Array Map Set WeakMap " +
    "Number String Boolean Symbol Math JSON Error TypeError RangeError " +
    "Uint8Array Uint8ClampedArray Uint16Array Uint32Array Int32Array Float32Array Float64Array"
  ).split(" "),
);

/**
 * Keeps a theme away from the sound, the storage and the page (docs/decisions/0009-themes.md):
 * it may import only from src/themes, never on demand, and use no global of the browser. A
 * list of what is allowed, because a list of what is forbidden always misses something.
 *
 * @type {import("eslint").Rule.RuleModule}
 */
export const themeOnlyDraws = {
  meta: {
    type: "problem",
    messages: {
      outside: "A theme imports only from src/themes, with a relative path.",
      onDemand: "A theme loads nothing on demand: it would be missing offline.",
      global: "A theme only draws: `{{name}}` is not for it. Use what the scene is given.",
      canvas: "A theme doesn't touch elements: draw with what `kit.surface` returns.",
      random: "Math.random gives another picture each time: use `hash` or `noise` of the kit.",
    },
    schema: [],
  },
  create(context) {
    const themes = path.join(context.cwd, "src", "themes") + path.sep;
    function checkSource({ source }) {
      if (!source) return;
      const file = path.resolve(path.dirname(context.filename), String(source.value));
      if (!String(source.value).startsWith(".") || !file.startsWith(themes)) {
        context.report({ node: source, messageId: "outside" });
      }
    }
    return {
      ImportDeclaration: checkSource,
      ExportNamedDeclaration: checkSource,
      ExportAllDeclaration: checkSource,
      ImportExpression: (node) => context.report({ node, messageId: "onDemand" }),
      MemberExpression(node) {
        const name = node.computed ? node.property.value : node.property.name;
        if (name === "canvas" || name === "ownerDocument") {
          context.report({ node: node.property, messageId: "canvas" });
        }
        if (name === "random" && node.object.name === "Math") {
          context.report({ node, messageId: "random" });
        }
      },
      "Program:exit"(node) {
        const scope = context.sourceCode.getScope(node);
        const builtIn = scope.variables.filter((variable) => variable.defs.length === 0);
        for (const { identifier } of [
          ...scope.through,
          ...builtIn.flatMap((variable) => variable.references),
        ]) {
          if (ALLOWED_GLOBALS.has(identifier.name)) continue;
          context.report({
            node: identifier,
            messageId: "global",
            data: { name: identifier.name },
          });
        }
      },
    };
  },
};
