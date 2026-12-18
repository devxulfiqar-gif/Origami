import { IsString, IsOptional, IsArray, IsNumber, IsObject, Allow } from 'class-validator';

export class CreateLeadDto {
    @IsString() @IsOptional() id?: string;
    @IsString() leadName: string;
    @IsString() @IsOptional() businessName?: string;
    @IsString() @IsOptional() firstName?: string;
    @IsString() @IsOptional() lastName?: string;
    @IsString() @IsOptional() goByName?: string;
    @IsString() @IsOptional() pronouns?: string;
    @IsString() @IsOptional() namePronunciation?: string;
    @IsString() phone: string;
    @IsString() @IsOptional() email?: string;
    @IsString() @IsOptional() primaryPointOfContact?: string;
    @IsString() @IsOptional() secondPointOfContact?: string;
    @IsString() @IsOptional() nameOfSecondContact?: string;
    @IsString() @IsOptional() phoneOfSecondContact?: string;
    @IsString() @IsOptional() emailOfSecondContact?: string;
    @IsString() @IsOptional() relationshipOfSecondContact?: string;
    @IsString() @IsOptional() preferredContactMethodOfSecondContact?: string;
    @IsString() @IsOptional() pronounsOfSecondContact?: string;
    @IsArray() @IsOptional() additionalContacts?: unknown[];
    @IsArray() @IsOptional() primaryContactRoles?: string[];
    @IsObject() @IsOptional() sectionNotes?: Record<string, string>;
    @IsObject() @IsOptional() sectionCustomFields?: Record<string, unknown[]>;
    @IsArray() @IsOptional() contacts?: unknown[];
    @IsString() @IsOptional() decisionMakers?: string;
    @IsString() @IsOptional() preferredContactMethod?: string;
    @IsObject() @IsOptional() preferredContactMatrix?: Record<string, string>;
    @IsString() @IsOptional() leadSource?: string;
    @IsString() @IsOptional() leadSourceReferrerName?: string;
    @IsString() @IsOptional() leadSourceReferrerPhone?: string;
    @IsObject() @IsOptional() otherDetails?: Record<string, string>;
    @IsString() @IsOptional() leadSourceEventDetail?: string;
    @IsString() @IsOptional() projectStreetAddress?: string;
    @IsString() @IsOptional() projectStreetName?: string;
    @IsString() @IsOptional() projectAddress2?: string;
    @IsString() @IsOptional() occupancyStatus?: string;
    @IsString() @IsOptional() projectCity?: string;
    @IsString() @IsOptional() projectZipCode?: string;
    @IsString() @IsOptional() countyLocation?: string;
    @IsString() @IsOptional() hasHOA?: string;
    @IsObject() @IsOptional() addresses?: Record<string, unknown>;
    @IsString() @IsOptional() propertyType?: string;
    @IsString() @IsOptional() potentialProjectType?: string;
    @IsString() @IsOptional() contractType?: string;
    @IsArray() @IsOptional() homeworkCompleted?: string[];
    @IsString() @IsOptional() projectVision?: string;
    @IsString() @IsOptional() reasonForProject?: string;
    @IsString() @IsOptional() budgetPosition?: string;
    @IsString() @IsOptional() fundingStatus?: string;
    @IsString() @IsOptional() desiredStart?: string;
    @IsString() @IsOptional() expectedDuration?: string;
    @IsString() @IsOptional() designDuration?: string;
    @IsString() @IsOptional() constructionDuration?: string;
    @IsString() @IsOptional() expectedLengthOfOwnership?: string;
    @IsString() @IsOptional() clientPersonality?: string;
    @IsString() @IsOptional() virtualMeetingAt?: string;
    @IsString() @IsOptional() siteVisitAt?: string;
    @IsString() @IsOptional() meetingType?: string;
    @IsString() @IsOptional() meetingAgenda?: string;
    @IsString() @IsOptional() meetingEventId?: string;
    @IsString() @IsOptional() siteVisitEventId?: string;
    @IsNumber() @IsOptional() fitScore?: number;
    @IsObject() @IsOptional() fitSelections?: Record<string, string>;
    @IsString() @IsOptional() zoningImages?: string; // JSON string of [{name,dataUrl}]
    @IsString() @IsOptional() zoningAnalysis?: string; // JSON string of the Zoning Code Analysis field map
    @IsString() @IsOptional() website?: string;
    @IsString() @IsOptional() updatedAt?: string;
    // Sent on update() only, as the client's guard value -- the server rejects
    // the write if it no longer matches the row's current updatedAt. Not a
    // real column; stripped out in LeadsService.update() before saving.
    @IsString() @IsOptional() expectedUpdatedAt?: string;
}
