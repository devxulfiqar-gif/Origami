import { DEFAULT_CONTRACT_STYLE, contractFont, isContractStyle, styleContract } from './contract-style';
import { RENOVATION_TEMPLATE } from './renovation-template';

describe('contract style', () => {
  it('defaults to Modern', () => {
    expect(DEFAULT_CONTRACT_STYLE).toBe('modern');
    expect(contractFont()).toContain('Lora');
    expect(isContractStyle('nope')).toBe(false);
  });

  it('styles every heading, paragraph and table cell inline', () => {
    const out = styleContract(RENOVATION_TEMPLATE.html, 'modern', '#173326');
    expect(out).not.toMatch(/<(h2|h3|h4|p|td|th|table|li)>/);
    expect(out).toContain('font-family:Montserrat');
  });

  it('starts each notice on a new page, but not the signature block', () => {
    const out = styleContract('<h3>CN2 - Notice</h3><h3 style="margin:0">Signatures</h3>', 'classic');
    expect(out).toMatch(/<h3 style="[^"]*page-break-before:always[^"]*">CN2/);
    expect(out).toMatch(/<h3 style="font-family:[^"]*margin:0">Signatures/);
  });

  it('keeps an existing style and sets clause numbers apart', () => {
    const out = styleContract('<p>6.1 Work</p><table style="width:50%;"><tr><th>Owner</th></tr><tr><th>Sum</th><td>$1</td></tr></table>', 'clean', '#112233');
    expect(out).toContain('<strong style="color:#112233;">6.1</strong>');
    expect(out).toMatch(/<table style="[^"]*width:50%;">/);
    expect(out).toMatch(/<th style="[^"]*border-bottom:1pt solid #112233;">Owner/);
    expect(out).toMatch(/<th style="[^"]*border-bottom:0.5pt solid #CBD3CF;">Sum/);
  });

  it('ignores a bad accent colour', () => {
    expect(styleContract('<h2>T</h2>', 'modern', 'red;x')).toContain('#173326');
  });
});
