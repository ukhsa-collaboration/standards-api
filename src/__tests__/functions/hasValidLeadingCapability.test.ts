import runRule from '../../functions/hasValidLeadingCapability.js';

const invalidMessage =
  "Missing or wrong 'info.x-leading-capability', should be a valid UKHSA Business Capability.";

describe('hasValidLeadingCapability', () => {
  it('returns no results when the capability exists in the controlled list', () => {
    const result = runRule(
      { title: 'Example', 'x-leading-capability': 'Advice Management' },
      {},
      { path: ['info'] },
    );

    expect(result).toEqual([]);
  });

  it('returns an error pointing at the field when the capability is not recognised', () => {
    const result = runRule(
      { title: 'Example', 'x-leading-capability': 'Unknown Capability' },
      {},
      { path: ['info'] },
    );

    expect(result).toEqual([
      {
        message: invalidMessage,
        path: ['info', 'x-leading-capability'],
      },
    ]);
  });

  it('returns an error pointing at `info` when the field is missing entirely', () => {
    const result = runRule({ title: 'Example' }, {}, { path: ['info'] });

    expect(result).toEqual([
      {
        message: invalidMessage,
        path: ['info'],
      },
    ]);
  });

  it('returns an error when the target is not an object', () => {
    const result = runRule(undefined, {}, {});

    expect(result).toEqual([
      {
        message: invalidMessage,
        path: [],
      },
    ]);
  });
});
