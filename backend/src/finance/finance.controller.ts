import { FundingService } from './funding.service';
import { SubInvoicesService } from './sub-invoices.service';
import { BadRequestException, Body, ForbiddenException, Controller, Delete, Get, Headers, Param, Post, Put, Query, Res, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { SubInvoiceBookService } from './sub-invoice-book.service';
import { sendBytes } from './portal.controller';
import type { Response } from 'express';
import { Readable } from 'stream';
import { Tiers } from '../auth/guards/roles.decorator';
import { AuthService } from '../auth/auth.service';
import { AttachmentsService, MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from '../google/attachments.service';
import { AddLinkDto } from '../tasks/dto/update-task.dto';
import { ManpowerAccess } from '../manpower/manpower-access.service';
import type { TaskAttachment } from '../database/task.types';
import { FinancialsService, type FinRights } from './financials.service';
import { InvoicesService } from './invoices.service';
import { ChangeOrdersService } from './change-orders.service';
import { ChangeEventsService } from './change-events.service';
import { ReimbursablesService } from './reimbursables.service';
import { RetentionService } from './retention.service';
import { FinanceHubService } from './finance-hub.service';
import { CostsService } from './costs.service';
import { ProjectSubsService } from './project-subs.service';
import { ReportsService } from './reports.service';
import { ProjectScope } from '../auth/project-scope.interceptor';
import { EstimateLetterService } from './estimate-letter.service';
import { EstimateSetupService } from './estimate-setup.service';
import { BidPackagesService } from './bid-packages.service';
import { EstimatesService } from './estimates.service';
import { EstimateStatementsService } from './estimate-statements.service';
import { ProjectAccessService } from '../auth/project-access.service';

const kindOf = (k: string) => {
  if (k !== 'phase' && k !== 'task' && k !== 'project') throw new BadRequestException('Unknown item.');
  return k as 'phase' | 'task' | 'project';
};

/**
 * Project financials. Bodies are read as plain objects and validated field by
 * field in the services (money, percentages, versions), since most edits are
 * partial updates of a few fields.
 */
@Tiers('internal')
@UseInterceptors(ProjectScope)
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly fin: FinancialsService,
    private readonly invoices: InvoicesService,
    private readonly cos: ChangeOrdersService,
    private readonly reimbs: ReimbursablesService,
    private readonly retention: RetentionService,
    private readonly hub: FinanceHubService,
    private readonly access: ManpowerAccess,
    private readonly costs: CostsService,
    private readonly reports: ReportsService,
    private readonly subs: ProjectSubsService,
    private readonly events: ChangeEventsService,
    private readonly estimates: EstimatesService,
    private readonly statements: EstimateStatementsService,
    private readonly letters: EstimateLetterService,
    private readonly setup: EstimateSetupService,
    private readonly bidPackages: BidPackagesService,
    private readonly projectAccess: ProjectAccessService,
    private readonly authService: AuthService,
    private readonly subInvoices: SubInvoicesService,
    private readonly attachmentsSvc: AttachmentsService,
    private readonly funding: FundingService,
    private readonly book: SubInvoiceBookService,
  ) {}

  /** Which projects the caller may read, for copying an estimate from another project. */
  private async canSee(a?: string) {
    const allowed = await this.projectAccess.allowedIds(await this.authService.verify(a));
    return (projectId: number) => allowed === 'all' || allowed.has(projectId);
  }

  private actor(a?: string) { return this.access.actor(a); }

  @Get('access') async rights(@Headers('authorization') a?: string) { return this.fin.rights(await this.actor(a)); }
  @Get('brand') async brand(@Headers('authorization') a?: string) { return this.fin.brand(await this.actor(a)); }

  // --- across projects
  @Get('portfolio') async portfolio(@Headers('authorization') a?: string) { return this.hub.portfolio(await this.actor(a)); }
  @Get('billing') async billing(@Query('months') months?: string, @Headers('authorization') a?: string) { return this.hub.billing(await this.actor(a), Number(months) || 6); }
  @Get('collections') async collections(@Query('months') months?: string, @Headers('authorization') a?: string) { return this.hub.collections(await this.actor(a), Number(months) || 6); }
  @Get('approvals') async pending(@Headers('authorization') a?: string) { return this.hub.pending(await this.actor(a)); }
  @Get('audit') async audit(@Query() q: any, @Headers('authorization') a?: string) { return this.hub.audit(await this.actor(a), q || {}); }
  /** One page of the change order log (?projectId= for one project), with its summary cards. */
  @Get('change-orders/page') async cosPage(@Query() q: Record<string, string>, @Headers('authorization') a?: string) {
    const pid = Number(q.projectId);
    return this.cos.page(Number.isFinite(pid) && pid > 0 ? pid : undefined, await this.actor(a), q);
  }
  @Get('change-orders') async allCos(@Headers('authorization') a?: string) { return this.cos.all(await this.actor(a)); }
  @Get('reimbursables') async allReimbs(@Headers('authorization') a?: string) { return this.reimbs.all(await this.actor(a)); }

  // --- a project
  @Get('projects/:id') async overview(@Param('id') id: string, @Headers('authorization') a?: string) { return this.fin.overview(Number(id), await this.actor(a)); }
  @Put('projects/:id') async settings(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.fin.saveSettings(Number(id), dto, await this.actor(a)); }
  @Post('projects/:id/milestones') async milestone(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.fin.addMilestone(Number(id), dto, await this.actor(a)); }
  // --- estimates (the prime contract built like the team's sheet)
  @Get('projects/:id/estimates') async estimateList(@Param('id') id: string, @Headers('authorization') a?: string) { return this.estimates.list(Number(id), await this.actor(a)); }
  @Post('projects/:id/estimates') async estimateNew(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.create(Number(id), dto || {}, await this.actor(a), await this.canSee(a)); }
  @Get('projects/:id/estimates-rollup') async estimatesRollup(@Param('id') id: string, @Query('ids') ids: string, @Headers('authorization') a?: string) { return this.estimates.rollup(Number(id), String(ids || '').split(','), await this.actor(a)); }
  @Get('projects/:id/estimates-compare') async estimatesCompare(@Param('id') id: string, @Query('ids') ids: string, @Headers('authorization') a?: string) { return this.estimates.compareAcross(Number(id), String(ids || '').split(',').filter(Boolean), await this.actor(a)); }
  /** Nov 19: valid for Financials -> Precon, and its subcontracted lines by sub. */
  @Put('projects/:id/estimates/:eid/tags') async estimateTags(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.setTags(Number(id), eid, dto || {}, await this.actor(a)); }
  @Put('projects/:id/estimates/:eid/valid') async estimateValid(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.setValid(Number(id), eid, !!dto?.valid, await this.actor(a)); }
  @Get('projects/:id/estimates/:eid/sub-lines') async estimateSubLines(@Param('id') id: string, @Param('eid') eid: string, @Headers('authorization') a?: string) { return this.estimates.subLines(Number(id), eid, await this.actor(a)); }
  @Get('projects/:id/estimates/:eid') async estimate(@Param('id') id: string, @Param('eid') eid: string, @Headers('authorization') a?: string) { return this.estimates.get(Number(id), eid, await this.actor(a)); }
  @Put('projects/:id/estimates/:eid') async estimateSettings(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.saveSettings(Number(id), eid, dto || {}, await this.actor(a)); }
  @Put('projects/:id/estimates/:eid/sheet') async estimateSheet(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.saveSheet(Number(id), eid, dto || {}, await this.actor(a)); }
  @Post('projects/:id/estimates/:eid/sent') async estimateSent(@Param('id') id: string, @Param('eid') eid: string, @Headers('authorization') a?: string) { return this.estimates.markSent(Number(id), eid, await this.actor(a)); }
  @Post('projects/:id/estimates/:eid/revise') async estimateRevise(@Param('id') id: string, @Param('eid') eid: string, @Headers('authorization') a?: string) { return this.estimates.revise(Number(id), eid, await this.actor(a)); }
  @Get('projects/:id/estimates/:eid/pdf') async estimatePdf(@Param('id') id: string, @Param('eid') eid: string, @Res() res: Response, @Headers('authorization') a?: string) {
    const { pdf, filename } = await this.letters.pdf(Number(id), eid, await this.actor(a));
    res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `inline; filename="${filename.replace(/"/g, '')}"`);
    res.end(pdf);
  }
  @Get('projects/:id/estimates/:eid/xlsx') async estimateXlsx(@Param('id') id: string, @Param('eid') eid: string, @Res() res: Response, @Headers('authorization') a?: string) {
    const { buffer, filename } = await this.letters.xlsx(Number(id), eid, await this.actor(a));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`);
    res.end(buffer);
  }
  @Get('projects/:id/estimates/:eid/setup') async estimateSetup(@Param('id') id: string, @Param('eid') eid: string, @Headers('authorization') a?: string) { return this.setup.preview(Number(id), eid, await this.actor(a)); }
  @Post('projects/:id/estimates/:eid/setup') async estimateSetupRun(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.setup.apply(Number(id), eid, dto || {}, await this.actor(a)); }
  @Post('projects/:id/estimates/:eid/accepted') async estimateAccepted(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.setup.markAccepted(Number(id), eid, dto || {}, await this.actor(a)); }
  /** Nov 19: bid packages across projects (GC & Sub Prequalify & RFP), editing one, suggested subs, answering a sub's question. */
  @Get('bid-packages') async bidPackagesAll(@Headers('authorization') a?: string) { return this.bidPackages.all(await this.actor(a)); }
  @Put('projects/:id/bid-packages/:pid') async bidPackageUpdate(@Param('id') id: string, @Param('pid') pid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.bidPackages.update(Number(id), pid, dto || {}, await this.actor(a)); }
  @Get('projects/:id/bid-packages/:pid/suggest') async bidPackageSuggest(@Param('id') id: string, @Param('pid') pid: string, @Headers('authorization') a?: string) { return this.bidPackages.suggest(Number(id), pid, await this.actor(a)); }
  @Post('projects/:id/bid-packages/:pid/invites/:iid/questions/:qid/answer') async bidAnswer(@Param('id') id: string, @Param('pid') pid: string, @Param('iid') iid: string, @Param('qid') qid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.bidPackages.answer(Number(id), pid, iid, qid, String(dto?.answer || ''), await this.actor(a)); }
  @Get('projects/:id/estimates/:eid/bid-packages') async bidPackageList(@Param('id') id: string, @Param('eid') eid: string, @Headers('authorization') a?: string) { return this.bidPackages.list(Number(id), eid, await this.actor(a)); }
  @Post('projects/:id/estimates/:eid/bid-packages') async bidPackageNew(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.bidPackages.create(Number(id), eid, dto || {}, await this.actor(a)); }
  @Post('projects/:id/bid-packages/:pid/invite') async bidInvite(@Param('id') id: string, @Param('pid') pid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.bidPackages.invite(Number(id), pid, dto || {}, await this.actor(a)); }
  @Post('projects/:id/bid-packages/:pid/use/:iid') async bidUse(@Param('id') id: string, @Param('pid') pid: string, @Param('iid') iid: string, @Headers('authorization') a?: string) { return this.bidPackages.useBid(Number(id), pid, iid, await this.actor(a)); }
  @Post('projects/:id/estimates/:eid/send') async estimateSend(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.letters.send(Number(id), eid, dto || {}, await this.actor(a)); }
  @Get('projects/:id/estimates/:eid/compare/:other') async estimateCompare(@Param('id') id: string, @Param('eid') eid: string, @Param('other') other: string, @Headers('authorization') a?: string) { return this.estimates.compare(Number(id), eid, other, await this.actor(a)); }
  @Post('projects/:id/estimates/:eid/copy-scopes') async estimateCopyScopes(@Param('id') id: string, @Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.copyScopes(Number(id), eid, dto || {}, await this.actor(a), await this.canSee(a)); }
  @Get('estimates-all') async estimatesAll(@Headers('authorization') a?: string) { return this.estimates.allEstimates(await this.actor(a)); }
  @Get('estimate-source/:eid') async estimateSource(@Param('eid') eid: string, @Headers('authorization') a?: string) { return this.estimates.sourceSheet(eid, await this.actor(a), await this.canSee(a)); }
  @Get('estimate-strategy-map') async strategyMap(@Headers('authorization') a?: string) { return this.estimates.strategyMapPlan(await this.actor(a)); }
  @Post('estimate-strategy-map') async strategyMapApply(@Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.applyStrategyMap(dto?.confirm === true, await this.actor(a)); }
  @Get('estimate-statements') async statementList(@Query('csiCodeId') csi?: string, @Headers('authorization') a?: string) { return this.statements.list(await this.actor(a), csi === undefined ? undefined : csi || null); }
  @Get('estimate-statements/suggestions') async statementSuggestions(@Query('csiCodeId') csi?: string, @Query('kind') kind?: string, @Headers('authorization') a?: string) { return this.statements.suggestions(await this.actor(a), csi || null, kind || ''); }
  @Post('estimate-statements') async statementNew(@Body() dto: any, @Headers('authorization') a?: string) { return this.statements.create(dto || {}, await this.actor(a)); }
  @Put('estimate-statements/:sid') async statementSave(@Param('sid') sid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.statements.update(sid, dto || {}, await this.actor(a)); }
  @Delete('estimate-statements/:sid') async statementDelete(@Param('sid') sid: string, @Headers('authorization') a?: string) { return this.statements.remove(sid, await this.actor(a)); }
  @Get('estimate-templates') async templates(@Headers('authorization') a?: string) { return this.estimates.templates(await this.actor(a)); }
  @Post('estimate-templates') async templateNew(@Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.createTemplate(dto || {}, await this.actor(a), await this.canSee(a)); }
  @Get('estimate-templates/:eid') async template(@Param('eid') eid: string, @Headers('authorization') a?: string) { return this.estimates.get(0, eid, await this.actor(a)); }
  @Put('estimate-templates/:eid') async templateSettings(@Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.saveSettings(0, eid, dto || {}, await this.actor(a)); }
  @Put('estimate-templates/:eid/sheet') async templateSheet(@Param('eid') eid: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.estimates.saveSheet(0, eid, dto || {}, await this.actor(a)); }
  @Delete('estimate-templates/:eid') async templateDelete(@Param('eid') eid: string, @Headers('authorization') a?: string) { return this.estimates.remove(0, eid, await this.actor(a)); }
  @Delete('projects/:id/estimates/:eid') async estimateDelete(@Param('id') id: string, @Param('eid') eid: string, @Headers('authorization') a?: string) { return this.estimates.remove(Number(id), eid, await this.actor(a)); }
  @Get('projects/:id/activity') async activity(@Param('id') id: string, @Headers('authorization') a?: string) { return this.fin.activity(Number(id), await this.actor(a)); }
  @Get('projects/:id/invoices') async invoiceList(@Param('id') id: string, @Headers('authorization') a?: string) { return this.invoices.list(Number(id), await this.actor(a)); }
  /** Nov 17: a draft for pre-construction / design fees from an estimate (outside the contract value). */
  @Post('projects/:id/invoices/precon') async preconDraft(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.createPreconDraft(Number(id), dto || {}, await this.actor(a)); }
  @Post('projects/:id/invoices') async draft(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.createDraft(Number(id), dto, await this.actor(a)); }
  @Get('projects/:id/payments') async payments(@Param('id') id: string, @Headers('authorization') a?: string) { return this.invoices.projectPayments(Number(id), await this.actor(a)); }
  // --- change events -> CORs -> PCCO -> CCOs (Oct 26 review notes)
  @Get('change-events') async allEvents(@Query('projectId') projectId: string, @Headers('authorization') a?: string) { return this.events.list(Number(projectId) || null, await this.actor(a)); }
  @Post('projects/:id/change-events') async newEvent(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.events.create(Number(id), dto || {}, await this.actor(a)); }
  @Get('change-events/:id') async event(@Param('id') id: string, @Headers('authorization') a?: string) { return this.events.get(id, await this.actor(a)); }
  @Put('change-events/:id') async updateEvent(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.events.update(id, dto || {}, await this.actor(a)); }
  @Post('change-events/:id/pco') async sendPco(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.events.sendPco(id, dto || {}, await this.actor(a)); }
  @Post('change-events/:id/directive') async directive(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.events.directive(id, dto || {}, await this.actor(a)); }
  @Post('change-events/:id/cors') async addCor(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.events.addCor(id, dto || {}, await this.actor(a)); }
  @Put('cors/:id') async priceCor(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.events.priceCor(id, dto || {}, await this.actor(a)); }
  @Post('cors/:id/:decision') async decideCor(@Param('id') id: string, @Param('decision') decision: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.events.decideCor(id, decision, dto?.note, await this.actor(a)); }
  @Post('pccos') async makePcco(@Body() dto: any, @Headers('authorization') a?: string) { return this.events.makePcco(dto || {}, await this.actor(a)); }
  @Get('ccos') async ccos(@Query('projectId') projectId: string, @Headers('authorization') a?: string) { return this.events.listCcos(Number(projectId) || null, await this.actor(a)); }
  @Post('ccos/:id/:action') async actCco(@Param('id') id: string, @Param('action') action: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.events.actCco(id, action, dto || {}, await this.actor(a)); }

  @Get('projects/:id/change-orders') async cosOf(@Param('id') id: string, @Headers('authorization') a?: string) { return this.cos.list(Number(id), await this.actor(a)); }
  @Post('projects/:id/change-orders') async newCo(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.cos.create(Number(id), dto, await this.actor(a)); }
  @Get('projects/:id/reimbursables') async reimbsOf(@Param('id') id: string, @Headers('authorization') a?: string) { return this.reimbs.list(Number(id), await this.actor(a)); }
  @Post('projects/:id/reimbursables') async newReimb(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.reimbs.create(Number(id), dto, await this.actor(a)); }
  @Get('projects/:id/retention') async retentionOf(@Param('id') id: string, @Headers('authorization') a?: string) { return this.retention.overview(Number(id), await this.actor(a)); }
  @Post('projects/:id/retention/releases') async requestRelease(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.retention.request(Number(id), dto, await this.actor(a)); }

  // --- job cost
  /** The project's Subcontractors tab: any staff member; amounts only with cost rights. */
  @Get('projects/:id/subcontractors') async subsOf(@Param('id') id: string, @Headers('authorization') a?: string) { return this.subs.list(Number(id), await this.actor(a)); }
  @Get('projects/:id/costs') async costsOf(@Param('id') id: string, @Headers('authorization') a?: string) { return this.costs.overview(Number(id), await this.actor(a)); }
  @Post('projects/:id/budget-lines') async budgetLine(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.costs.saveBudgetLine(Number(id), dto, await this.actor(a)); }
  @Delete('budget-lines/:id') async removeBudgetLine(@Param('id') id: string, @Headers('authorization') a?: string) { return this.costs.removeBudgetLine(id, await this.actor(a)); }
  @Put('projects/:id/forecasts') async forecast(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.costs.setForecast(Number(id), dto, await this.actor(a)); }
  @Post('projects/:id/commitments') async commitment(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.costs.saveCommitment(Number(id), dto, await this.actor(a)); }
  // Fixed routes under commitments/:id must come before commitments/:id/:action, or that one catches them.
  @Post('commitments/:id/release-retention') async releaseRetention(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.subInvoices.releaseRetention(id, dto || {}, await this.actor(a)); }
  @Post('commitments/:id/approver') async setApprover(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.book.setApprover(id, dto || {}, await this.actor(a)); }
  @Get('commitments/:id/sub-bills-migration') async migrationPreview(@Param('id') id: string, @Headers('authorization') a?: string) { return this.book.migrationPreview(id, await this.actor(a)); }
  @Post('commitments/:id/sub-bills-migration') async migrationApply(@Param('id') id: string, @Headers('authorization') a?: string) { return this.book.migrationApply(id, await this.actor(a)); }
  @Post('commitments/:id/sub-bills-migration/undo') async migrationUndo(@Param('id') id: string, @Query('dryRun') dry: string, @Headers('authorization') a?: string) { return this.book.migrationUndo(id, await this.actor(a), dry === '1'); }
  @Post('commitments/:id/:action') async commitmentStep(@Param('id') id: string, @Param('action') action: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.costs.commitmentStep(id, action, dto || {}, await this.actor(a)); }
  @Post('projects/:id/cost-entries') async costEntry(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.costs.saveEntry(Number(id), dto, await this.actor(a)); }
  // Funding sources (Batch 6).
  @Get('projects/:id/funding') async fundingView(@Param('id') id: string, @Headers('authorization') a?: string) { return this.funding.view(Number(id), await this.actor(a)); }
  @Post('projects/:id/funding') async fundingSave(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.funding.save(Number(id), dto || {}, await this.actor(a)); }
  @Delete('funding/:id') async fundingRemove(@Param('id') id: string, @Headers('authorization') a?: string) { return this.funding.remove(id, await this.actor(a)); }
  @Post('projects/:id/funding/assign') async fundingAssign(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.funding.assign(Number(id), dto || {}, await this.actor(a)); }

  // Sub invoices and lien releases (Batch 6).
  @Get('projects/:id/sub-invoices') async subInvoiceList(@Param('id') id: string, @Headers('authorization') a?: string) { return this.subInvoices.forProject(Number(id), await this.actor(a)); }
  @Post('lien-releases/:id') async markRelease(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.subInvoices.markRelease(id, dto || {}, await this.actor(a)); }
  @Get('lien-releases/:id/file') async releaseFile(@Param('id') id: string, @Res() res: Response, @Headers('authorization') a?: string) {
    const r = await this.fin.rights(await this.actor(a));
    if (!r.viewProfitability && !r.manageCosts && !r.approveCosts) throw new ForbiddenException('Your role can’t open lien releases.');
    const att = await this.subInvoices.releaseFile(id);
    const file = await this.attachmentsSvc.download(att, false);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(att.name)}"`);
    Readable.fromWeb(file.body as any).pipe(res);
  }
  @Post('sub-invoices/:id/retention') async subInvoiceRetention(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.subInvoices.setRetention(id, Number(dto?.pct), await this.actor(a)); }

  // Dec 29: one invoice per sub bill -- the project's list, staff acting as the client, and moving older records.
  @Get('projects/:id/sub-bills') async subBills(@Param('id') id: string, @Headers('authorization') a?: string) { return this.book.forProject(Number(id), await this.actor(a)); }
  @Get('sub-bills/:id') async subBill(@Param('id') id: string, @Headers('authorization') a?: string) { return this.book.one(id, { party: 'staff', actor: await this.actor(a) }); }
  @Post('sub-bills/:id/approve') async subBillApprove(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.book.approve({ party: 'staff', actor: await this.actor(a) }, id, dto?.comment); }
  @Post('sub-bills/:id/return') async subBillReturn(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.book.returnForChanges({ party: 'staff', actor: await this.actor(a) }, id, dto || {}); }
  @Post('sub-bills/:id/lines/:lineId/comment') async subBillComment(@Param('id') id: string, @Param('lineId') lineId: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.book.lineComment({ party: 'staff', actor: await this.actor(a) }, id, lineId, dto?.text); }
  @Post('sub-bills/:id/payment')
  @UseInterceptors(FileInterceptor('proof', { limits: { fileSize: 10 * 1024 * 1024 } }))
  async subBillPay(@Param('id') id: string, @Body() dto: any, @UploadedFile() file: any, @Headers('authorization') a?: string) { return this.book.recordPayment({ party: 'staff', actor: await this.actor(a) }, id, dto || {}, file); }
  @Post('sub-bills/:id/link') async subBillLink(@Param('id') id: string, @Headers('authorization') a?: string) { return this.book.resendLink(id, await this.actor(a)); }
  @Get('sub-bills/:id/pdf') async subBillPdf(@Param('id') id: string, @Res() res: Response, @Headers('authorization') a?: string) {
    const { pdf, filename } = await this.book.pdf(id, { party: 'staff', actor: await this.actor(a) });
    sendBytes(res, pdf, 'application/pdf', filename);
  }
  @Get('sub-bills/:id/proof') async subBillProof(@Param('id') id: string, @Res() res: Response, @Headers('authorization') a?: string) {
    const f = await this.book.proof(id, { party: 'staff', actor: await this.actor(a) });
    sendBytes(res, f.data, f.mimeType, f.name);
  }
  @Get('projects/:id/sub-bills-migration') async migrationList(@Param('id') id: string, @Headers('authorization') a?: string) { return this.book.migrationCandidates(Number(id), await this.actor(a)); }

  @Post('cost-entries/:id/:action') async costEntryStep(@Param('id') id: string, @Param('action') action: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.costs.entryStep(id, action, dto || {}, await this.actor(a)); }

  // --- reports
  @Get('reports/wip') async wip(@Headers('authorization') a?: string) { return this.reports.wip(await this.actor(a)); }
  @Get('reports/ar-aging') async aging(@Query('asOf') asOf: string, @Headers('authorization') a?: string) { return this.reports.arAging(await this.actor(a), asOf); }
  @Get('reports/budget-vs-actual') async bva(@Query('projectId') projectId: string, @Headers('authorization') a?: string) { return this.reports.budgetVsActual(await this.actor(a), projectId ? Number(projectId) : undefined); }
  @Get('reports/change-orders') async coRegister(@Headers('authorization') a?: string) { return this.reports.changeOrderRegister(await this.actor(a)); }
  @Get('reports/retention') async retentionReport(@Headers('authorization') a?: string) { return this.reports.retention(await this.actor(a)); }
  @Get('reports/contract-vs-invoiced') async contractReport(@Headers('authorization') a?: string) { return this.reports.contractVsInvoiced(await this.actor(a)); }
  @Get('reports/cash-forecast') async cash(@Query('months') months: string, @Headers('authorization') a?: string) { return this.reports.cashForecast(await this.actor(a), Number(months) || 6); }

  // --- items
  @Put('items/:kind/:id') async item(@Param('kind') kind: string, @Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) {
    const k = kindOf(kind);
    if (k === 'project') throw new BadRequestException('Project values are set in the project’s financial settings.');
    return this.fin.updateItem(k, id, dto, await this.actor(a));
  }
  @Post('items/:kind/:id/progress') async progress(@Param('kind') kind: string, @Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) {
    return this.fin.reportProgress(kindOf(kind), id, dto, await this.actor(a));
  }
  @Post('items/:kind/:id/progress/approve') async approve(@Param('kind') kind: string, @Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) {
    return this.fin.approveProgress(kindOf(kind), id, dto, await this.actor(a));
  }
  @Get('items/:kind/:id/progress') async history(@Param('kind') kind: string, @Param('id') id: string, @Headers('authorization') a?: string) {
    return this.fin.progressHistory(kindOf(kind), id, await this.actor(a));
  }
  @Get('items/:kind/:id/invoices') async itemInvoices(@Param('kind') kind: string, @Param('id') id: string, @Headers('authorization') a?: string) {
    return this.fin.itemInvoices(kindOf(kind), id, await this.actor(a));
  }

  // --- invoices and payments
  @Get('invoices/:id') async invoice(@Param('id') id: string, @Headers('authorization') a?: string) { return this.invoices.get(id, await this.actor(a)); }
  @Put('invoices/:id') async updateDraft(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.updateDraft(id, dto, await this.actor(a)); }
  @Delete('invoices/:id') async removeDraft(@Param('id') id: string, @Headers('authorization') a?: string) { return this.invoices.removeDraft(id, await this.actor(a)); }
  @Post('invoices/:id/issue') async issue(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.issue(id, dto, await this.actor(a)); }
  @Post('invoices/:id/void') async void(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.void(id, dto, await this.actor(a)); }
  @Post('invoices/:id/request-approval') async requestApproval(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.requestApproval(id, dto, await this.actor(a)); }
  @Post('invoices/:id/approve') async approveInvoice(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.approve(id, dto, await this.actor(a)); }
  @Post('invoices/:id/return') async returnDraft(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.returnDraft(id, dto, await this.actor(a)); }
  @Post('invoices/:id/credit') async credit(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.createCredit(id, dto, await this.actor(a)); }
  @Post('invoices/:id/payments') async pay(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.recordPayment(id, dto, await this.actor(a)); }
  @Post('payments/:id/void') async voidPayment(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.invoices.voidPayment(id, dto, await this.actor(a)); }

  // --- change orders
  @Get('change-orders/:id') async co(@Param('id') id: string, @Headers('authorization') a?: string) { return this.cos.get(id, await this.actor(a)); }
  @Get('change-orders/:id/impact') async coImpact(@Param('id') id: string, @Headers('authorization') a?: string) { return this.cos.impact(id, await this.actor(a)); }
  @Put('change-orders/:id') async updateCo(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.cos.update(id, dto, await this.actor(a)); }
  @Delete('change-orders/:id') async removeCo(@Param('id') id: string, @Headers('authorization') a?: string) { return this.cos.remove(id, await this.actor(a)); }
  @Post('change-orders/:id/:action') async actCo(@Param('id') id: string, @Param('action') action: string, @Body() dto: any, @Headers('authorization') a?: string) {
    return this.cos.act(id, action, dto || {}, await this.actor(a));
  }

  // --- reimbursables
  @Get('reimbursables/receipt-check') async receiptCheck(@Query() q: any, @Headers('authorization') a?: string) { return this.reimbs.checkReceipt(q || {}, await this.actor(a)); }
  @Get('reimbursables/:id') async reimb(@Param('id') id: string, @Headers('authorization') a?: string) { return this.reimbs.get(id, await this.actor(a)); }
  @Put('reimbursables/:id') async updateReimb(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.reimbs.update(id, dto, await this.actor(a)); }
  @Delete('reimbursables/:id') async removeReimb(@Param('id') id: string, @Headers('authorization') a?: string) { return this.reimbs.remove(id, await this.actor(a)); }
  @Post('reimbursables/:id/decision') async decideReimb(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.reimbs.decide(id, dto, await this.actor(a)); }

  // --- retention
  @Post('retention-releases/:id/decision') async decideRelease(@Param('id') id: string, @Body() dto: any, @Headers('authorization') a?: string) { return this.retention.decide(id, dto, await this.actor(a)); }
  @Post('retention-releases/:id/bill') async billRelease(@Param('id') id: string, @Headers('authorization') a?: string) { return this.retention.bill(id, await this.actor(a)); }
}

/** What a documents controller needs from the service that owns the record. */
export interface FileOwner {
  addAttachments(id: string, files: any[], actor: any): Promise<TaskAttachment[]>;
  addLink(id: string, name: string, url: string, actor: any): Promise<TaskAttachment[]>;
  removeAttachment(id: string, attId: string): Promise<TaskAttachment[]>;
  attachment(id: string, attId: string): Promise<TaskAttachment>;
}

/**
 * Documents on a financial record (invoices, change orders, receipts), on the
 * same routes the shared Attachments component uses for its other scopes.
 */
export abstract class FinanceFilesBase {
  constructor(
    protected readonly fin: FinancialsService,
    protected readonly auth: AuthService,
    protected readonly attachments: AttachmentsService,
    protected readonly access: ManpowerAccess,
  ) {}

  protected abstract owner(): FileOwner;
  protected abstract right: keyof FinRights;

  private async manage(a?: string) {
    const actor = await this.access.actor(a);
    if (!(await this.fin.rights(actor))[this.right]) throw new BadRequestException("Your role doesn't allow changing these documents.");
  }

  @Post(':id/attachments')
  @UseInterceptors(FilesInterceptor('files', MAX_FILES_PER_UPLOAD, { limits: { fileSize: MAX_FILE_BYTES } }))
  async upload(@Param('id') id: string, @UploadedFiles() files: any[], @Headers('authorization') a?: string) {
    await this.manage(a);
    return this.owner().addAttachments(id, files, await this.auth.requireActor(a));
  }

  @Post(':id/attachments/link')
  async link(@Param('id') id: string, @Body() dto: AddLinkDto, @Headers('authorization') a?: string) {
    await this.manage(a);
    return this.owner().addLink(id, dto.name ?? '', dto.url, await this.auth.actor(a));
  }

  @Delete(':id/attachments/:attId')
  async remove(@Param('id') id: string, @Param('attId') attId: string, @Headers('authorization') a?: string) {
    await this.manage(a);
    return this.owner().removeAttachment(id, attId);
  }

  @Get(':id/attachments/:attId/content')
  async content(@Param('id') id: string, @Param('attId') attId: string, @Query('thumb') thumb: string, @Res() res: Response) {
    const att = await this.owner().attachment(id, attId);
    const file = await this.attachments.download(att, thumb === '1');
    const inline = AttachmentsService.inlineSafe(file.mimeType);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(att.name)}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    Readable.fromWeb(file.body).pipe(res);
  }
}

@Tiers('internal')
@Controller('finance-invoices')
export class FinanceInvoiceFilesController extends FinanceFilesBase {
  protected right: keyof FinRights = 'prepareInvoice';
  constructor(private readonly invoices: InvoicesService, fin: FinancialsService, auth: AuthService, attachments: AttachmentsService, access: ManpowerAccess) {
    super(fin, auth, attachments, access);
  }
  protected owner() { return this.invoices; }
}

@Tiers('internal')
@Controller('finance-change-orders')
export class FinanceChangeOrderFilesController extends FinanceFilesBase {
  protected right: keyof FinRights = 'editChangeOrders';
  constructor(private readonly cos: ChangeOrdersService, fin: FinancialsService, auth: AuthService, attachments: AttachmentsService, access: ManpowerAccess) {
    super(fin, auth, attachments, access);
  }
  protected owner() { return this.cos; }
}

@Tiers('internal')
@Controller('finance-reimbursables')
export class FinanceReimbursableFilesController extends FinanceFilesBase {
  protected right: keyof FinRights = 'submitReimbursables';
  constructor(private readonly reimbs: ReimbursablesService, fin: FinancialsService, auth: AuthService, attachments: AttachmentsService, access: ManpowerAccess) {
    super(fin, auth, attachments, access);
  }
  protected owner() { return this.reimbs; }
}

@Tiers('internal')
@Controller('finance-costs')
export class FinanceCostFilesController extends FinanceFilesBase {
  protected right: keyof FinRights = 'manageCosts';
  constructor(private readonly costs: CostsService, fin: FinancialsService, auth: AuthService, attachments: AttachmentsService, access: ManpowerAccess) {
    super(fin, auth, attachments, access);
  }
  protected owner() { return this.costs; }
}
