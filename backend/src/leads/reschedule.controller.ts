import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Public } from '../auth/guards/public.decorator';
import { Tiers } from '../auth/guards/roles.decorator';
import { Perm } from '../auth/guards/perm.guard';
import { RescheduleService, type MeetingKind } from './reschedule.service';

/** The client's side: no account, keyed by the invite link's token. */
@Controller('reschedule')
export class ReschedulePublicController {
  constructor(private readonly svc: RescheduleService) {}

  @Public()
  @Get()
  view(@Query('token') token: string) {
    return this.svc.publicView(token);
  }

  @Public()
  @Post()
  request(@Query('token') token: string, @Body() body: { times?: string[]; note?: string }) {
    return this.svc.publicRequest(token, body || {});
  }
}

/** The office's side: the link for an invite, and clearing a request once handled. */
@Tiers('internal')
@Perm('pipeline')
@Controller('leads')
export class RescheduleController {
  constructor(private readonly svc: RescheduleService) {}

  @Get(':id/reschedule-link')
  link(@Param('id') id: string, @Query('kind') kind: MeetingKind) {
    return this.svc.link(id, kind);
  }

  @Post(':id/reschedule/clear')
  clear(@Param('id') id: string) {
    return this.svc.clear(id);
  }
}
