'use strict';

/*
Leading Capability Requirement (UKHSA Standard):

info:
  x-leading-capability:
    type: string
    description: MUST match one of the UKHSA Business Capabilities

This custom ruleset function validates that `info.x-leading-capability`
exists and matches one of the predefined capabilities in the controlled
list below.
*/

/**
 * The controlled list of UKHSA Business Capabilities lives in
 * `ukhsaBusinessCapabilities.ts`, a plain generated data module, so a
 * capability-list refresh (via `npm run generate:capabilities`) produces a
 * clean, data-only diff that never touches this file.
 *
 * Vacuum loads each custom function as a standalone script in an isolated
 * sandbox with no local module resolution, so the `require(...)` call
 * TypeScript emits for this import would fail there if left as-is.
 * `scripts/build-vacuum-functions.mjs` inlines `ukhsaBusinessCapabilities`'s
 * exports in place of that call before the function reaches Vacuum — see
 * that script for details.
 */
import { CAPABILITIES } from './ukhsaBusinessCapabilities.js';

/**
 * Validates the `info.x-leading-capability` field against the controlled
 * list of UKHSA Business Capabilities.
 *
 * The rule's `given: $.info` resolves to the whole `info` object. Vacuum
 * does not apply the rule's `then.field` before invoking a custom function
 * (unlike Spectral), so this function extracts `x-leading-capability`
 * itself — the same workaround `isApiInfoJsonSchema.js` uses for `field:
 * schema`.
 *
 * @param targetVal - The `info` object matched by the rule's `given`.
 * @param _opts - Unused options placeholder required by the function signature.
 * @param context - Ruleset execution context; `context.path` points at `info`.
 * @returns One violation when `x-leading-capability` is missing, not a
 *          string, or not a recognised capability; otherwise an empty array.
 */
export const runRule = (
  targetVal: unknown,
  _opts: unknown,
  context: { path?: (string | number)[] } = {},
): Array<{ message: string; path?: (string | number)[] }> => {
  const basePath = Array.isArray(context.path) ? context.path : [];
  const info = (targetVal && typeof targetVal === 'object' ? targetVal : {}) as Record<string, unknown>;
  const capability = info['x-leading-capability'];

  if (typeof capability === 'string' && CAPABILITIES.includes(capability)) {
    return [];
  }

  // Point at the field itself when it's present but wrong; fall back to the
  // `info` object's own path when it's missing entirely.
  const path = capability === undefined ? basePath : [...basePath, 'x-leading-capability'];

  // Vacuum uses a custom function's own result message in place of the
  // rule's configured message, so this one message covers both "missing"
  // and "not a recognised capability" — matching the rule's `{{error}}`
  // message template in `ukhsa.oas.rules.yml`.
  return [
    {
      message:
        "Missing or wrong 'info.x-leading-capability', should be a valid UKHSA Business Capability.",
      path,
    },
  ];
};

export default runRule;
