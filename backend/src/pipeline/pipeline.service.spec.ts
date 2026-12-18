import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { INTAKE_FIELDS } from './lead-intake';
import { Repository } from 'typeorm';
import { MAX_FOLLOW_UPS, PipelineService } from './pipeline.service';
import { DealEntity, LeadEntity } from '../database/entities';
import { ProjectsService } from '../projects/projects.service';

function mockRepo<T extends object>() {
    return {
        findOneBy: jest.fn(),
        findBy: jest.fn().mockResolvedValue([]),
        find: jest.fn().mockResolvedValue([]),
        create: jest.fn((x) => x),
        save: jest.fn((x) => Promise.resolve(x)),
        remove: jest.fn((x) => Promise.resolve(x)),
    } as unknown as jest.Mocked<Repository<T>>;
}

describe('PipelineService', () => {
    let dealsRepo: jest.Mocked<Repository<DealEntity>>;
    let leadsRepo: jest.Mocked<Repository<LeadEntity>>;
    let projects: jest.Mocked<ProjectsService>;
    let service: PipelineService;

    beforeEach(() => {
        dealsRepo = mockRepo<DealEntity>();
        leadsRepo = mockRepo<LeadEntity>();
        projects = { ensureForLead: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<ProjectsService>;
        service = new PipelineService(dealsRepo, leadsRepo, projects);
    });

    describe('create', () => {
        it('rejects a supplied id that already exists instead of silently upserting onto it', async () => {
            // Regression test: creating a new lead used to silently merge its
            // data onto an unrelated existing deal whenever the client-minted id
            // collided, because save() upserts by primary key.
            dealsRepo.findOneBy.mockResolvedValue({ id: 'PL-1004' } as DealEntity);
            await expect(service.create({ id: 'PL-1004', name: 'Neon Project' })).rejects.toBeInstanceOf(ConflictException);
            expect(dealsRepo.save).not.toHaveBeenCalled();
        });

        it('does not create a Kickoff-stage project -- a brand-new, unreviewed lead has no project yet', async () => {
            // Regression test: a new lead used to get a "Kickoff" project the
            // instant it was created, before anyone had reviewed it at Project
            // Fit Review. That now only happens once the lead is actually
            // approved past that stage -- see updateStage.
            dealsRepo.findOneBy.mockResolvedValue(null);
            const deal = await service.create({ id: 'PL-2000', name: 'Neon Project' });
            expect(deal).toEqual(expect.objectContaining({ id: 'PL-2000' }));
            expect(projects.ensureForLead).not.toHaveBeenCalled();
        });
    });

    describe('new-lead notice (Dec 3: only once the form is Done)', () => {
        it('a quiet create sends nothing; announce sends the lead as it stands then', async () => {
            const hub = { broadcast: jest.fn().mockResolvedValue(undefined) };
            const svc = new PipelineService(dealsRepo, leadsRepo, projects, undefined, undefined, hub as any);
            dealsRepo.findOneBy.mockResolvedValue(null);
            leadsRepo.findOneBy.mockResolvedValue({ id: 'PL-3', leadName: 'Jo' } as any);
            await svc.create({ id: 'PL-3', name: 'Jo' }, { quiet: true });
            await new Promise((r) => setImmediate(r));
            expect(hub.broadcast).not.toHaveBeenCalled();
            leadsRepo.findOneBy.mockResolvedValue({ id: 'PL-3', leadName: 'Jo Smith', phone: '555', leadSource: 'Referral' } as any);
            expect(await svc.announce('PL-3')).toEqual({ sent: true });
            expect(hub.broadcast).toHaveBeenCalledWith('lead_new', expect.objectContaining({ title: 'New lead: Jo Smith', body: 'Source: Referral · 555' }));
        });

        it('a normal create still announces straight away', async () => {
            const hub = { broadcast: jest.fn().mockResolvedValue(undefined) };
            const svc = new PipelineService(dealsRepo, leadsRepo, projects, undefined, undefined, hub as any);
            dealsRepo.findOneBy.mockResolvedValue(null);
            leadsRepo.findOneBy.mockResolvedValue({ id: 'PL-4', leadName: 'Ann' } as any);
            await svc.create({ id: 'PL-4', name: 'Ann' });
            await new Promise((r) => setImmediate(r));
            expect(hub.broadcast).toHaveBeenCalledWith('lead_new', expect.objectContaining({ title: 'New lead: Ann' }));
        });
    });

    describe('findOne', () => {
        it('throws NotFoundException when the deal does not exist', async () => {
            dealsRepo.findOneBy.mockResolvedValue(null);
            await expect(service.findOne('PL-404')).rejects.toBeInstanceOf(NotFoundException);
        });

        it("merges in the lead's name/client/phone/email -- DealEntity no longer stores its own copy", async () => {
            // Regression test for the "Kellen Davies" / "Qamaria Coffee" / "Neon
            // Project" drift bug: these fields used to live on the deal row too,
            // written once at creation and never kept in sync with later lead
            // edits. DealEntity no longer has these columns at all -- the lead is
            // the only place they're stored.
            dealsRepo.findOneBy.mockResolvedValue({ id: 'PL-1004' } as DealEntity);
            leadsRepo.findOneBy.mockResolvedValue({
                id: 'PL-1004', leadName: 'Qamaria Coffee', businessName: '', phone: '4083481867', email: 'shaquib@example.com',
            } as LeadEntity);
            const deal = await service.findOne('PL-1004');
            expect(deal.name).toBe('Qamaria Coffee');
            expect(deal.client).toBe('Qamaria Coffee');
            expect(deal.phone).toBe('4083481867');
            expect(deal.email).toBe('shaquib@example.com');
        });

        it('prefers businessName for client when the lead has one', async () => {
            dealsRepo.findOneBy.mockResolvedValue({ id: 'PL-1' } as DealEntity);
            leadsRepo.findOneBy.mockResolvedValue({ id: 'PL-1', leadName: 'Shaquib Rahimi', businessName: 'Qamaria Coffee', phone: '', email: '' } as LeadEntity);
            const deal = await service.findOne('PL-1');
            expect(deal.name).toBe('Shaquib Rahimi');
            expect(deal.client).toBe('Qamaria Coffee');
        });

        it('returns blank name/client/phone/email rather than erroring when a deal has no matching lead', async () => {
            dealsRepo.findOneBy.mockResolvedValue({ id: 'PL-9' } as DealEntity);
            leadsRepo.findOneBy.mockResolvedValue(null);
            const deal = await service.findOne('PL-9');
            expect(deal).toEqual(expect.objectContaining({ name: '', client: '', phone: '', email: '' }));
        });
    });

    describe('findAll', () => {
        it('merges each deal with its matching lead in one batch lookup', async () => {
            dealsRepo.find.mockResolvedValue([
                { id: 'PL-1', archived: false } as DealEntity,
                { id: 'PL-2', archived: false } as DealEntity,
            ]);
            leadsRepo.findBy.mockResolvedValue([
                { id: 'PL-1', leadName: 'Fresh Name', businessName: '', phone: '', email: '' } as LeadEntity,
            ]);
            const deals = await service.findAll();
            expect(deals.find((d) => d.id === 'PL-1')?.name).toBe('Fresh Name');
            expect(deals.find((d) => d.id === 'PL-2')?.name).toBe('');
        });
    });

    describe('updateStage', () => {
        it('keeps the referral fields when moving a referred deal onto its own monitoring stage', async () => {
            const deal = {
                id: 'PL-1', stage: 'project_fit', stageIdx: 4, timeline: [],
                rejectionType: 'referred', rejectionReason: '', referredToName: 'Jane Doe', referredToCompany: 'Acme Design Co.', referredToContact: 'jane@acme.com',
            } as unknown as DealEntity;
            dealsRepo.findOneBy.mockResolvedValue(deal);
            leadsRepo.findOneBy.mockResolvedValue(null);
            const saved = await service.updateStage('PL-1', 'referred_monitoring');
            expect(saved.rejectionType).toBe('referred');
            expect(saved.referredToName).toBe('Jane Doe');
        });

        it('clears the rejection fields when a referred deal is moved back into the active pipeline', async () => {
            const deal = {
                id: 'PL-1', stage: 'referred_monitoring', stageIdx: 16, timeline: [],
                rejectionType: 'referred', rejectionReason: '', referredToName: 'Jane Doe', referredToCompany: 'Acme Design Co.', referredToContact: 'jane@acme.com',
            } as unknown as DealEntity;
            dealsRepo.findOneBy.mockResolvedValue(deal);
            leadsRepo.findOneBy.mockResolvedValue(null);
            const saved = await service.updateStage('PL-1', 'client_approval');
            expect(saved.rejectionType).toBe('');
            expect(saved.referredToName).toBe('');
        });

        it('creates the Kickoff-stage project once a lead clears Project Fit Review', async () => {
            // Regression test: a lead used to get a "Kickoff" project the
            // instant it was created. It should only appear once approved
            // past Project Fit Review (idx 4) into the next active stage.
            const deal = { id: 'PL-1', stage: 'project_fit', stageIdx: 4, timeline: [] } as unknown as DealEntity;
            dealsRepo.findOneBy.mockResolvedValue(deal);
            leadsRepo.findOneBy.mockResolvedValue(null);
            await service.updateStage('PL-1', 'site_visit');
            expect(projects.ensureForLead).toHaveBeenCalledWith(expect.objectContaining({ id: 'PL-1' }));
        });

        it('does not create a Kickoff-stage project for a move within the pre-approval stages', async () => {
            const deal = { id: 'PL-1', stage: 'new_lead', stageIdx: 0, timeline: [] } as unknown as DealEntity;
            dealsRepo.findOneBy.mockResolvedValue(deal);
            // A finished intake: every field answered or N/A.
            leadsRepo.findOneBy.mockResolvedValue(Object.fromEntries(INTAKE_FIELDS.map((f) => [f.key, 'N/A'])) as unknown as LeadEntity);
            await service.updateStage('PL-1', 'contact_attempted');
            expect(projects.ensureForLead).not.toHaveBeenCalled();
        });

        it('keeps a lead in New Lead until every intake field has an answer or N/A (holds and closing are fine)', async () => {
            dealsRepo.findOneBy.mockImplementation(async () => ({ id: 'PL-1', stage: 'new_lead', stageIdx: 0, timeline: [] }) as unknown as DealEntity);
            leadsRepo.findOneBy.mockResolvedValue({ firstName: 'Kai' } as unknown as LeadEntity);
            await expect(service.updateStage('PL-1', 'contact_attempted')).rejects.toThrow(/Finish the New Lead intake first — \d+ fields still need an answer or N\/A: Last Name/);
            await expect(service.updateStage('PL-1', 'hold_3m')).resolves.toBeTruthy();
        });

        it('does not create a Kickoff-stage project when a lead is rejected instead of approved', async () => {
            const deal = { id: 'PL-1', stage: 'project_fit', stageIdx: 4, timeline: [] } as unknown as DealEntity;
            dealsRepo.findOneBy.mockResolvedValue(deal);
            leadsRepo.findOneBy.mockResolvedValue(null);
            await service.updateStage('PL-1', 'rejected');
            expect(projects.ensureForLead).not.toHaveBeenCalled();
        });
    });

    describe('logFollowUp', () => {
        const baseDeal = () => ({ id: 'PL-1', name: 'Neon Project', client: 'Neon Project', followUps: [], timeline: [] }) as unknown as DealEntity;

        it('records an outbound attempt and numbers it', async () => {
            dealsRepo.findOneBy.mockResolvedValue(baseDeal());
            const saved = await service.logFollowUp('PL-1', { method: 'Phone', outcome: 'No answer' });
            expect((saved.followUps as any[])[0]).toEqual(expect.objectContaining({ direction: 'out', attempt: 1 }));
        });

        it('records the date it really happened when logged later, and refuses the future', async () => {
            dealsRepo.findOneBy.mockResolvedValue(baseDeal());
            const at = new Date(Date.now() - 2 * 86_400_000).toISOString();
            const saved = await service.logFollowUp('PL-1', { method: 'Called', outcome: 'Left voicemail', at });
            const e = (saved.followUps as any[])[0];
            expect(e.at).toBe(at);
            expect(e.loggedAt).toBeDefined();
            expect(String((saved.timeline as any[]).at(-1).action || (saved.timeline as any[]).at(-1).detail || JSON.stringify((saved.timeline as any[]).at(-1)))).toMatch(/ — on /);
            dealsRepo.findOneBy.mockResolvedValue(baseDeal());
            await expect(service.logFollowUp('PL-1', { method: 'Called', outcome: 'No answer', at: new Date(Date.now() + 86_400_000).toISOString() })).rejects.toBeInstanceOf(BadRequestException);
        });

        it(`blocks a ${MAX_FOLLOW_UPS + 1}th outbound attempt`, async () => {
            const deal = baseDeal();
            deal.followUps = Array.from({ length: MAX_FOLLOW_UPS }, (_, i) => ({ direction: 'out', attempt: i + 1 }));
            dealsRepo.findOneBy.mockResolvedValue(deal);
            await expect(service.logFollowUp('PL-1', { method: 'Phone', outcome: 'No answer' })).rejects.toBeInstanceOf(BadRequestException);
            expect(dealsRepo.save).not.toHaveBeenCalled();
        });

        it('does not count an inbound contact against the outbound limit', async () => {
            const deal = baseDeal();
            deal.followUps = Array.from({ length: MAX_FOLLOW_UPS }, (_, i) => ({ direction: 'out', attempt: i + 1 }));
            dealsRepo.findOneBy.mockResolvedValue(deal);
            const saved = await service.logFollowUp('PL-1', { method: 'Phone', outcome: 'Reached them', direction: 'in' });
            expect(saved.followUps).toHaveLength(MAX_FOLLOW_UPS + 1);
        });

        it('hands the deal to the assignee after the final attempt', async () => {
            const deal = baseDeal();
            deal.followUps = Array.from({ length: MAX_FOLLOW_UPS - 1 }, (_, i) => ({ direction: 'out', attempt: i + 1 }));
            dealsRepo.findOneBy.mockResolvedValue(deal);
            const saved = await service.logFollowUp('PL-1', { method: 'Email', outcome: 'No response', assignToName: 'Priya Shah', assignToId: 'U-9' });
            expect(saved.assignee).toBe('Priya Shah');
            expect(saved.status).toBe('awaiting_pm');
        });
    });

    describe('setRejection', () => {
        const baseDeal = () => ({ id: 'PL-1', name: 'Neon Project', client: 'Neon Project', timeline: [] }) as unknown as DealEntity;

        it('records an internal rejection with the right fields and timeline text', async () => {
            dealsRepo.findOneBy.mockResolvedValue(baseDeal());
            const saved = await service.setRejection('PL-1', { rejectionType: 'internal' });
            expect(saved.rejectionType).toBe('internal');
            expect((saved.timeline as any[])[0].action).toBe('We passed');
        });

        it('still records a one-word reason and note when one is sent (older screens)', async () => {
            dealsRepo.findOneBy.mockResolvedValue(baseDeal());
            const saved = await service.setRejection('PL-1', { rejectionType: 'client', lossReason: 'timeline', rejectionReason: 'Went with another firm' });
            expect(saved.rejectionType).toBe('client');
            expect(saved.lossReason).toBe('Timeline');
            expect((saved.timeline as any[])[0].action).toBe('Cancelled — Timeline: Went with another firm');
        });

        it('takes Cancelled on its own (the why comes separately) and keeps an earlier note; a bad one-word reason is still refused', async () => {
            dealsRepo.findOneBy.mockResolvedValue({ ...baseDeal(), rejectionReason: 'Bank pulled out' } as any);
            const saved = await service.setRejection('PL-1', { rejectionType: 'client' });
            expect(saved.rejectionReason).toBe('Bank pulled out');
            expect((saved.timeline as any[])[0].action).toBe('Cancelled');
            dealsRepo.findOneBy.mockResolvedValue(baseDeal());
            await expect(service.setRejection('PL-1', { rejectionType: 'client', lossReason: 'Other' })).rejects.toThrow(/note/);
        });

        it('records a referral with the referred-to contact fields and a matching timeline entry', async () => {
            dealsRepo.findOneBy.mockResolvedValue(baseDeal());
            const saved = await service.setRejection('PL-1', {
                rejectionType: 'referred', referredToName: 'Jane Doe', referredToCompany: 'Acme Design Co.', referredToContact: 'jane@acme.com',
            });
            expect(saved.rejectionType).toBe('referred');
            expect(saved.referredToName).toBe('Jane Doe');
            expect(saved.referredToCompany).toBe('Acme Design Co.');
            expect(saved.referredToContact).toBe('jane@acme.com');
            expect((saved.timeline as any[])[0].action).toBe('Referred to Jane Doe, Acme Design Co. (jane@acme.com)');
        });
    });
});
