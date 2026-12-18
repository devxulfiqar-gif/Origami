import { deliverableOnly, isUndeliverable } from './reserved';

describe('isUndeliverable', () => {
  it('spots reserved example and test domains', () => {
    expect(isUndeliverable('demo-client@origami.example')).toBe(true);
    expect(isUndeliverable('Demo <a@example.com>')).toBe(true);
    expect(isUndeliverable('x@foo.test')).toBe(true);
    expect(isUndeliverable('x@thing.invalid')).toBe(true);
  });
  it('leaves real domains alone', () => {
    expect(isUndeliverable('ops@origamidb.com')).toBe(false);
    expect(isUndeliverable('a@myexample.com')).toBe(false);
    expect(isUndeliverable('a@example.co')).toBe(false);
  });
  it('filters a list', () => {
    expect(deliverableOnly('a@origamidb.com, b@origami.example')).toBe('a@origamidb.com');
    expect(deliverableOnly('b@origami.example')).toBe('');
  });
});

import { decodeSnippet } from './gmail';
describe('decodeSnippet', () => {
  it('decodes Gmail’s escaped preview text', () => {
    expect(decodeSnippet('It&#39;s here &amp; ready &lt;ok&gt; &quot;yes&quot; &#x2014;')).toBe('It\'s here & ready <ok> "yes" —');
    expect(decodeSnippet(undefined)).toBe('');
  });
});
