import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const srcDir = path.join(projectRoot, 'dist', 'cjs', 'functions');
const outDir = path.join(projectRoot, 'dist', 'functions');

const header = '// Vacuum-compatible wrapper generated from compiled functions\n';

// Used only here, at build time in plain Node, to resolve sibling modules
// below and to probe whether a compiled file exports a callable rule
// function. None of this runs inside Vacuum's sandbox.
const requireFn = createRequire(import.meta.url);
const LOCAL_REQUIRE_RE = /require\((['"])(\.\.?\/[^'"]+)\1\)/g;

/**
 * Vacuum loads each custom function as a standalone script with no local
 * module resolution, so a compiled function that `require()`s a sibling
 * file (e.g. a generated data module such as `ukhsaBusinessCapabilities.js`)
 * would fail to load there. Replace every such relative `require(...)` call
 * with a literal of that sibling's actual exported value, so the final
 * script is fully self-contained.
 *
 * This only rewrites relative requires (`./foo`, `../foo`); requires of
 * packages are left untouched (and would fail the same way if present —
 * Vacuum's sandbox has no npm resolution either).
 */
function inlineLocalRequires(code, fileDir) {
  return code.replace(LOCAL_REQUIRE_RE, (fullMatch, _quote, relPath) => {
    const resolved = path.resolve(fileDir, relPath);
    const mod = requireFn(resolved);
    return JSON.stringify(mod);
  });
}

async function buildVacuumFunctions() {
  await mkdir(outDir, { recursive: true });

  // Keep TypeScript declarations in dist/functions and only refresh runtime wrappers.
  const existingOutEntries = await readdir(outDir).catch(() => []);
  await Promise.all(
    existingOutEntries
      .filter((file) => file.endsWith('.js'))
      .map((file) => rm(path.join(outDir, file), { force: true })),
  );

  const entries = (await readdir(srcDir)).filter((file) => file.endsWith('.js'));
  if (entries.length === 0) {
    throw new Error(`No compiled functions found in ${srcDir}. Run the TypeScript build first.`);
  }

  // `tsc -p tsconfig.vacuum.json` emits CommonJS, but the root package.json
  // sets `"type": "module"`, so plain `require()` of these `.js` files would
  // otherwise be rejected as ESM. Mark this subtree CommonJS so `requireFn`
  // below (and `inlineLocalRequires`'s sibling lookups) can load them.
  await writeFile(path.join(projectRoot, 'dist', 'cjs', 'package.json'), '{"type":"commonjs"}\n', 'utf8');

  for (const file of entries) {
    const name = path.basename(file, '.js');
    const filePath = path.join(srcDir, file);

    // Pure data modules (no `runRule`/`default` function export) exist only
    // to be inlined into other functions above; they are not themselves
    // usable Vacuum functions, so skip emitting a wrapper for them.
    const exported = requireFn(filePath);
    const exportsCallable =
      typeof exported.runRule === 'function' || typeof exported.default === 'function';
    if (!exportsCallable) {
      continue;
    }

    const rawCode = await readFile(filePath, 'utf8');
    const code = inlineLocalRequires(rawCode, srcDir);
    const indented = code
      .split('\n')
      .map((line) => `  ${line}`)
      .join('\n');

    const wrapped = `${header}(function () {
  var exports = {};
  var module = { exports: exports };
${indented}
  var fn = module.exports.runRule || module.exports.default || exports.runRule || exports.default;
  var schemaFn = module.exports.getSchema || exports.getSchema;

  globalThis.getSchema =
    typeof schemaFn === 'function'
      ? schemaFn
      : function () {
          return { name: '${name}', description: '' };
        };

  // Functions return Spectral-style path arrays, but Vacuum decodes a result's path as a
  // JSONPath string and rejects the whole result set otherwise. An empty path is dropped so
  // Vacuum falls back to the location the rule's \`given\` matched.
  var toJsonPath = function (segments) {
    return '$' + segments
      .map(function (segment) {
        if (typeof segment === 'number') {
          return '[' + segment + ']';
        }
        var key = String(segment);
        return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key)
          ? '.' + key
          : "['" + key.replace(/\\\\/g, '\\\\\\\\').replace(/'/g, "\\\\'") + "']";
      })
      .join('');
  };

  globalThis.runRule = function (input) {
    var opts =
      (typeof context === 'object' && context && context.ruleAction && context.ruleAction.functionOptions) || {};
    var ctx = typeof context === 'undefined' ? {} : context;
    var results = typeof fn === 'function' ? fn(input, opts, ctx) : [];
    return (results || []).map(function (result) {
      if (!result || !Array.isArray(result.path)) {
        return result;
      }
      var converted = Object.assign({}, result);
      if (result.path.length > 0) {
        converted.path = toJsonPath(result.path);
      } else {
        delete converted.path;
      }
      return converted;
    });
  };

  globalThis['${name}'] = globalThis.runRule;
})();\n`;

    await writeFile(path.join(outDir, file), wrapped, 'utf8');
  }

  // Clean up the intermediate CJS output to avoid publishing extra artifacts.
  await rm(path.join(projectRoot, 'dist', 'cjs'), { recursive: true, force: true });
}

buildVacuumFunctions().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
