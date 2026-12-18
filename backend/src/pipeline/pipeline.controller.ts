import { ProjectAccessService } from '../auth/project-access.service';
import { Claims } from '../auth/guards/claims.decorator';
import type { SessionClaims } from '../auth/crypto.util';
import { ForbiddenException, Controller, Get, Post, Put, Delete, Param, Body, Query, Headers, UseInterceptors } from '@nestjs/common';
import { Tiers } from '../auth/guards/roles.decorator';
import { PipelineService, type FollowUpInput } from './pipeline.service';
import { AuthService } from '../auth/auth.service';
import { CreateDealDto } from './dto/create-deal.dto';
import { Perm, ManageWrites } from '../auth/guards/perm.guard';
import { ClientContactScope } from '../auth/client-contact.interceptor';
import { BadRequestException } from '@nestjs/common';
import { SettingsService } from '../settings/settings.service';
import { CONFIG_KEYS, cleanConfig, readConfig } from './pipeline-config';

@Tiers('internal')
@Perm('pipeline', 'crm_holding')
@ManageWrites('pipeline', 'crm_holding')
@UseInterceptors(ClientContactScope)
@Controller('pipeline')
export class PipelineController {
  constructor(
    private readonly pipelineService: PipelineService,
    private readonly auth: AuthService,
    private readonly access: ProjectAccessService,
    private readonly settings: SettingsService,
  ) {}

  /** "Assigned projects" holds for CRM too (Nov 3 sync): only leads tied to the caller's projects or to them. */
  private async scope<T extends { id: string }>(rows: T[], claims: SessionClaims | null): Promise<T[]> {
    const allowed = await this.access.allowedLeadIds(claims, rows as any);
    return allowed === 'all' ? rows : rows.filter((r) => allowed.has(String(r.id)));
  }

  @Get()
  async findAll(@Query('archived') archived?: string, @Claims() claims?: SessionClaims | null) {
    return this.scope(await this.pipelineService.findAll(archived === 'true') as any[], claims ?? null);
  }

  /** Converted projects without their CRM team yet (Nov 13): what each would get. Administrators. */
  @Get('team-backfill')
  teamBackfill(@Claims() claims?: SessionClaims | null) {
    if (claims?.roleKey !== 'admin') throw new ForbiddenException('Administrators only.');
    return this.pipelineService.teamBackfillPlan();
  }

  @Post('team-backfill')
  applyTeamBackfill(@Body() body: { confirm?: boolean }, @Claims() claims?: SessionClaims | null) {
    if (claims?.roleKey !== 'admin') throw new ForbiddenException('Administrators only.');
    return this.pipelineService.applyTeamBackfill(body?.confirm === true);
  }

  /** Dec 4: the CRM stage settings -- names, owners, response times, default agenda. Everyone on the CRM reads them. */
  @Get('config')
  async config() {
    const keys = Object.values(CONFIG_KEYS);
    const vals = await Promise.all(keys.map((k) => this.settings.get(k).catch(() => null)));
    return readConfig(Object.fromEntries(keys.map((k, i) => [k, vals[i]])));
  }

  /** Changed by an administrator or a principal (I1 / I2) -- no developer needed. */
  @Put('config')
  async setConfig(@Body() body: Record<string, unknown>, @Claims() claims?: SessionClaims | null) {
    if (!['admin', 'principal'].includes(String(claims?.roleKey || ''))) throw new ForbiddenException('Only an administrator or a principal changes the CRM stages.');
    let clean;
    try { clean = cleanConfig(body || {}); } catch (e) { throw new BadRequestException((e as Error).message); }
    for (const [k, v] of Object.entries(clean)) {
      const key = CONFIG_KEYS[k as keyof typeof CONFIG_KEYS];
      await this.settings.set(key, v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v));
    }
    return this.config();
  }

  @Get('stages')
  getStages() {
    return this.pipelineService.getStages();
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Claims() claims?: SessionClaims | null) {
    const deal: any = await this.pipelineService.findOne(id);
    if (deal && !(await this.scope([deal], claims ?? null)).length) throw new ForbiddenException('That lead isn’t one of yours.');
    return deal;
  }

  /** `?quiet=1`: the new-lead form saves as it goes and announces the lead on Done (POST :id/announce). */
  @Post()
  create(@Body() dto: CreateDealDto, @Query('quiet') quiet?: string) {
    return this.pipelineService.create(dto, { quiet: quiet === '1' || quiet === 'true' });
  }

  /** Send the "Incoming lead" notice for a lead made quietly. */
  @Post(':id/announce')
  async announce(@Param('id') id: string, @Claims() claims?: SessionClaims) {
    await this.findOne(id, claims ?? null);
    return this.pipelineService.announce(id);
  }

  @Put(':id/stage')
  async updateStage(
    @Param('id') id: string,
    @Body('stage') stage: string,
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.updateStage(id, stage, await this.auth.actor(auth));
  }

  @Put(':id/archived')
  async setArchived(
    @Param('id') id: string,
    @Body('archived') archived: boolean,
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.setArchived(id, !!archived, await this.auth.actor(auth));
  }

  @Put(':id/roles')
  async setRoles(
    @Param('id') id: string,
    @Body() roles: Record<string, string>,
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.setRoles(id, roles, await this.auth.actor(auth));
  }

  /** Who picks a held lead back up ({ role: 'follow_up' }) or monitors a referral ({ role: 'monitor' }): { id, name }. */
  @Put(':id/watcher')
  async setWatcher(@Param('id') id: string, @Body() body: { role?: string; id?: string; name?: string }, @Headers('authorization') auth?: string) {
    return this.pipelineService.setWatcher(id, body, await this.auth.actor(auth));
  }

  /** Why a lead died, in full: { kind: cold | lost | cancelled | pass, reasons[], note, lastContactAt, reviewWhere, clientScore }. */
  @Put(':id/dead-reason')
  async setDeadReason(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers('authorization') auth?: string) {
    return this.pipelineService.setDeadReason(id, body, await this.auth.actor(auth));
  }

  /** Why a lead was lost (Cold / Lost, or the client passed). */
  @Put(':id/loss')
  async setLoss(
    @Param('id') id: string,
    @Body() body: { lossReason?: string; note?: string },
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.setLoss(id, body, await this.auth.actor(auth));
  }

  @Put(':id/rejection')
  async setRejection(
    @Param('id') id: string,
    @Body() rejection: { rejectionType: 'internal' | 'client' | 'referred'; rejectionReason?: string; lossReason?: string; referredToName?: string; referredToCompany?: string; referredToContact?: string },
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.setRejection(id, rejection, await this.auth.actor(auth));
  }

  /** Record something in the audit trail that isn't a stage move. */
  @Put(':id/event')
  async addEvent(
    @Param('id') id: string,
    @Body('action') action: string,
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.addEvent(id, action, await this.auth.actor(auth));
  }

  /** Approved lead becomes a project; the card leaves the board. */
  @Post(':id/convert')
  async convert(
    @Param('id') id: string,
    @Body() body: { stage?: string; name?: string; contractAmt?: string },
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.convertToProject(id, body || {}, await this.auth.actor(auth));
  }

  /** Record a chase on a lead; the last attempt hands it to a manager. */
  @Post(':id/follow-up')
  async logFollowUp(
    @Param('id') id: string,
    @Body() body: FollowUpInput,
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.logFollowUp(id, body, await this.auth.actor(auth));
  }

  /** Stage notes, with every add, edit and delete written to the trail. */
  @Put(':id/notes')
  async setNotes(
    @Param('id') id: string,
    @Body() body: { notes: unknown[]; action: string; stageName?: string; text?: string },
    @Headers('authorization') auth?: string,
  ) {
    return this.pipelineService.setNotes(
      id,
      body?.notes || [],
      { action: body?.action || 'Note changed', stageName: body?.stageName, text: body?.text },
      await this.auth.actor(auth),
    );
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.pipelineService.remove(id);
  }
}
