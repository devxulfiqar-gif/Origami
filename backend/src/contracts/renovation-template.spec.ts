import { MERGE_FIELDS, SAMPLE_MERGE, mergeContract, unfilledFields, countInitials } from './contract-types';
import { RENOVATION_TEMPLATE } from './renovation-template';

describe('General Renovation contract template', () => {
  const html = RENOVATION_TEMPLATE.html;
  it('uses only fields Origami knows', () => {
    const known = new Set(MERGE_FIELDS.map(([k]) => k));
    expect(unfilledFields(html).filter((k) => !known.has(k))).toEqual([]);
  });
  it('carries none of the source document’s codes or hard-typed details', () => {
    expect(html).not.toMatch(/<<|Apogee|Menlo|1053650|650\.761|2023/i);
  });
  it('fills from a project, leaving only what is typed in per contract', () => {
    const merged = mergeContract(html, { ...SAMPLE_MERGE, 'contract.date': 'December 10, 2026', 'company.name': 'Origami Design + Build', 'company.address': '1 Main St', 'company.license': '123', 'company.phone': '555', 'company.email': 'a@b.co' });
    expect(unfilledFields(merged)).toEqual([]);
    expect(countInitials(html)).toBeGreaterThan(0);
  });
  it('is a GC template', () => { expect(RENOVATION_TEMPLATE.type).toBe('gc'); });
});
