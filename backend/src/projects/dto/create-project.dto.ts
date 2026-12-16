import { IsString, IsNumber, IsOptional, IsBoolean, IsIn } from 'class-validator';

// Matches the Projects directory record (frontend data/projects.ts Project).
export class CreateProjectDto {
  @IsNumber() @IsOptional() id?: number;
  @IsString() name: string;
  @IsString() @IsOptional() priority?: string;
  @IsString() @IsOptional() location?: string;
  @IsString() @IsOptional() typeOfWork?: string;
  @IsString() @IsOptional() contractType?: string;
  /** Task-number prefix (2-8 letters or digits); blank = made from the name. */
  @IsString() @IsOptional() code?: string;
  @IsString() @IsOptional() contractAmt?: string;
  /** LS | T&M | T&M NTE | CS, blank when unset. */
  @IsString() @IsOptional() pricing?: string;
  /** PW | CP, blank when unset. */
  @IsString() @IsOptional() labor?: string;
  @IsString() @IsOptional() estStart?: string;
  @IsString() @IsOptional() duration?: string;
  @IsString() @IsOptional() scope?: string;
  @IsString() @IsOptional() stage?: string;
  @IsNumber() @IsOptional() progress?: number;
  @IsString() @IsOptional() referral?: string;
  @IsString() @IsOptional() contactedBy?: string;
  @IsString() @IsOptional() imgColor?: string;
  @IsString() @IsOptional() img?: string;
  @IsString() @IsOptional() designPhase?: string;
  @IsBoolean() @IsOptional() highViz?: boolean;
  @IsString() @IsOptional() leadId?: string;
  /** Gate / lockbox codes and how to get on site. */
  @IsString() @IsOptional() siteAccess?: string;
  @IsString() @IsOptional() introLetterSentAt?: string;
  @IsString() @IsOptional() introLetterSubject?: string;
  @IsString() @IsOptional() introLetterHtml?: string;
  @IsBoolean() @IsOptional() contractApproved?: boolean;
  @IsString() @IsOptional() templateKey?: string;
  /** client | internal (Nov 13). */
  @IsIn(['client', 'internal']) @IsOptional() kind?: string;
  @IsIn(['sun-sat', 'mon-sun', 'mon-fri', 'sat-fri']) @IsOptional() weekSpan?: string;
}
