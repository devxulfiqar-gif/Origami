import { cleanLetterheads, fillFields, imageOf, readLetterheads, renderPart, standardTemplate, templateFor } from './letterhead-templates';
import type { Branding } from './letterhead';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const brand = { companyName: 'Acme <Build>', tagline: '', logoDataUrl: PNG, accentColor: '#123456', address: '1 Main St', phone: '', email: 'hi@acme.test', website: '' } as Branding;

describe('letterhead templates', () => {
  it('starts with the standard letterhead when nothing is saved', () => {
    const s = readLetterheads(null);
    expect(s.templates.map((t) => t.id)).toEqual(['standard']);
    expect(templateFor(s, 'estimate').id).toBe('standard');
  });

  it('cleans what the builder sends: unknown blocks, bad images, bad colours and stale assignments are dropped', () => {
    const s = cleanLetterheads({
      templates: [{ id: 'a', name: '  ', header: [{ layout: '1-1', background: 'red;x', slots: [
        [{ type: 'script' }, { type: 'image', image: 'javascript:alert(1)' }, { type: 'image', image: PNG, height: 999 }],
        [{ type: 'text', text: '{company}', color: '#abc', size: 100 }],
        [{ type: 'text', text: 'extra slot' }],
      ] }], footer: [] }],
      assign: { estimate: 'a', rfi: 'gone', bogus: 'a' },
    });
    const row = s.templates[0].header[0];
    expect(s.templates[0].name).toBe('Letterhead 1');
    expect(row.background).toBeUndefined();
    expect(row.slots).toHaveLength(2);
    expect(row.slots[0]).toHaveLength(1);
    expect(row.slots[0][0].height).toBe(160);
    expect(row.slots[1][0]).toMatchObject({ color: '#abc', size: 36 });
    expect(s.assign).toEqual({ estimate: 'a' });
  });

  it('refuses two letterheads with the same id', () => {
    expect(() => cleanLetterheads({ templates: [{ id: 'x' }, { id: 'x' }] })).toThrow();
  });

  it('fills fields and tidies separators left by empty ones', () => {
    expect(fillFields('{address} · {phone} · {email}', { address: 'A', phone: '', email: 'E' })).toBe('A · E');
    expect(fillFields('{phone} · {email}\n{website}', { email: 'E' })).toBe('E');
  });

  it('renders tables with escaped text and the logo embedded for documents', () => {
    const html = renderPart(standardTemplate(), 'header', { brand, values: { company: brand.companyName, address: '1 Main St', email: 'hi@acme.test' }, target: 'doc' });
    expect(html).toContain('<table');
    expect(html).toContain('Acme &lt;Build&gt;');
    expect(html).toContain(`src="${PNG}"`);
    expect(html).toContain('#123456');
    expect(html).not.toMatch(/position:|display:\s*flex/);
  });

  it('links images for emails instead of embedding them', () => {
    const html = renderPart(standardTemplate(), 'header', { brand, values: {}, target: 'email', imageUrl: (t, b) => `https://x/api/brand/letterhead/${t}/${b}` });
    expect(html).toContain('src="https://x/api/brand/letterhead/standard/logo"');
    expect(html).not.toContain('data:image');
  });

  it('finds a block image for the public link, and only image blocks', () => {
    const s = cleanLetterheads({ templates: [{ id: 't', header: [{ layout: '1', slots: [[{ id: 'pic', type: 'image', image: PNG }, { id: 'tx', type: 'text', text: 'x' }]] }] }] });
    expect(imageOf(s, brand, 't', 'pic')).toBe(PNG);
    expect(imageOf(s, brand, 't', 'tx')).toBeNull();
    expect(imageOf(s, brand, 't', 'logo')).toBe(PNG);
  });
});

describe('letters with a letterhead', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildLetterHtml } = require('./letterhead');
  it('uses the given header and footer instead of the built-in ones, on the About Us page too', () => {
    const html = buildLetterHtml({ brand: { ...brand, aboutUsText: 'We build.', team: [] }, title: 'T', body: '<p>Hi</p>', includeAboutUs: true, letterhead: { header: '<div id="LH-H"></div>', footer: '<div id="LH-F"></div>' } });
    expect(html).toContain('LH-H');
    expect(html.match(/LH-F/g)).toHaveLength(2);
    expect(html).not.toContain('border-bottom:3px solid');
  });
  it('keeps the built-in letterhead without one', () => {
    const html = buildLetterHtml({ brand: { ...brand, team: [] }, title: 'T', body: '<p>Hi</p>' });
    expect(html).toContain('border-bottom:3px solid');
  });
});

describe('estimates, change orders and RFIs with a letterhead', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { changeOrderHtml } = require('../finance/co.document');
  const { rfiDocumentHtml } = require('../rfis/rfi.document');
  const lh = { header: '<div id="LH-H"></div>', footer: '<div id="LH-F"></div>' };
  it('a change order puts its own heading under the letterhead, without the built-in company block', () => {
    const html = changeOrderHtml({ number: 'CO-1', title: 'Add outlet', total: 10, items: [] }, { companyName: 'Acme Co', address: '1 Main' }, 'P', lh);
    expect(html.indexOf('LH-H')).toBeLessThan(html.indexOf('CHANGE ORDER'));
    expect(html).toContain('LH-F');
    expect(html).not.toContain('<b style="font-size:13pt;color:#0B1A12">Acme Co</b>');
  });
  it('an RFI keeps its title and number under the letterhead', () => {
    const html = rfiDocumentHtml({ number: 'RFI-7', status: 'open', subject: 'S', question: 'Q', cc: [], notes: [] }, { name: 'P' }, 'Acme Co', lh);
    expect(html.indexOf('LH-H')).toBeLessThan(html.indexOf('Request for Information'));
    expect(html).toContain('RFI-7');
    expect(html).toContain('LH-F');
  });
});

describe('reports with a letterhead', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { bundleHtml } = require('../client-approvals/bundle');
  const lh = { header: '<div id="LH-H"></div>', footer: '<div id="LH-F"></div>' };
  it('an approvals bundle has the letterhead above its title and the footer at the end', () => {
    const html = bundleHtml({ number: 'AP-1', title: 'Finishes', items: [] }, 'HOM Café', 'Acme Co', lh);
    expect(html.indexOf('LH-H')).toBeLessThan(html.indexOf('AP-1'));
    expect(html.indexOf('LH-F')).toBeGreaterThan(html.indexOf('signed electronically'));
    expect(html).not.toContain('Acme Co ·');
  });
});
