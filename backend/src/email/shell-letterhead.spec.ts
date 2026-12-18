import { emailShell, loadEmailBrand } from './shell';

const settings = (over: Record<string, string | null> = {}) => ({
  getMany: async () => ({ 'brand.companyName': 'Acme Co', 'brand.accentColor': '#123456', 'brand.logoDataUrl': 'data:image/png;base64,iVBORw0KGgo=' }),
  get: async (k: string) => over[k] ?? null,
  baseUrl: async () => over.base ?? 'https://app.example.com',
}) as any;

describe('emails with the letterhead', () => {
  it('draws the email letterhead with its logo by link, not the coloured band', async () => {
    const brand = await loadEmailBrand(settings());
    const html = emailShell({ brand, eyebrow: 'Reminder', title: 'Hi', body: '<p>x</p>', footer: 'f' });
    expect(html).toContain('src="https://app.example.com/api/brand/letterhead/standard/logo"');
    expect(html).not.toContain('data:image');
    expect(html).not.toContain('background:#123456;padding:22px 28px');
    expect(html).toContain('Reminder');
  });

  it('keeps the coloured band when the web address is unknown (links to pictures would break)', async () => {
    const brand = await loadEmailBrand(settings({ base: '' }));
    expect(brand.letterhead).toBeUndefined();
    expect(emailShell({ brand, eyebrow: 'E', title: 'T', body: '', footer: '' })).toContain('background:#123456;padding:22px 28px');
  });

  it('keeps the coloured band for a settings stand-in without the letterhead reads', async () => {
    const brand = await loadEmailBrand({ getMany: async () => ({}) } as any);
    expect(brand.letterhead).toBeUndefined();
  });
});
