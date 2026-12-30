/**
 * Dec 10: the look of a contract on paper. Template HTML is plain (h2/h3/h4,
 * p, ul, table); this gives every element its type, spacing and rules as
 * inline styles, because the PDF goes through Google Docs' HTML import,
 * which ignores <style> blocks. Fonts are ones Google Docs has, so the PDF
 * matches the preview.
 */

export const CONTRACT_STYLES = ['modern', 'classic', 'clean'] as const;
export type ContractStyle = (typeof CONTRACT_STYLES)[number];
export const CONTRACT_STYLE_KEY = 'contracts.style';
export const DEFAULT_CONTRACT_STYLE: ContractStyle = 'modern';

export const CONTRACT_STYLE_LABELS: Record<ContractStyle, { name: string; hint: string }> = {
  classic: { name: 'Classic', hint: 'EB Garamond: a traditional legal document.' },
  modern: { name: 'Modern', hint: 'Lora text with Montserrat headings.' },
  clean: { name: 'Clean', hint: 'Lato throughout: plain and easy to read.' },
};

export const isContractStyle = (v: unknown): v is ContractStyle => CONTRACT_STYLES.includes(v as ContractStyle);

interface Theme {
  body: string;
  head: string;
  size: number;
  line: number;
  justify: boolean;
  /** Article headings ("1. Contract Documents"). */
  h4: (accent: string) => string;
  /** Notice headings ("CN2 - Notice Required for Lien Contracts"). */
  h3: (accent: string) => string;
  /** The document title. */
  h2: (accent: string) => string;
}

const THEMES: Record<ContractStyle, Theme> = {
  classic: {
    body: "'EB Garamond',Garamond,Georgia,serif",
    head: "'EB Garamond',Garamond,Georgia,serif",
    size: 11.5,
    line: 1.4,
    justify: true,
    h2: (a) => `font-size:20pt;font-weight:normal;letter-spacing:0.12em;text-transform:uppercase;text-align:center;color:${a};margin:4pt 0 14pt 0;`,
    h3: (a) => `font-size:13pt;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;text-align:center;color:${a};margin:20pt 0 8pt 0;padding-bottom:4pt;border-bottom:0.75pt solid ${a};`,
    h4: (a) => `font-size:11.5pt;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:${a};margin:14pt 0 4pt 0;`,
  },
  modern: {
    body: 'Lora,Georgia,serif',
    head: 'Montserrat,Arial,sans-serif',
    size: 10.5,
    line: 1.45,
    justify: false,
    h2: (a) => `font-size:18pt;font-weight:bold;color:${a};margin:4pt 0 12pt 0;`,
    h3: (a) => `font-size:12pt;font-weight:bold;color:#ffffff;background:${a};padding:5pt 8pt;margin:20pt 0 8pt 0;`,
    h4: (a) => `font-size:10.5pt;font-weight:bold;color:${a};margin:14pt 0 4pt 0;padding-bottom:2pt;border-bottom:0.75pt solid #CBD3CF;`,
  },
  clean: {
    body: 'Lato,Arial,sans-serif',
    head: 'Lato,Arial,sans-serif',
    size: 10.5,
    line: 1.5,
    justify: false,
    h2: (a) => `font-size:19pt;font-weight:bold;color:#0B1A12;margin:4pt 0 12pt 0;padding-bottom:6pt;border-bottom:2pt solid ${a};`,
    h3: (a) => `font-size:12.5pt;font-weight:bold;color:${a};margin:20pt 0 8pt 0;`,
    h4: (a) => `font-size:10.5pt;font-weight:bold;color:#0B1A12;margin:14pt 0 4pt 0;`,
  },
};

const INK = '#1E2B25';
const MUTED = '#5C6B65';
const RULE = '#CBD3CF';

/** Adds a style to every opening tag of `tag` that has none (an existing style is kept, the new one goes first). */
function styleTag(html: string, tag: string, style: string) {
  return html.replace(new RegExp(`<${tag}(\\s[^>]*)?>`, 'gi'), (m, attrs = '') => {
    const has = /\sstyle\s*=\s*"([^"]*)"/i.exec(attrs);
    if (has) return `<${tag}${attrs.replace(has[0], ` style="${style}${has[1]}"`)}>`;
    return `<${tag}${attrs} style="${style}">`;
  });
}

/** The contract body with its look applied. `accent` is the branding colour. */
export function styleContract(html: string, style: ContractStyle = DEFAULT_CONTRACT_STYLE, accent = '#173326'): string {
  const t = THEMES[isContractStyle(style) ? style : DEFAULT_CONTRACT_STYLE];
  const a = /^#[0-9a-f]{3,8}$/i.test(accent) ? accent : '#173326';
  let out = String(html || '');
  // Clause numbers ("6.1", "8.3.1") stand out from the clause text.
  out = out.replace(/<p>(\d+(?:\.\d+)+)\s+/g, `<p><strong style="color:${a};">$1</strong>&nbsp;&nbsp;`);
  // The signature page and initials boxes are set in the theme's heading face, not Helvetica.
  out = out.replace(/Helvetica,\s*Arial,\s*sans-serif/g, t.head.replace(/'/g, ''));
  out = styleTag(out, 'h2', `font-family:${t.head};${t.h2(a)}`);
  // Each notice (CN2, CN4 ...) is its own form, so it starts a page. Headings that come styled (the signature block) stay where they are.
  out = out.replace(/<h3>/gi, `<h3 style="font-family:${t.head};${t.h3(a)}page-break-before:always;page-break-after:avoid;">`);
  out = styleTag(out, 'h3', `font-family:${t.head};`);
  out = styleTag(out, 'h4', `font-family:${t.head};${t.h4(a)}page-break-after:avoid;`);
  out = styleTag(out, 'p', `margin:0 0 6pt 0;${t.justify ? 'text-align:justify;' : ''}`);
  out = styleTag(out, 'ul', 'margin:0 0 6pt 0;padding-left:20pt;');
  out = styleTag(out, 'ol', 'margin:0 0 6pt 0;padding-left:20pt;');
  out = styleTag(out, 'li', 'margin:0 0 2pt 0;');
  out = styleTag(out, 'table', 'width:100%;border-collapse:collapse;margin:4pt 0 10pt 0;');
  // A row of only <th> is a column header (accent rule); a <th> beside <td>s labels its row (same rule as the row).
  const thBase = `font-family:${t.head};font-size:${t.size - 1.5}pt;font-weight:bold;letter-spacing:0.04em;text-transform:uppercase;color:${a};text-align:left;vertical-align:top;padding:5pt 8pt;`;
  out = out.replace(/<tr(\s[^>]*)?>([\s\S]*?)<\/tr>/gi, (row) => styleTag(row, 'th', `${thBase}border-bottom:${/<td[\s>]/i.test(row) ? `0.5pt solid ${RULE}` : `1pt solid ${a}`};`));
  out = styleTag(out, 'td', `vertical-align:top;padding:5pt 8pt;border-bottom:0.5pt solid ${RULE};`);
  return `<div style="font-family:${t.body};font-size:${t.size}pt;line-height:${t.line};color:${INK};">${out}</div>`;
}

/** The font the letter around the contract (date line, footer text) uses, so the page reads as one. */
export const contractFont = (style: ContractStyle = DEFAULT_CONTRACT_STYLE) => THEMES[isContractStyle(style) ? style : DEFAULT_CONTRACT_STYLE].body;
export const CONTRACT_MUTED = MUTED;
/** The same faces for an on-screen preview. */
export const CONTRACT_FONTS_CSS = 'https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400;700&family=Lora:wght@400;700&family=Montserrat:wght@500;700&family=Lato:wght@400;700&display=swap';
