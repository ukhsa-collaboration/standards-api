import testRule, { DiagnosticSeverity } from '../__helpers__/vacuum-helper.js';

const message =
  "Missing or wrong 'info.x-leading-capability', should be a valid UKHSA Business Capability.";

testRule(['must-have-info-leading-capability'], [
  {
    name: 'valid: info.x-leading-capability matches a known capability',
    document: `
openapi: 3.0.0
info:
  title: Sample API
  version: 1.0.0
  x-leading-capability: Advice Management
paths: {}
`,
    errors: [],
  },
  {
    name: 'invalid: info.x-leading-capability missing',
    document: `
openapi: 3.0.0
info:
  title: Sample API
  version: 1.0.0
paths: {}
`,
    errors: [
      {
        severity: DiagnosticSeverity.Warning,
        message,
      },
    ],
  },
  {
    name: 'invalid: info.x-leading-capability not in controlled list',
    document: `
openapi: 3.0.0
info:
  title: Sample API
  version: 1.0.0
  x-leading-capability: Not A Real Capability
paths: {}
`,
    errors: [
      {
        severity: DiagnosticSeverity.Warning,
        message,
      },
    ],
  },
]);
