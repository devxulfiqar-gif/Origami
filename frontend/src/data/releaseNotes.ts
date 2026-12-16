/**
 * Release notes -- what changed, in the office's words, newest first. Shown
 * under Help & Support -> What's new; the sidebar marks Help as "New" until
 * someone has seen the latest release. Add a release at the top with each
 * deploy that changes something people will notice.
 */
export interface ReleaseItem {
  area: string;
  /** One line: what's different, in plain words. */
  text: string;
  /** Where to find it, e.g. "People → Import from spreadsheet". */
  where?: string;
  kind?: 'new' | 'improved' | 'fixed';
}
export interface Release { id: string; date: string; title: string; items: ReleaseItem[] }

export const RELEASES: Release[] = [
  {
    id: '2026-12-04-sync',
    date: '2026-12-04',
    title: 'Dec 4 sync: CRM stages you can change yourselves',
    items: [
      { area: 'CRM', kind: 'new', text: 'Clients can ask for another time. Virtual meeting and site visit invites now include a private “Need a different time?” link where the client suggests up to three times and a note. The lead’s owner is told, the lead shows the request, and one click fills in the chosen time so you can update the same invite.' },
      { area: 'CRM', kind: 'improved', text: 'Adding files to a lead: pick as many as you like, name each one before it goes up (the original name is the starting point), and watch a progress bar. Click a file’s name to rename it later. The Files tab has a place for each document the client said they have, such as As-Builts, to add several files at once.' },
      { area: 'Everywhere', kind: 'improved', text: 'On a computer, side panels (projects, tasks, RFIs, files, people, contracts and the rest) now open across the whole screen up to the left menu, which stays visible. Task panels you have resized keep your width; double-click the edge to go back to full. Phones are unchanged.' },
      { area: 'CRM', kind: 'improved', text: 'The Project Programming tab is on every lead at every stage, not only at Project Programming, so you can start it early and look back at it later.' },
      { area: 'CRM', kind: 'improved', text: 'The client welcome email lists the documents in two groups: the ones they told us they have (please upload), then every other document in case they have it. If they have none yet, it says we understand and to share any they find. Each line can be changed in Settings → Client emails.' },
      { area: 'CRM', kind: 'new', text: 'Clients can send links as well as files from their upload page: a shared folder, a website or a listing, with a note on what it is. Links land in the lead’s files with the client’s uploads, and you get the same email.' },
      { area: 'CRM', kind: 'fixed', text: 'When Google Calendar opens in a new tab to book a meeting, the invite text the client sees no longer says “via Origami CRM” or tells them how to turn on Meet. That tip now shows to you as a message instead.' },
      { area: 'CRM', kind: 'improved', text: 'On a lead, the audit trail takes at most a third of the panel and scrolls inside. More no longer has ← Back to a stage; use Move to or the progress bar.' },
      { area: 'RFIs', kind: 'improved', text: 'The note that goes with an RFI is now under Routing and always on show, so you can write it while you fill in who it goes to. Send uses that note.' },
      { area: 'Daily log', kind: 'improved', text: 'The weekly report has a Sunday – Saturday week, now the default. The week you pick is saved on the project, so everyone sees that project’s week (and the Monday auto-save uses it).' },
      { area: 'Projects', kind: 'improved', text: 'The project form has Close without saving, and only I-1 and I-2 can rename an existing project (others see the name locked, with a note).' },
      { area: 'Contracts', kind: 'fixed', text: 'Preview PDF on a draft contract now saves your changes first. Before, it showed the last saved version and threw away an unsaved draw schedule or attachments.' },
      { area: 'Contracts', kind: 'improved', text: 'Contracts look professional on paper: your letterhead, Modern type (Lora with Montserrat headings), the parties and project details in tidy tables, and each notice on its own page. Choose Modern, Classic or Clean, with a live preview, in Settings → Branding & Letterhead → Contract style.' },
      { area: 'Contracts', kind: 'improved', text: 'A contract draft now lists the details it still needs as a small form with plain names (for example “Approximate completion date”, “Project county”). Type the value and press Fill in, and it goes in everywhere in that contract; dates are written out (“May 1, 2027”). Each field also links to where it comes from (the project, the client’s CRM card, or Settings → Branding), so fixing it there and pressing “Fill fields again” fills it on every future contract. A contract still can’t be sent until everything is filled.', where: 'Contracts → open a draft' },
      { area: 'Contracts', kind: 'new', text: 'Your General Renovation contract is now a GC contract template (Settings → Contract templates → “General Renovation contract”). The owner, project address, county, phone, our company details, dates, price (also in words) and draw schedule fill in from the project; initials boxes and signatures are added for online signing. Type the completion date in on each contract before sending.', where: 'Contracts → New contract → GC contract' },
      { area: 'Contracts', kind: 'new', text: 'New fields for contract templates: the amount in words, approximate start and completion dates, owner phone, project county, type of project, and our phone and email (from Settings → Branding). The completion date is typed in on each contract before it is sent.', where: 'Settings → Contract templates' },
      { area: 'Menu', kind: 'improved', text: 'Pages that are planned but not built yet (Selections & Specifications, Accounting, Affiliates, Reports & Analytics, Feedback, Warranty) are now in the menu for admins only. CRM’s Active Deals now counts only open deals (not closed, not on hold), the same rule as the dashboard’s Live leads.', where: 'Menu; CRM; Dashboard' },
      { area: 'Progress Photos', kind: 'fixed', text: 'A photo whose saved small picture is missing now falls back to the photo itself, and a picture that can’t be shown at all says “No preview” instead of leaving a blank tile.', where: 'Progress Photos' },
      { area: 'Everywhere', kind: 'fixed', text: 'Smaller fixes from testing: New Task says “Give the task a subject” right under the field when it is left empty, and Create Task is now a real button. Search shows results as each list arrives and stops its spinner even when the server is slow; until then it says “Still loading” instead of “Nothing matches”. Task cards count a subtask set to Done as done, matching the strike-through. Dashboard figures show “—” until they have loaded instead of 0.', where: 'New Task; search (Ctrl K); Tasks board; Dashboard' },
      { area: 'Email', kind: 'fixed', text: 'Origami no longer sends email to example and test addresses (such as the demo accounts’ @origami.example), so “Address not found” bounces stop piling up in the inbox. Mail previews now show apostrophes and quotes properly instead of codes like &#39;.', where: 'Daily digest and all system emails; My Mail' },
      { area: 'Tasks', kind: 'fixed', text: '✓ Complete task now really closes the task. Before, the drawer saved its old status as it closed, which reopened the task (or, with nobody assigned, failed and left the drawer stuck until a reload). When a save fails, the reason now shows under the buttons (for example “Assign someone before moving this to In Progress”) instead of just “Not saved”.', where: 'Tasks → any task → ✓ Complete task' },
      { area: 'Everywhere', kind: 'fixed', text: 'Right after an update, a page could show “This page couldn’t be shown – Failed to fetch dynamically imported module”, and Try again did not help. Origami now reloads itself once to pick up the new version; if the message still shows, its button says Reload and does a full reload.', where: 'Any page, just after an update' },
      { area: 'My Work', kind: 'improved', text: 'New My Work page (Main → My Work): everything waiting on you in one list, sorted by what to do about it. Approve (change orders, timesheets, reports), Answer (RFIs on your turn and your drafts), Do (urgent, overdue and due-today tasks) and Review (answered RFIs to close), plus what you are waiting on others for. Each item opens where it is done.', where: 'Main → My Work' },
      { area: 'Everywhere', kind: 'improved', text: 'A + New button in the top bar starts a task, RFI, meeting, call log, change order or lead from any page, opening the same form you already use. You only see what your role can create. In search (Ctrl K), typing “new rfi” or “change order” offers the same.', where: 'Top bar → + New; search' },
      { area: 'Lists', kind: 'improved', text: 'Search and status filters on RFIs, change orders, daily reports, design projects, people, contractors, timesheets, assets, holding and the consultant list now stay in the address. Back, a refresh or a shared link opens the list exactly as you left it.', where: 'Those list pages' },
      { area: 'Dashboard', kind: 'improved', text: 'On a phone the dashboard is about a quarter shorter. Needs attention shows five items with Show all, This week is a list of days with full task names instead of cut-off chips, and finance cards your role cannot open are hidden.', where: 'Dashboard on a phone' },
      { area: 'Client and sub links', kind: 'improved', text: 'Every link we send to people without an account (sign, approve, bid, upload, prequalify, text settings) now has the same frame with your logo. A link that has expired or been replaced says so plainly and tells them how to get a fresh one.', where: 'Public signing, approval, bid, upload and prequal links' },
      { area: 'Consultant portal', kind: 'improved', text: 'The consultant dashboard now greets you and opens with what is awaiting you. Each item opens its task, due dates read plainly, and late items are marked.', where: 'Dashboard (consultant accounts)' },
      { area: 'Client portal', kind: 'improved', text: 'The client dashboard now opens with a short greeting and “Awaiting you”: estimates waiting for their answer, with a Review and accept button. Then their tasks, then their projects. The four big number tiles became one summary line, dates read like “Dec 8, 2026”, and accepted estimates move to the bottom.', where: 'Dashboard, signed in as a client' },
      { area: 'Everywhere', kind: 'improved', text: 'The search at the top (Ctrl K) now also finds contracts, change orders, RFIs, meetings and files, not just pages, projects, leads, people and tasks. Type a project name and the kind of thing, for example “HOM contract”, and pick the result to open it. You only see what your role is allowed to open.', where: 'Top-bar search' },
      { area: 'Finance', kind: 'improved', text: 'Project finance on a phone: the page no longer grows wider than the screen, so Bill ready work and the other actions stay in reach, and the row of tabs (Schedule of values, Invoices, Payments and the rest) scrolls sideways on its own instead of pushing the page.', where: 'Project → Finance on a phone' },
      { area: 'Daily reports', kind: 'improved', text: 'On a phone, the crew sheet in the daily report shows each worker as a card: name, then hours, cost code, task, team and what they worked on, stacked, with bigger buttons to tap. No more scrolling sideways across a wide row.', where: 'Daily Report (field) → Internal workers' },
      { area: 'RFIs', kind: 'improved', text: 'On a phone, the RFI list is one card per RFI, with its status, due date (red when overdue), ball in court and project, instead of a wide table you had to scroll sideways. Summary tiles on RFIs, FOR RECORD and similar pages sit two to a row and take much less room, so the list starts sooner.', where: 'RFIs, FOR RECORD and other lists on a phone' },
      { area: 'Everywhere', kind: 'improved', text: 'On a phone, text boxes and dropdowns use a slightly larger font, so the iPhone no longer zooms the page in when you tap one.', where: 'Every form on a phone' },
      { area: 'Everywhere', kind: 'improved', text: 'About 200 action buttons across people, timesheets, leave, payroll, finance, assets, transport and the client portal are now real buttons: you can reach them with Tab and press them with Enter or Space, and screen readers announce them. They look the same as before.', where: 'Manpower, Finance, Portal' },
      { area: 'Everywhere', kind: 'improved', text: 'Esc now closes the drawer or dialog on top, everywhere, asking first where there are unsaved changes. Drawers opened from some pages (for example New Task on FOR RECORD) were squeezed into the page area and cut off; they cover the screen again.', where: 'Every page' },
      { area: 'Everywhere', kind: 'improved', text: 'Everyone now uses the New look; the Classic look and its switch in the top bar are gone. Grey labels and hints are darker so they’re easier to read, and buttons and links you reach with the keyboard show a clear dark outline.', where: 'Every page' },
      { area: 'Timesheets', kind: 'fixed', text: 'On a phone, My Timesheet fits the screen again: only the hours grid scrolls sideways, and Save draft and Submit for approval are in reach.', where: 'My Timesheet' },
      { area: 'Everywhere', kind: 'improved', text: 'New observations, tasks and other records can take a photo (opens the camera on a phone) or attach files before you save. On a phone, All Files shows each file’s name in full width with its project, size and date on a small line underneath.', where: 'New task / observation form, All Files' },
      { area: 'Estimating', kind: 'fixed', text: 'With the totals panel open beside the sheet, General Requirements amounts (9500 showed as “95”) and the Cost column are no longer cut off. The panel is a little wider on big screens, and In / out now reads In or Out.', where: 'Estimating → totals panel' },
      { area: 'Everywhere', kind: 'fixed', text: 'The proposal signing page now shows the proposed amount. Clients and consultants see “Client” or “Third Party” under their name, not our internal role names. On Sub prequal, Prequalified is green and Waiting for review is amber again, and a prequalified sub whose licence or insurance has run out says so in red.', where: 'Proposal signing, sidebar, Sub prequal' },
      { area: 'Everywhere', kind: 'fixed', text: 'Settings now asks before you leave a section with typing you haven’t saved, and the section you’re on stays in the address, so refresh and shared links open it. Closing a contract draft with unsaved wording asks first. Changing someone’s role asks you to confirm, and there’s no Remove button on your own row in User Access.', where: 'Settings, Contracts, User Access' },
      { area: 'Everywhere', kind: 'fixed', text: 'If a page fails it now shows a card with Try again and Go to the dashboard, not a blank screen. The back arrow works when you opened a link directly. Two-step sign-in shows again under Settings → My account. Our own prequal list moved to /consultant_prequal, so the link sent to consultants no longer clashes with it. Page titles no longer say “Module”, and All Files no longer lists everything twice.', where: 'Every page' },
      { area: 'Email', kind: 'improved', text: 'Emails from Origami (reminders, RFIs, change orders, approvals, invitations and the rest) now open with the letterhead chosen for emails in Settings → Letterheads instead of the plain colour band, and end with its footer. Pictures load from your Origami address so Gmail shows them; guest access invitations use it too.', where: 'All emails' },
      { area: 'Documents', kind: 'improved', text: 'Weekly reports, daily log backups and client approval PDFs now carry the letterhead chosen for reports in Settings → Letterheads.', where: 'Weekly report · Daily log backup · Client approvals → PDF' },
      { area: 'Documents', kind: 'improved', text: 'Estimates, change orders and RFI PDFs now carry the letterhead chosen for them in Settings → Letterheads, header and footer, with their own title, number and dates just below it.', where: 'Estimates · Change orders · RFIs → PDF / Send' },
      { area: 'Documents', kind: 'improved', text: 'Letters, introduction letters, proposals and contracts (and contract previews) now use the letterhead chosen for them in Settings → Letterheads, on the About Us page too. Until you change it, the “Standard” letterhead looks like the one you have today: logo, company name and tagline, a colour line, then the footer logo and contact band. A new “Footer logo” block puts the small footer mark wherever you want it.', where: 'Letters · Proposals · Contracts → PDF' },
      { area: 'Settings', kind: 'new', text: 'Letterheads: build your own document header and footer. Drag blocks (your logo, any picture, company name, address and contacts, document title and date, your own text, colour bands, lines and spaces) into one, two or three columns per row, set sizes, colours and alignment, and see it live on a sample page. Keep several named letterheads (copy, rename, delete) and choose which one letters, proposals and contracts, estimates, change orders, RFIs, reports and emails use. Every document and email listed uses it.', where: 'Settings → Workspace → Letterheads (admins)' },
      { area: 'RFIs', kind: 'improved', text: 'The RFI report lists, for each RFI made from markups, the drawings it’s on — each opens the drawing at that markup — with a link to the RFI’s PDF that has them marked up and cropped. Photos show whole instead of cut to fit, iPhone (HEIC) photos open large, and printing no longer adds blank pages at the end.', where: 'RFIs → RFI report for a project' },
      { area: 'Access', kind: 'fixed', text: 'Photos and files attached to an RFI or a Special Actions entry now open only for people who may open that RFI or entry. Before, anyone signed in on the team could open one by its link.', where: 'RFIs · Special Actions → attachments' },
      { area: 'RFIs', kind: 'fixed', text: 'The RFI PDF made from markups reads properly now. Each item gets its own clean page: the drawing as large as fits, turned the right way up (landscape sheets saved sideways no longer print with the labels running down the side), the heading above it and that markup’s own note below it, never on top of the drawing. Symbols print as themselves instead of grey boxes, markups on photos are included, and the contents page numbers stay right even if a sheet can’t be read. An RFI made from several markups now asks “1. Toilet (p. 1) 2. Check header size (p. 3)” instead of a list of long links.', where: 'File Room → markup → Create RFI · RFIs → PDF / Send' },
      { area: 'RFP', kind: 'improved', text: 'Inviting subs to a bid package now lists the subs for that trade first — a Drywall package shows your drywall subs, with why (“Drywall, CSI 09”). A sub matches by its trade in People or its prequal, as well as its licence classifications, so subs without licence codes set still come up. Everyone else is under “Other subs”, or type a name to find anyone. The bid package window opened from the RFP tab also has its proper layout again.', where: 'GC & Sub Prequalify & RFP → RFP → a package → Invite subs…' },
      { area: 'People', kind: 'improved', text: 'People is sorted the way you asked: Internal, Client and Third Party first. Pick one and the next row narrows it: levels for Internal; Consultants, Subs, Vendors and Authorities for Third Party. Then pick a trade or discipline (e.g. Drywall) and a company. “Consultant” as a main category now reads “Third Party” everywhere: the Tier pill, the detail panel, the summary tile, guest access, staff cards and View as.', where: 'People → All / Internal / Client / Third Party' },
      { area: 'File Room', kind: 'new', text: '“Who can see this?” on any file: every account, split into Third party, Clients and Our team, with a ✓ or ✕. For each ✕ it says what’s in the way — not on the project (link them in People or on the project team), a restricted folder, or the file isn’t ticked for their side. Use it before sending drawings out.', where: 'File Room → open a file → Who can see this?' },
      { area: 'Access', kind: 'fixed', text: 'View as a role now shows that role’s real projects — the ones the people holding it are on — instead of none. Before, viewing as External Superintendent (or any outside or “Assigned projects” role) always looked empty, even when the person could see the project. To check one person exactly, View as that person.', where: 'Top bar → View as… → Roles' },
      { area: 'Access', kind: 'fixed', text: 'A task or Special Actions entry ticked External is now seen by every outside account linked to that project — consultants, subs, external superintendents — not only the person it’s assigned to (ticked Client: every client on the project). That’s how ticked files already worked. Internal and Financial items stay with our team, and only the assignee can change a shared item.', where: 'Projects → Tasks · Special Actions' },
      { area: 'CRM', kind: 'new', text: 'Clients get an automatic text an hour before their virtual meeting and their site visit (“…your site visit at 438 Main St is today at 10:00 AM”), ending “We never sell your personal information.” Moving the meeting sends a fresh one; nobody who replied STOP or said no to texts gets it. Turn it off or change the timing under Settings → CRM stages.', where: 'Settings → CRM stages → Reminder texts' },
      { area: 'Client uploads', kind: 'improved', text: 'Clients can now upload full plan sets: files up to 2 GB each (it was 25 MB). Big files go up a piece at a time with a progress line, and a dropped connection retries by itself.', where: 'Client upload page (link in the welcome email)' },
      { area: 'CRM', kind: 'improved', text: 'When the same person holds every client role (owner, owner’s rep, stakeholder, decision maker…), one tick — “… for every role” — fills them all, instead of ticking each one. Untick it to clear them.', where: 'CRM → New Lead / Edit lead → Contact Info → Roles' },
      { area: 'CRM', kind: 'improved', text: 'Scheduling a site visit now shows who’s free at that time — you and the office calendars — the same as the virtual meeting does. A site visit is checked as an hour.', where: 'CRM → lead → Schedule Site Visit' },
      { area: 'Client emails', kind: 'improved', text: 'The welcome email now lists the client’s contact details and how they’d like us to reach them, so they can correct anything before the first meeting. A short privacy note at the bottom says their information is only used for their project and never sold — change or remove it under Settings → Client emails.', where: 'CRM → lead → Client → Welcome email' },
      { area: 'CRM', kind: 'improved', text: 'Budget & Timeline asks how long the client expects design to take and how long construction will take, as two separate answers. Leads that already have the single “Expected Duration” keep it, shown as the earlier overall answer.', where: 'CRM → lead → Initial Questions → Budget & Timeline' },
      { area: 'CRM', kind: 'new', text: 'When a client you’re chasing rings back: “📞 They called back → start Initial Questions” logs the call and opens Initial Questions in one click, so you can go straight into it on the phone.', where: 'CRM → lead at New Lead / Contact Attempted → Follow-up' },
      { area: 'CRM', kind: 'improved', text: 'Logging a contact after the fact: pick when it really happened (date and time). Leave it empty for just now. The lead’s history shows the real time.', where: 'CRM → lead → Follow-up → Log an attempt' },
      { area: 'CRM', kind: 'improved', text: 'Logging a contact attempt: a call now has “Left voicemail” as well as “No answer”, and the choices follow how you tried — a call can be unanswered or get a voicemail, a text or email gets “No reply” or “Replied”, an email can bounce.', where: 'CRM → lead → Follow-up → Log an attempt' },
      { area: 'CRM', kind: 'fixed', text: 'A new lead no longer sends the “Incoming lead” text or email while you’re still typing it in. It goes out once, when you press Done, with the full name, phone, email and source.', where: 'CRM → New Lead' },
      { area: 'User access', kind: 'improved', text: 'Every role now uses the same switch on every line: Off, View or Manage — no more level dropdowns, and the finance actions use it too. A faded switch follows the role’s overall access; click it to give that line its own setting. Overall access also has an Assigned / Portfolio button. Saved levels stay as they are until you click.', where: 'Admin → User Access & Roles' },
      { area: 'Dashboard', kind: 'improved', text: 'On a computer the greeting and numbers stay at the top while you scroll; “Needs attention” and This week scroll in their own windows with their headings frozen — drag a window’s corner to make it taller. The week is wider, each day shows everything, and titles wrap instead of being cut off. Phones are unchanged.', where: 'Dashboard' },
      { area: 'RFIs', kind: 'new', text: 'A new RFI is private: only whoever made it and its owner see it. “Ask to publish” shows it to administrators and principals, who publish it; then everyone on the project sees it and it can be sent. RFIs made before today stay as they are.', where: 'RFIs → an RFI → Ask to publish / Publish' },
      { area: 'RFIs', kind: 'new', text: 'RFI report: a contents page with what is on which page, then one RFI per page — location, question, answer, and its notes, photos and sketches in the order they were added. Click a photo to see it large; print or save it as a PDF.', where: 'RFIs → Report' },
      { area: 'RFIs', kind: 'improved', text: 'The RFI log shows each RFI’s short label (25 characters at most), so it fits without scrolling sideways; the full subject shows on hover.', where: 'RFIs' },
      { area: 'CRM', kind: 'new', text: 'Change dots: orange means a value was changed from what was first filled in; red means someone else changed it since you last looked. Open that section and it turns orange. Your own changes never show red.', where: 'CRM → a lead → Full Details' },
      { area: 'CRM', kind: 'new', text: '“+ Task” on every lead opens a new task for that lead straight away.', where: 'CRM → a lead → + Task' },
      { area: 'Tasks', kind: 'improved', text: 'Every new task starts in To Do and moves to Assigned as soon as someone is assigned — there’s no status to pick when creating one.', where: 'New task' },
      { area: 'CRM', kind: 'new', text: 'The welcome email that asks a new client for documents can be changed by an administrator or a principal: subject, opening line, closing, and a plain explanation next to each document (e.g. what an as-built is). Every explained document can be picked when sending, even if it wasn’t ticked on the lead.', where: 'Settings → Workspace → Client emails' },
      { area: 'CRM', kind: 'new', text: 'Site-visit invites carry an agenda — the standard one from Settings, changeable for each visit.', where: 'Settings → CRM stages · a lead → Site Visit' },
      { area: 'CRM', kind: 'new', text: 'Click any stage in a lead’s progress bar to see what was collected there; the lead stays where it is, and “Move the lead back here” moves it back if needed. Each stage shows how many days the lead spent in it (red when over its target).', where: 'CRM → a lead → Pipeline progress' },
      { area: 'CRM', kind: 'new', text: 'A lead’s header shows On schedule or Delayed, the contract type, and when the proposal is planned and trending (counted from the stage targets since the lead came in), with how many days behind.', where: 'CRM → a lead' },
      { area: 'CRM', kind: 'improved', text: 'Lead tabs are now Selected stage, Comms (contact log, text and email the client), Special Actions, Client (profile, client card and files together), People and Full Details. The header stays at the top while you scroll, and “Edit lead” moved into Full Details.', where: 'CRM → a lead' },
      { area: 'Tasks', kind: 'improved', text: 'Internal is ticked on every task, including older ones that had no “who sees it” tag; tick Client or External to share it further. The line under the tags always says who sees it.', where: 'A task → Standard tags · who sees it' },
      { area: 'Daily reports', kind: 'improved', text: 'Deliveries list each item on its own line — item, quantity, condition, a note and a photo — then “+ Add item” for the next (e.g. Windows · 10 · Good, Sliding doors · 3 · Damaged). A damaged or short item can become a task. Earlier deliveries show as one line.', where: 'Daily report → VII Deliveries' },
      { area: 'Daily reports', kind: 'new', text: 'The weekly report can cover Monday–Sunday, Monday–Friday or Saturday–Friday; the choice is remembered, and the PDF and Excel follow it.', where: 'Daily Reports → Weekly report → Week' },
      { area: 'Daily reports', kind: 'fixed', text: 'Deliveries filled in on a report reach the weekly report even when “Was there a delivery today?” was left unanswered.', where: 'Weekly report' },
      { area: 'Files', kind: 'fixed', text: 'Large construction drawings upload now — up to 2 GB per file (the old limit was 100 MB). Big files go up in pieces, so a slow connection or a blip doesn’t lose the upload.', where: 'Plan & File Room → Upload' },
      { area: 'Files', kind: 'new', text: 'A progress bar shows how much has gone up — for files and for a batch of progress photos.', where: 'Plan & File Room · Progress photos' },
      { area: 'Files', kind: 'new', text: 'Photos can be renamed (e.g. “image 36” → “Kitchen east wall”); the file type stays.', where: 'Progress photos → open a photo → File name' },
      { area: 'CRM', kind: 'new', text: 'An administrator or a principal can rename each CRM stage (e.g. “Contact attempted” → “First contact”), choose who is responsible (PC or PM), set its response-time target and the default agenda for a first meeting — no developer needed. Renaming keeps every lead, task and file where it is, and the new names show everywhere.', where: 'Settings → Workspace → CRM stages' },
      { area: 'CRM', kind: 'fixed', text: 'Calendar invites sent to a client no longer include the internal “Open the lead in Origami” link or “via Origami CRM” wording.', where: 'CRM → a lead → schedule a meeting or site visit' },
      { area: 'CRM', kind: 'fixed', text: 'Custom response-time targets now show for everyone on the CRM board, not only administrators.', where: 'CRM board' },
    ],
  },
  {
    id: '2026-11-27a',
    date: '2026-11-27',
    title: 'Nov 27 sync: safer deletes, moving tasks, who-sees-it, mail read',
    items: [
      { area: 'Layout', kind: 'improved', text: 'Every page now fills the screen: the empty margins on the left and right are gone, and on wide monitors pages are no longer held to a centred column.', where: 'Every page' },
      { area: 'Settings', kind: 'improved', text: 'Removing a user now offers Suspend first — they can’t sign in, everything stays linked to them, and it can be undone. Deleting still keeps all their comments, history, files and reports, and now says first which open tasks are still theirs and which project roles they hold, so they can be reassigned.', where: 'Settings → Access → a user → Remove' },
      { area: 'Meetings', kind: 'improved', text: 'Tasks raised in a meeting now go on the project’s board (FYIs, observations and decisions stay FOR RECORD). Each item — in “Items from the notes” and in the add form — has its own Project: the meeting’s by default, any other project, or General. The meeting lists its board tasks with a Board pill.', where: 'Meetings → a meeting → Special actions' },
      { area: 'Meetings', kind: 'new', text: 'For administrators: open meeting Tasks still in the Request Log can be moved to their boards — Preview lists each with the board it goes to, Apply moves them with their history, comments and files, and closes each log entry with “Moved to the board → T-…”. Nothing is deleted.', where: 'Meetings (top of the page)' },
      { area: 'Tasks', kind: 'improved', text: 'A board task assigned to you (or shared with you, or raised by you) shows in My Tasks, the dashboard and the task list even on a project you aren’t on, and opens; that project’s board shows just your tasks. The Special Actions Log lists board tasks from meetings too.', where: 'Tasks · Dashboard · Special Actions' },
      { area: 'Meetings', kind: 'improved', text: 'Google Calendar: everyone’s connected calendars are read every hour by default, outside attendees are named from People, and the panel lists each person’s calendar — read at what time and how many meetings, expired, or not connected — with a note to invite systems@origamidb.com.', where: 'Meetings → More ▾ → Google Calendar' },
      { area: 'Files', kind: 'new', text: 'Drawing-set tabs in the Plan & File Room: Approved — work from this, Under review, Not city-approved (in use), and Other files, each with a count. People who don’t manage the File Room start on the approved set, and newer revisions of an approved drawing stay out of their way. An Audit trail button lists who put in, approved, flagged, emailed and opened the drawings.', where: 'Plan & File Room → a drawings folder' },
      { area: 'Files', kind: 'improved', text: 'The drawing viewer says which set you are on — “Approved set — work from this”, “Under review — not for construction” or “Not city-approved”. Opening an approved or not-city-approved drawing is recorded (once a day per person) for the audit trail.', where: 'Open a drawing' },
      { area: 'RFIs', kind: 'improved', text: 'The RFI panel is wider and never scrolls sideways. One row at the top holds the next step, More ▾ (Duplicate, Convert, Mark as sent, PDF, Void…), the saved state, Save & close and ✕.', where: 'An RFI' },
      { area: 'RFIs', kind: 'new', text: 'Notes & updates on an RFI, with photos and files in line — like a task’s activity — instead of one long description. Each RFI can also have a short label of up to 25 characters, shown as “RFI-012 · Toilet change”.', where: 'An RFI → Notes & updates' },
      { area: 'RFIs', kind: 'new', text: 'Send by email or by notification in Odin, for a recipient who has a login.', where: 'An RFI → Send' },
      { area: 'RFIs', kind: 'new', text: 'Each callout on the drawings has a short name (25 characters): “1 · Cloud · Toilet change”. The RFI PDF now has a table of contents (item, type, label, sheet, who drew it, status, page), then one page per item with the drawing cropped around it, its number and the question, then the photos from the notes.', where: 'An RFI → Drawings & callouts · PDF' },
      { area: 'Tasks', kind: 'new', text: 'Repeating tasks: set Repeat next to the due date — every day, weekdays, weekly on chosen days, or monthly, optionally until a date. It stays one task (↻ on the card): marking it done moves the due date to the next time, and the daily reminder reminds you each time. A missed day moves on to today rather than sitting overdue.', where: 'A task → Repeat' },
      { area: 'Tasks', kind: 'improved', text: 'No quick delete: the ✕ on subtask rows is gone. Open a task to delete it, and say why — the reason goes into the project’s audit trail.', where: 'A task → More ▾ → Delete task' },
      { area: 'Tasks', kind: 'new', text: 'Admins and principals can move a task made on the wrong project to the right one; its subtasks go with it.', where: 'A task → Project' },
      { area: 'Tasks & files', kind: 'improved', text: 'Internal, Client and External can be ticked together. Tick = who sees it: our team always; Client lets the client see it, External lets subs and consultants see it. Files work the same way.', where: 'A task → Standard tags · a file → Who sees it' },
      { area: 'People', kind: 'fixed', text: 'The address book grouped by project only lists projects you’re on.', where: 'People → Address book' },
      { area: 'Daily reports', kind: 'improved', text: 'An opened report shows what was filled in — delays, subs, inspections, visitors, deliveries, equipment, notes — beside the hours, so it’s approved with everything in view.', where: 'Daily Reports → a report' },
      { area: 'User access', kind: 'fixed', text: 'A new role uses access levels from the start (Block until it’s set up). A role still on switches has “Use levels”.', where: 'Admin → User Access & Roles' },
      { area: 'My Mail', kind: 'improved', text: 'Opening a message marks it read, in Gmail too; Mark unread puts it back. Reconnect Gmail once when asked.', where: 'My Mail' },
    ],
  },
  {
    id: '2026-11-23c',
    date: '2026-11-23',
    title: 'Estimate roll-up: main house + ADU, bank + owner money',
    items: [
      { area: 'Estimating', kind: 'new', text: 'Tag each estimate with the building it prices (Main house, ADU…) and who pays for it (bank loan, owner cash…). The tag covers every revision and is fixed once the estimate is accepted.', where: 'Estimating → open an estimate → Building / Paid by' },
      { area: 'Estimating', kind: 'new', text: 'Roll-up tab: the project’s estimates added together trade by trade, with GR, profit, contingency and the project total, plus subtotals by building and by who pays. Fold any estimate’s column, show low–high, and print.', where: 'Estimating → a project → Roll-up' },
      { area: 'Estimating', kind: 'improved', text: '“Set up the job” works across estimates: the first one sets the contract value and later ones add to it. Each building gets its own subcontracts; estimates for the same building split only by who pays share one subcontract per sub. Milestones carry who pays, and invoices billed from them fill in “Paid from”.', where: 'An accepted estimate → Set up the job' },
    ],
  },
  {
    id: '2026-11-23b',
    date: '2026-11-23',
    title: 'Access grid: one kind of control, scrollbar on top',
    items: [
      { area: 'Drawings', kind: 'improved', text: 'Symbols are now pictures: press ▾ under the ◆ tool (or pick Symbol on a phone) to see them all and find one by name. Picking one only chooses it — a faded copy follows your pointer, and each click on the drawing puts one exactly there (drag to size it). Admins add and manage symbols from the same box.', where: 'A drawing → ◆ ▾' },
      { area: 'User access', kind: 'improved', text: 'Finance actions (Prepare invoices, Approve invoices…) use the same coloured dropdown as the rows above — Yes or No, or ↳ to follow Project Finance — instead of on/off switches.', where: 'Admin → User Access & Roles' },
      { area: 'User access', kind: 'improved', text: 'The roles grid has a sideways scrollbar at the top as well as the bottom, so you can move across without scrolling to the end of the list.', where: 'Admin → User Access & Roles' },
      { area: 'Everywhere', kind: 'improved', text: 'More panels show their next step with the rest under More ▾: a lead, a change order, a draft invoice, the daily report footer, an asset, a workforce request, job-cost commitments and costs, a transport route, a meeting and a progress photo. Approve / Reject stay side by side.' },
      { area: 'Drawings', kind: 'improved', text: 'The save state sits right next to “Save marked-up copy”: a spinner and “Saving…” while a markup saves, “✓ Saved” when it’s done, “⚠ Not saved” if it failed. The button itself shows a spinner and “Saving copy…” while the copy is made.', where: 'A drawing → top bar' },
    ],
  },
  {
    id: '2026-11-23a',
    date: '2026-11-23',
    title: 'Tidier buttons, and a proper phone layout',
    items: [
      { area: 'Phones', kind: 'improved', text: 'Pages use the whole width of a phone: the icon strip is gone and ☰ at the top left opens the full menu. The page title shows in full; View as, Search and the theme switch are under ⋯ at the top right. Long page intros show two lines — tap to read the rest.' },
      { area: 'Everywhere', kind: 'improved', text: 'Pages and panels show their main button, with everything else under More ▾: Meetings, Estimating, Plan & File Room, People, FOR RECORD, an RFI, a contract, a payroll run, a project’s Overview and an issued invoice.' },
    ],
  },
  {
    id: '2026-11-22b',
    date: '2026-11-22',
    title: 'Drawing sets the way Edward drew them',
    items: [
      { area: 'Drawings', kind: 'improved', text: 'The first upload of a drawing is Rev 0; each architect revision is Rev 1, Rev 2…; each publish of approved markups adds .01, .02 (Rev 0.01, Rev 1.02).', where: 'Plan & File Room → a drawing → Drawing set' },
      { area: 'Drawings', kind: 'new', text: 'You name your own markup layer the first time you draw (e.g. “C-10 Electrical – Move power by Losi”). Layers go Private → Routed → Approved (our team or everyone), Hold or Rejected; the state shows in front of the name. Admins and principals “Modify” by making a copy, never editing your layer.', where: 'A drawing → Layers' },
      { area: 'Drawings', kind: 'new', text: 'Opening a drawing set takes you to the approved revision with only approved layers on. Turning on any other layer shows a warning with “Back to approved set”. Admins and principals can still open any revision.', where: 'Plan & File Room → open a drawing' },
      { area: 'Drawings', kind: 'new', text: 'Drawing log per revision: drawing date, what was published and approved, and the audit trail (RFIs, tasks, change orders linked to its markups). Printable.', where: 'A drawing → Drawing set → Drawing log' },
      { area: 'Drawings', kind: 'new', text: 'Link a set waiting for city approval (e.g. structural) to the base drawing: it is marked “Pending city approval” and shows as a chip on the drawing.', where: 'A drawing → Drawing set → Pending city approval' },
    ],
  },
  {
    id: '2026-11-22a',
    date: '2026-11-22',
    title: 'Tidier task panel',
    items: [
      { area: 'Meetings', kind: 'new', text: 'Quo call notes come into Meetings: when Quo finishes its summary of a call, a “Call with …” meeting appears with the summary and next steps (turn them into tasks like any meeting’s), matched to the person and their project, or the lead, by phone number; the transcript follows. An admin connects it once.', where: 'Settings → Integrations → Text messages → Quo call notes' },
      { area: 'People', kind: 'improved', text: 'A person’s panel has Text, Email and Call together in one row, in the same style; their recent emails are listed just below. Every phone number and Call button in Origami dials through Quo — on a phone it opens the Quo app; on a computer it uses Quo when the Quo desktop app is your calling app.', where: 'People → a person' },
      { area: 'Tasks', kind: 'improved', text: 'The top of a task is one tidy row: ✓ Complete task and More ▾ on the left; a saved dot, Save & close and ✕ (close without saving) on the right. Duplicate, Convert to, Merge duplicates and Delete task are under More ▾.', where: 'Any task → More ▾' },
    ],
  },
  {
    id: '2026-11-21a',
    date: '2026-11-21',
    title: 'Edward’s screenshots: task emails, tags, drawings, symbols, inspections',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Emails linked to a task now sit in its Activity & updates, in date order with the comments, instead of in a box above.', where: 'Any task → Activity & updates' },
      { area: 'Tasks', kind: 'improved', text: 'Only admins and principals change who a task is for (Internal, Client, External, Financial) — the chips show a lock for everyone else. Anyone can still add CRM, Design or Construction.', where: 'Any task → Standard tags' },
      { area: 'Drawings', kind: 'improved', text: '“Save marked-up copy” keeps the copy private (our team only, marked “Private — not approved”) until an admin or principal shares it or publishes the layers. Compare puts the approved base first.', where: 'A drawing → Save marked-up copy / Compare' },
      { area: 'Drawings', kind: 'new', text: '42 starter symbols — outlets, switches, lights, plumbing fixtures, HVAC, doors, windows, section and detail marks — an admin adds to the shared library after a preview.', where: 'Plan & File Room → Drawing sets → Starter drawing symbols' },
      { area: 'Daily report', kind: 'new', text: 'Request an inspection from the daily report: it makes a task for the project’s Coordinator (or PM), due the day before; the result goes into V. Inspectors. Requests show on the daily and weekly reports.', where: 'Daily Report → V.B Inspection requests' },
    ],
  },
  {
    id: '2026-11-20c',
    date: '2026-11-20',
    title: 'Drawing sets: revisions, review layers, approved set',
    items: [
      { area: 'Drawings', kind: 'new', text: 'Only admins, principals and the people they pick upload base drawings (the build set and “Base sets”). Each upload is the architect’s next revision: Rev 1.0, 2.0…', where: 'Plan & File Room → Drawing sets (admins)' },
      { area: 'Drawings', kind: 'new', text: 'Markups on a drawing set go on review layers — I1, I2 for our team, X1, X2 for consultants and subs — seen by our team only until an admin or principal publishes them. Publishing draws the chosen layers into the drawing as the next revision after the decimal (Rev 1.01 … 1.05).', where: 'A drawing → Drawing set → Publish layers…' },
      { area: 'Drawings', kind: 'new', text: 'Approve one revision as the working set. Anyone on another revision, or with review layers showing, sees “You’re not on the approved set — Back to approved set”.', where: 'A drawing → Drawing set' },
      { area: 'Drawings', kind: 'new', text: 'Mark a set “Not city-approved — for early work only” (e.g. structural for the foundation): a warning in the list and on the drawing, printed on published copies.', where: 'A drawing → Drawing set' },
      { area: 'Drawings', kind: 'new', text: 'Each drawing’s history — revisions, approvals, layers started, RFIs, emails — under the drawing, filterable by layer or person.', where: 'A drawing → Drawing set → History' },
    ],
  },
  {
    id: '2026-11-20b',
    date: '2026-11-20',
    title: 'Weekly Sync fixes: task bar, meetings, credits, letters',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Every task action is in one bar at the top: Complete, Duplicate, Convert to, Delete, then Close without saving / Save & close. “Activity” is now “Activity & updates”, for status updates.', where: 'Any task' },
      { area: 'Meetings', kind: 'fixed', text: 'Importing the same meeting notes twice (or by two people) no longer makes the same task twice — items already raised are shown and left unticked. A meeting with no project asks which project its items belong to, so they stop landing under General; others named in an item follow it as collaborators.', where: 'Meetings → a meeting → Review → Items from the notes' },
      { area: 'Tasks', kind: 'fixed', text: 'A task given to you shows in your list even on a project you aren’t on. The Task Board points to your meeting and request tasks in the Special Actions Log.', where: 'Task' },
      { area: 'Meetings', kind: 'new', text: '“Sorted by”: anyone with Meetings rights can take over sorting a meeting’s items (or hand it on) when the organiser is away.', where: 'Meetings → a meeting' },
      { area: 'Meetings', kind: 'new', text: 'Log a call or a text conversation as a meeting, with a summary, then turn it into tasks. From a client’s texts, “Log as meeting” brings the messages in. New filter: Calls & texts.', where: 'Meetings → Log a call / Log a text conversation' },
      { area: 'Settings', kind: 'new', text: 'Usage & credits: texts (and AI, once it’s used) are counted each month against the credit you loaded. Administrators are emailed at 80% and as soon as Quo refuses for lack of credit. The ChatGPT key is kept here, masked.', where: 'Settings → Integrations → Usage & credits' },
      { area: 'Estimating', kind: 'improved', text: 'The start page lists only projects with estimates. “Show all projects”, or searching, finds the rest.', where: 'Estimating' },
      { area: 'Letters', kind: 'fixed', text: 'Introduction letters, contracts and proposals keep their layout with long names, emails and addresses; the Project Program PDF no longer cuts long titles or lets money overlap.', where: 'Introduction letter; Project Program PDF' },
    ],
  },
  {
    id: '2026-11-20a',
    date: '2026-11-20',
    title: 'Meetings from everyone’s calendars',
    items: [
      { area: 'Meetings', kind: 'improved', text: 'Meetings now come in from everyone’s own Google Calendar as well as the company one — not just systems@origamidb.com. A meeting several people are in comes in once; all-day, private and out-of-office events stay out. The panel lists whose calendars are read and who still needs to connect theirs (Settings → My Calendar). Press “Preview with everyone’s calendars”, then Apply, to start.', where: 'Meetings → Google Calendar' },
    ],
  },
  {
    id: '2026-11-19e',
    date: '2026-11-19',
    title: 'Edward’s notes, part 3: estimating, RFP, subs, CRM',
    items: [
      { area: 'Estimating', kind: 'improved', text: '“Share with owner” replaces “Mark as sent” and “Send to client”: the estimate goes into the owner’s portal to review and accept online, and they get a short email that it’s ready. Shared estimates show as “Shared”. PDF and Excel stay as a backup.', where: 'Estimating → an estimate' },
      { area: 'Estimating', kind: 'new', text: 'Mark estimates valid with ★ (several can be). Valid ones come first in Financials → Pre-construction, with their combined total and each subcontractor on them (and whether there’s a subcontract yet).', where: 'Estimating → project list; Financials → Pre-construction' },
      { area: 'Estimating', kind: 'new', text: 'Compare estimates: tick 2–4 of a project’s estimates (any numbers or revisions) to see each trade’s low and high side by side, with what changed between them — hide the change columns when you don’t need them.', where: 'Estimating → project → Compare estimates' },
      { area: 'Subcontractors', kind: 'new', text: 'Bid packages are run from GC & Sub Prequalify & RFP → “RFP / Bid packages”: every package across projects, with bid instructions, a site visit subs can sign up for, and their questions — each answer goes only to the sub who asked. Subs whose licences cover the scope’s CSI codes are suggested first; “not prequalified yet” never stops an invite.', where: 'GC & Sub Prequalify & RFP → RFP / Bid packages' },
      { area: 'Subcontractors', kind: 'improved', text: 'CSLB licences carry the CSI divisions they cover (a first draft, editable in Settings → Licence classifications); B-2 Residential Remodeling added. The prequal form picks licence classifications instead of free text.', where: 'Settings → Licence classifications; GC & Sub Prequalify' },
      { area: 'CRM', kind: 'improved', text: 'Each lead shows its team (PC · PM) at the top and has a “Team & roles” tab. A task filed under a stage with no one picked goes to that stage’s owner — the Project Coordinator or Project Manager — and follows them if the role changes.', where: 'CRM & Leads → a lead' },
      { area: 'People', kind: 'fixed', text: 'Business cards: a company logo spelled across lines (“ARKAY ENERGY / SOLUTIONS”) is read as the company, and the name is matched to the email (“raffie@…” → Raffie Karabed).', where: 'People → + Add → Read card' },
    ],
  },
  {
    id: '2026-11-19d',
    date: '2026-11-19',
    title: 'Edward’s notes, part 2: approvals, RFI Log, signed records, drawings',
    items: [
      { area: 'Daily report', kind: 'improved', text: 'Approve or send back a daily report right from Approvals, or when you open it in Daily Reports. Approving makes its hours count in payroll and the project’s labour cost; sending back asks the superintendent to fix it (with your note).', where: 'Approvals → Everything else → Daily report' },
      { area: 'Files', kind: 'improved', text: 'Who a file is for (Internal / Client / External) is now set by administrators and principals (i-1, i-2) only. Several at once: tick the files, then “Who it’s for…”.', where: 'Plan & File Room' },
      { area: 'RFIs', kind: 'new', text: '“Send RFI Log” on a project’s RFIs: a PDF of every RFI, open ones first, emailed to the project team and the people on the project (you choose who; everyone in Bcc).', where: 'Project → Special Actions → RFIs' },
      { area: 'RFIs', kind: 'improved', text: 'The RFI PDF now includes its drawings: after the form, each marked-up sheet, cropped around the RFI’s markups and labelled.', where: 'RFI → PDF / Send by email' },
      { area: 'Texts', kind: 'new', text: 'Mass texts: save a message as a template, and save the people you picked as a group (with its usual message). Pick a group or template next time instead of starting over.', where: 'Mass texts' },
      { area: 'FOR RECORD', kind: 'new', text: '“Send for client signature…” sends a project’s FYIs, decisions and observations to the client together (all ticked). The signed PDF has a contents page, then each item. Items the client approves show as “Codified · AP-001”; filter by codified, not yet, or a signed bundle.', where: 'FOR RECORD' },
      { area: 'Plan room', kind: 'new', text: 'Pick where the sheet number and title are: press ⌗, drag a box around the number, then one around the title — every page is read from those two places (scans too). It remembers them for the drawing.', where: 'Plan room → ⌗ (phones: ☰ menu)' },
    ],
  },
  {
    id: '2026-11-19c',
    date: '2026-11-19',
    title: 'Edward’s notes, part 1: task panel, meeting dates, RFIs, estimating',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Duplicate is now in the top bar next to ✓ Complete task; Convert to and Delete task sit just above the tags instead of at the bottom.', where: 'Any task' },
      { area: 'Tasks', kind: 'improved', text: 'A new task’s Source is whoever made it (you can change it). Tasks from the project programme come from the project’s Architect (design work) or Project / Construction Manager. Every new task starts tagged Internal.', where: 'Any task → Source' },
      { area: 'Tasks', kind: 'new', text: 'Emails linked to a task show above its activity, with their date and time and an “Open in My Mail” link.', where: 'Any task → Activity' },
      { area: 'Meetings', kind: 'fixed', text: 'A meeting brought in from notes takes the date the notes give (“Meeting Date: November 12, 2026” or the transcript header), not the day it was imported. When a meeting’s notes name another day, a note offers “Use Nov 12”.', where: 'Meetings → open a meeting → Notes' },
      { area: 'RFIs', kind: 'improved', text: 'An RFI’s drawings are listed once per sheet page with how many markups are on it — on the RFI and its PDF — instead of one line per markup.', where: 'RFI → Reference' },
      { area: 'RFIs', kind: 'new', text: 'Weekly RFI Log: every Monday, the open and answered RFIs on the projects you’re on, overdue first. Choose how you get it under RFIs in your notification settings.', where: 'Settings → My account → Notifications → RFIs' },
      { area: 'Estimating', kind: 'improved', text: 'The Estimating start page marks projects that already have estimates — how many, and when the latest changed.', where: 'Estimating' },
      { area: 'Subcontractors', kind: 'improved', text: 'The prequal review no longer asks for a W-9 — that comes when we contract with them.', where: 'GC & Sub Prequalify & RFP' },
    ],
  },
  {
    id: '2026-11-19b',
    date: '2026-11-19',
    title: 'Nightly database backup to Google Drive, checked',
    items: [
      { area: 'Backups', kind: 'improved', text: 'The database copy to Google Drive now runs every night at 3am (it was weekly). Each copy is read back from Drive and checked — every table opens and has all its rows. About a year is kept: the last 14 nights, 8 Sundays and 12 month-starts. Staging and Prod copies go in their own folders. Admins get an email if a copy fails or none is made for 36 hours. Each copy also lists where every uploaded file sits in Drive.', where: 'Settings → Google → Database copy' },
    ],
  },
  {
    id: '2026-11-19a',
    date: '2026-11-19',
    title: 'Meetings from Google Calendar, meeting clean-up, quick reimbursables, daily report hours',
    items: [
      { area: 'Daily report', kind: 'improved', text: 'Hours buttons are now 4, 8, 9, 10, 11 and 12. You can still type any other number.', where: 'Daily Report → Crew' },
      { area: 'Meetings', kind: 'new', text: 'Meetings now come in from the company Google Calendar by themselves. Before, only Gemini’s notes were fetched — and only for meetings someone had typed in, so calendar meetings never showed and transcripts were uploaded by hand. Press “Google Calendar” on Meetings, preview what would come in, then Apply: from then on, every hour, meetings a week back to two weeks ahead are added with their guests and Meet link, moved ones follow, cancelled ones are marked cancelled, and Gemini’s notes are read in after each meeting. Archived or deleted meetings are never brought back.', where: 'Special Actions → Meetings → Google Calendar' },
      { area: 'Meetings', kind: 'new', text: 'Archive and delete meetings. Open a meeting and press Archive (hidden, can be brought back) or Delete. To clean up several at once — test meetings, empty records — press Select, tick them, then Archive or Delete. Archived ones are under the Archived tab, with Bring back. Grouped meetings from the Special Actions Log can be archived; their entries stay in the log.', where: 'Special Actions → Meetings → Select' },
      { area: 'Reimbursables', kind: 'improved', text: 'Quick expenses: only the project and the CSI code are needed, plus a photo of the receipt (on a phone the button opens the camera). Anything left empty waits as “Needs details” for the project’s Project Coordinator, who is told and fills in the description, cost and date — then it goes for approval as usual.', where: 'Financials → Reimbursables → + Expense' },
      { area: 'People', kind: 'improved', text: 'Cleaner categories: internal staff pick their role from one list (Executive, Administrator, Project Manager, Architect, Construction Manager, Estimator, Project Coordinator, Designer, Accounting, Superintendent, Foreman, Laborer), so the same role isn’t typed two ways — “PM” or “Site Super” is saved as Project Manager / Superintendent. Consultants pick from the full discipline list in Edward’s sheet (Arborist, Title Insurance, Waterproofing, Acoustical, Lighting, Attorney and more). Roles that already exist twice are merged under Settings → Roles → Duplicate roles.', where: 'People → + Add' },
      { area: 'Daily report', kind: 'fixed', text: 'Pressing Delete or Backspace in the hours box only clears the hours — the worker stays on the sheet. Only “× Remove” takes a worker off. Workers with no hours are counted at the top.', where: 'Daily Report → Crew' },
    ],
  },
  {
    id: '2026-11-18h',
    date: '2026-11-18',
    title: 'Site crews: each supervisor sees only his workers',
    items: [
      { area: 'Projects', kind: 'new', text: 'Site crews on a project’s People tab: a column for each supervisor (the project’s superintendent and foreman, or anyone you add) and one for workers not in a crew yet. Tick workers and press “Put in this crew”.', where: 'Project → People → Site crews' },
      { area: 'Daily report', kind: 'improved', text: 'A supervisor’s daily report lists only his own crew on that project — no company-wide list, so no picking the wrong person. Each row has a clear “× Remove”. If no crew is set up for him yet, it says to ask the office. Admins, PMs and Manpower managers still see all project staff and can add anyone.', where: 'Daily Report (field)' },
      { area: 'Manpower', kind: 'improved', text: 'Each deployed worker’s row has a “Reports to” menu, so existing deployments can be put in a crew too.', where: 'Manpower → Deployment' },
    ],
  },
  {
    id: '2026-11-18g',
    date: '2026-11-18',
    title: 'Client approvals: several items, one signature',
    items: [
      { area: 'Projects', kind: 'new', text: 'Send RFIs, FOR RECORD decisions and observations, and change orders to the client together. They get one link, approve or decline each item (a decline needs a reason) and sign once. Each item’s history records the answer, an approved change order is recorded as client-approved (a declined one as rejected), and the signed PDF is saved in the project’s files under Approvals.', where: 'Project → Special Actions → Client approvals' },
    ],
  },
  {
    id: '2026-11-18f',
    date: '2026-11-18',
    title: 'Weekly reports saved to the project files',
    items: [
      { area: 'Daily reports', kind: 'new', text: 'The weekly report can be saved as a PDF in the project’s files (Reports › Weekly), as a snapshot of that week. Every Monday, last week’s report is saved by itself for each project that filed reports. Saving a week again adds a new version of the same file.', where: 'Daily Reports → Weekly report → Save PDF to project files' },
    ],
  },
  {
    id: '2026-11-18e',
    date: '2026-11-18',
    title: 'Today on the dashboard, and RFI alerts',
    items: [
      { area: 'Dashboard', kind: 'new', text: 'A “Today” panel at the top: your Emergency and Urgent tasks, tasks overdue or due today, and your RFIs — overdue, due in the next two days, or waiting on you. Click any line to open it.', where: 'Dashboard → Today' },
      { area: 'RFIs', kind: 'new', text: 'RFI alerts: you hear when you become an RFI’s owner or an RFI is sent to you, and when an open RFI you own or were sent is due tomorrow or past due. Choose how (text, email, daily digest…) under RFIs in your notification settings.', where: 'Settings → My account → Notifications → RFIs' },
    ],
  },
  {
    id: '2026-11-18d',
    date: '2026-11-18',
    title: 'Fixes: text credits message, a meeting that wasn’t one',
    items: [
      { area: 'Texts', kind: 'fixed', text: 'When Quo refuses a text for lack of credits, the message now says which allowance ran out and where to add more: texts sent from Origami use Quo’s API credits (Quo → Settings → Billing), which are separate from the plan’s included texts shown in Quo.', where: 'Sending a text' },
      { area: 'Meetings', kind: 'fixed', text: 'Special Actions entries made without a meeting no longer show up as an “Internal meeting” on the day they were made (that was the Nov 16 meeting next to the real Nov 12 one).', where: 'Meetings' },
    ],
  },
  {
    id: '2026-11-18c',
    date: '2026-11-18',
    title: 'Clearer task buttons and tidier Meetings filters',
    items: [
      { area: 'Tasks', kind: 'improved', text: '“✓ Close task” is now “✓ Complete task”, so it isn’t confused with “Save & close”. Complete task finishes the task and archives it; Save & close only closes the panel.', where: 'Any task' },
      { area: 'Meetings', kind: 'improved', text: 'The filters fit on one row: status and meeting type are dropdowns (with counts) instead of two more rows of buttons.', where: 'Meetings' },
    ],
  },
  {
    id: '2026-11-18b',
    date: '2026-11-18',
    title: 'Widen the task panel by dragging',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Drag the left edge of a task panel to make it wider or narrower. It remembers the width on this computer; double-click the edge to go back to the normal size.', where: 'Any task panel → its left edge' },
    ],
  },
  {
    id: '2026-11-18a',
    date: '2026-11-18',
    title: 'Task panel: one set of buttons, the same everywhere',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'The checkbox and ✕ beside a task’s title are gone — they did the same as the buttons at the top. Every task panel (task boards, Special Actions Log, Phase Board) now has the same bar: ✓ Close task (or ✓ Mark done on a subtask), Close without saving, and Save & close. Esc or clicking outside still saves and closes.', where: 'Any task' },
    ],
  },
  {
    id: '2026-11-17i',
    date: '2026-11-17',
    title: 'Pre-construction in Financials',
    items: [
      { area: 'Financials', kind: 'new', text: 'A Pre-construction view lists every estimate and revision side by side — build cost, the high end of the range, the design / precon fee and the total — so you can compare how the numbers moved.', where: 'Project → Financials → Pre-construction' },
      { area: 'Financials', kind: 'new', text: '“Invoice precon fees…” makes a draft invoice for design or pre-construction fees from an estimate, before the contract is signed. These invoices sit outside the contract value: they don’t use it up or lock it. Also available before client billing is set up.', where: 'Project → Financials → Pre-construction' },
    ],
  },
  {
    id: '2026-11-17h',
    date: '2026-11-17',
    title: 'Estimating timers, CSI codes on trades, prequal with the bid, Policies in Help',
    items: [
      { area: 'Estimating', kind: 'new', text: 'A sent estimate shows how long it has been waiting on the client (“Sent · waiting 9 days”), in amber after a week. It stays in Estimating, not on the dashboard.', where: 'Estimating → a project' },
      { area: 'Trades', kind: 'improved', text: 'Trade lists show the CSI division next to each trade (e.g. “26 · Electrician”, “C-10 Electrical · CSI 26”) so trades line up with estimate line items.', where: 'Workforce, Contractors, People → Sub / Vendor' },
      { area: 'Bids', kind: 'improved', text: 'Subs no longer have to be prequalified before you invite them to bid: the bid email carries the prequal form, and full qualification comes before construction. Only a sub whose prequal was turned down can’t be invited.', where: 'Estimating → Bid packages → Invite' },
      { area: 'Prequal', kind: 'improved', text: 'The W-9 is asked for at contract signing, not on the prequal form.', where: 'Prequal form' },
      { area: 'Help', kind: 'new', text: 'Policies & procedures: SOPs, service levels and the disaster-recovery plan in one place for the team. Administrators add each as a link to the document.', where: 'Help & Support → Policies' },
    ],
  },
  {
    id: '2026-11-17g',
    date: '2026-11-17',
    title: 'RFIs: drawings and numbered callouts, kept off the set until answered',
    items: [
      { area: 'RFIs', kind: 'new', text: 'An RFI now shows its drawings and numbered callouts near the top, so the reviewer knows where to look. “✎ Mark up for this RFI” opens the drawing on the RFI’s own layer, which only our team sees — trades aren’t confused by markups before the RFI is vetted.', where: 'RFI → Drawings & callouts' },
      { area: 'RFIs', kind: 'new', text: 'Once the RFI is answered (or closed), “Publish to the drawing set” moves its markups onto a normal layer everyone on the drawing sees. It’s noted in the RFI’s history.', where: 'RFI → Drawings & callouts' },
      { area: 'RFIs', kind: 'fixed', text: 'On the RFI page the RFI panel could be cut off at the bottom of the list; it now opens full height.', where: 'RFI' },
    ],
  },
  {
    id: '2026-11-17f',
    date: '2026-11-17',
    title: 'Every file says who it’s for',
    items: [
      { area: 'File Room', kind: 'new', text: 'Each file carries a tag: 🔒 Internal (our team only), 👤 Client (our team and the client) or 🌐 External (everyone on the project). Clients and outside people only see the files their tag allows; folder rules still apply too. Change it in the file’s panel, or pick several files and use “Who it’s for…”. New files in the build set start as Client, everything else as Internal.', where: 'File Room → a file → Who it’s for' },
      { area: 'File Room', kind: 'new', text: 'Administrators: a one-time banner lists the existing build-set files clients would stop seeing (older files count as Internal). Preview it, then Apply to tag them Client. Nothing changes until you press Apply.', where: 'File Room (admins)' },
    ],
  },
  {
    id: '2026-11-17e',
    date: '2026-11-17',
    title: 'Tasks: epics, and merging duplicates',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Epics tie related tasks together on a board (e.g. “PG&E service”, “Permits”). Add one with + Epic, pick it in a task’s Epic field, click it to see only its tasks, and see its progress and target date at a glance. “Group by epic” lays the List view out by epic.', where: 'Task board → Epics' },
      { area: 'Tasks', kind: 'new', text: 'Merge duplicates: open the task to keep, press ⇲ Merge duplicates… and tick the copies. Their files, comments and full history move onto it, their subtasks move under it, and each copy becomes a closed subtask marked “Merged into …”. Nothing is deleted.', where: 'Task → ⇲ Merge duplicates…' },
    ],
  },
  {
    id: '2026-11-17d',
    date: '2026-11-17',
    title: 'Tasks: a reason for moving an overdue date, and the same three close buttons',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Moving or clearing the due date of an overdue task now asks why (Client hold, Waiting on others, Scope change, Weather or your own words). The reason is kept in the task’s history.', where: 'Task → Due date' },
      { area: 'Tasks', kind: 'improved', text: 'Every task panel has the same three buttons at the top: ✓ Close task (complete and archive), Close without saving (drops changes not saved yet) and Save & close.', where: 'Task boards and the Special Actions Log' },
      { area: 'Tasks', kind: 'improved', text: 'Clients and consultants on a subtask now see the name of its parent task, and someone on a parent task sees its subtasks (except internal ones).', where: 'Task boards' },
    ],
  },
  {
    id: '2026-11-17c',
    date: '2026-11-17',
    title: 'From the Nov 17 meeting: View as, dates and the daily report crew',
    items: [
      { area: 'View as', kind: 'fixed', text: 'A project’s own team (its Project manager, Superintendent and so on) now counts as being on the project, and Dashboard items from other projects no longer show. The yellow bar says whether the person sees only their projects or, because of their role, every project.', where: 'Top bar → View as…' },
      { area: 'Dates', kind: 'fixed', text: 'Some screens took “today” from world time, so in the evening a report or a week could show the next day. Dates now follow your own day.', where: 'Daily reports, Meetings, Dashboard' },
      { area: 'Daily report', kind: 'improved', text: 'The worker list shows the supervisor’s own crew first, with a switch for everyone on the project. People not deployed on the project are only offered after “Add someone not on this project…”. Set who a worker reports to when you deploy or transfer them.', where: 'Daily report → Crew; Manpower → Deployment → Reports to' },
    ],
  },
  {
    id: '2026-11-17b',
    date: '2026-11-17',
    title: 'The full menu on phones and tablets',
    items: [
      { area: 'Menu', kind: 'fixed', text: 'On a phone or tablet the left menu showed only a few icons, and the other sections couldn’t be opened. Tap ☰ at the top of the icon strip for the full menu with names, every section and search; picking a page or tapping outside closes it.', where: 'Left menu → ☰' },
    ],
  },
  {
    id: '2026-11-17a',
    date: '2026-11-17',
    title: 'View as works on a phone',
    items: [
      { area: 'Admin', kind: 'fixed', text: 'On an iPhone, the View as list opened off the edge of the screen under the side menu. It now spans the screen below the header, and the button stays on one line.', where: 'Top bar → View as…' },
    ],
  },
  {
    id: '2026-11-16b',
    date: '2026-11-16',
    title: 'Markup text: readable on big drawings, easy to move and size',
    items: [
      { area: 'Markups', kind: 'fixed', text: 'Text on large drawings (like a 36×24 sheet) came out tiny. New text now reads at a normal size on any sheet; the size menu shows “12 pt (×3)” on a big sheet.', where: 'Plan room → Mark up → Text' },
      { area: 'Markups', kind: 'improved', text: 'Drag your text to move it, even with the Text tool still on, and drag its corner square to make the letters any size. A−/A+ still step through the sizes, now up to 72 pt.' },
    ],
  },
  {
    id: '2026-11-16a',
    date: '2026-11-16',
    title: 'Pick the funding source on invoices and change orders',
    items: [
      { area: 'Financials', kind: 'improved', text: 'An owner invoice and a change order now show “Paid from”: pick the loan, owner cash or other source that pays it right there. It appears once the project has funding sources.', where: 'Project → Financials → an invoice or change order' },
    ],
  },
  {
    id: '2026-11-15b',
    date: '2026-11-15',
    title: 'Quo tasks come into ODIN',
    items: [
      { area: 'Tasks', kind: 'new', text: 'A task made in Quo comes in as a Task, saying where it came from (“Quo, text from Alton HVAC to Edward on Oct 21…”) and given to the person with the same email. Done or reopened here changes it in Quo; completed, reopened, edited or deleted in Quo updates it here.', where: 'Settings → Text messages → Quo tasks (Connect, then Preview and Import the open ones)' },
    ],
  },
  {
    id: '2026-11-15a',
    date: '2026-11-15',
    title: 'My Mail opens straight away',
    items: [
      { area: 'Mail', kind: 'improved', text: 'My Mail shows the email it already loaded as soon as you open it, then checks Gmail for new mail (“Checking for new mail…”). Only new or changed conversations are fetched again, and a conversation you already opened shows at once. Press Refresh to check again.', where: 'Special Actions → My Mail' },
    ],
  },
  {
    id: '2026-11-14h',
    date: '2026-11-14',
    title: 'Fix: signing in by email failed',
    items: [
      { area: 'Sign-in', kind: 'fixed', text: 'Signing in (and anything that looks a person up by email) failed with a database error after second emails were added. It works again, for main and second emails.' },
    ],
  },
  {
    id: '2026-11-14g',
    date: '2026-11-14',
    title: 'File Room: standard folders for drawings and photos',
    items: [
      { area: 'File Room', kind: 'new', text: 'Projects start with Drawings & Plans / Base sets and Markups, and Photos / Tasks and FOR RECORD, unless Settings lists your own folders. Administrators can preview which open projects are missing them and add them in one go.', where: 'Settings → Google Workspace → Standard project folders → Existing projects' },
      { area: 'Markups', kind: 'improved', text: 'A saved marked-up copy now goes into the project’s Drawings & Plans / Markups folder instead of next to the drawing.' },
      { area: 'Tasks', kind: 'improved', text: 'Photos added to a project’s task go into its File Room under Photos / Tasks (FOR RECORD entries: Photos / FOR RECORD). Other files, and photos already uploaded, stay where they are.' },
    ],
  },
  {
    id: '2026-11-14f',
    date: '2026-11-14',
    title: 'Weekly database copy and an uptime check',
    items: [
      { area: 'Settings', kind: 'new', text: 'Every Sunday at 3am a copy of the whole database (each table as JSON, zipped) goes to the “Origami System Backups” folder in Drive; the last 8 are kept and passwords and sign-in secrets are left out. Administrators can switch it off or press Back up now.', where: 'Settings → Google Workspace → Database copy' },
      { area: 'System', kind: 'new', text: 'The app is checked every 15 minutes. If it doesn’t answer twice in a row, the repository admins get GitHub’s failure email (and IT gets a text once the Quo details are added).' },
    ],
  },
  {
    id: '2026-11-14e',
    date: '2026-11-14',
    title: 'More than one building on a lot (Main house + ADU)',
    items: [
      { area: 'Projects', kind: 'new', text: 'Add a structure such as an ADU to a project. It gets its own copy of the programme’s phases and tasks, and the phase board has a picker to switch between buildings (double-click a name to rename it, or remove it before its work starts).', where: 'Project → Design / Build → + Structure' },
      { area: 'Schedule', kind: 'new', text: 'Projects with more than one structure show one lane per building, or every phase merged in date order.', where: 'Schedule → Structures side by side / Merged' },
    ],
  },
  {
    id: '2026-11-14d',
    date: '2026-11-14',
    title: 'Funding sources on a project',
    items: [
      { area: 'Financials', kind: 'new', text: 'Add where a project’s money comes from — a construction loan, the owner’s cash or another source — with the amount approved. Each shows what’s been invoiced to it, paid and left, and the top line shows the gap still to cover against the contract with approved change orders.', where: 'Project → Financials → Funding' },
      { area: 'Financials', kind: 'new', text: 'Pick which source pays each owner invoice and approved change order (“Paid from”).', where: 'Project → Financials → Funding' },
    ],
  },
  {
    id: '2026-11-14c',
    date: '2026-11-14',
    title: 'Sub invoices: retention and lien releases',
    items: [
      { area: 'Vendor portal', kind: 'new', text: 'Each invoice a sub sends shows the total, the retention held (10% unless set) and what’s payable now. Subs upload their signed lien release on the invoice, and a final release to have retention paid.', where: 'Portal → Invoices' },
      { area: 'Job cost', kind: 'new', text: 'A Sub invoices tab lists portal invoices with retention and the releases uploaded. Mark each release’s type after opening it; a sub’s invoice can’t be marked paid until a conditional release is checked.', where: 'Project → Financials → Job cost → Sub invoices' },
      { area: 'Job cost', kind: 'new', text: 'Release retention records the payout on a subcontract once its conditional final release is checked, then shows it waiting for the unconditional final.' },
    ],
  },
  {
    id: '2026-11-14b',
    date: '2026-11-14',
    title: 'See when email is opened; email from People and leads',
    items: [
      { area: 'Mail', kind: 'new', text: 'Email you send from My Mail shows when it was opened (“Opened 3× · last Tue”). Untick “Track opens” for one you’d rather not track. It counts when the email’s images load, so treat it as a guide.' },
      { area: 'People', kind: 'new', text: 'A person’s page and a lead show your emails with them, newest first, and an Email button that starts one.', where: 'People → a person; CRM → a lead' },
    ],
  },
  {
    id: '2026-11-14a',
    date: '2026-11-14',
    title: 'My Mail: drafts and templates',
    items: [
      { area: 'Mail', kind: 'new', text: 'Inbox, Sent and Drafts. What you write saves itself as a Gmail draft a few seconds after you stop typing, so it’s in Gmail too; open it later from Drafts and send it.', where: 'Special Actions → My Mail' },
      { area: 'Mail', kind: 'new', text: 'Email templates: save your own, or (administrators) share them with everyone. Picking one fills in the person’s name, the project and your name.', where: 'My Mail → Templates' },
    ],
  },
  {
    id: '2026-11-13u',
    date: '2026-11-13',
    title: 'Meeting notes from meetings you attend',
    items: [
      { area: 'Meetings', kind: 'improved', text: 'Gemini notes now come in for meetings you attend but don’t organise, and for meetings on an apogeec.com calendar: Origami looks through the attendees’ own Google connections when the office account can’t see the notes.', where: 'Settings → My Calendar → Reconnect (once)' },
      { area: 'Sign-in', kind: 'improved', text: 'Your own calendar and mail can be on any Google domain (Origami or Apogee).' },
    ],
  },
  {
    id: '2026-11-13t',
    date: '2026-11-13',
    title: 'My Mail: your Gmail in Origami',
    items: [
      { area: 'Mail', kind: 'new', text: 'Connect your own Gmail to read, search and answer your mail here, with attachments. Only you see your mailbox.', where: 'Special Actions → My Mail' },
      { area: 'Mail', kind: 'new', text: '“Link to…” puts a conversation on a lead, project or task so the team can read it there. Mail links itself when it has #P-45 (a project), #L-… (a lead) or a task number like #NARV-T-2026-0001, and when it’s from a lead.' },
      { area: 'Projects', kind: 'new', text: 'Projects, leads and tasks show the email linked to them.' },
    ],
  },
  {
    id: '2026-11-13s',
    date: '2026-11-13',
    title: 'GC & Sub Prequalify',
    items: [
      { area: 'Preconstruction', kind: 'new', text: 'GC & Sub Prequalify: each company’s licence, insurance (with expiry dates), trades, years in business, references and W-9, reviewed and approved or turned down. Send a sub a private link to fill it in and upload their documents themselves.', where: 'Preconstruction → GC & Sub Prequalify & RFP' },
      { area: 'Estimating', kind: 'improved', text: 'Bid packages can only be sent to prequalified subs whose licence and insurance are current; the others show why.', where: 'Estimating → Bid packages → Invite subs' },
    ],
  },
  {
    id: '2026-11-13r',
    date: '2026-11-13',
    title: 'Contracts: California three-day cancel and draw schedule',
    items: [
      { area: 'Contracts', kind: 'new', text: '{{cancel_by}} shows the last day the owner can cancel: midnight at the end of the third business day (Monday to Friday, not counting federal holidays) after they sign. Before they sign it explains how it’s worked out.' },
      { area: 'Contracts', kind: 'new', text: 'A draw schedule on each contract — down payment, mobilization and progress payments as % or $. The down payment can’t be more than $1,000 or 10% of the price, and the payments must add up to the price before it can be sent. {{draw_schedule}} puts the table in the contract.', where: 'Contracts → a draft → Draw schedule' },
      { area: 'Contracts', kind: 'new', text: '{{drawing_list}} lists the files attached as Drawings. “+ California clauses” adds the drawings section, the three-day right to cancel and the notice of cancellation to a template.', where: 'Settings → Contract templates' },
    ],
  },
  {
    id: '2026-11-13q',
    date: '2026-11-13',
    title: 'Estimates: quantities, cost per square foot and total profit',
    items: [
      { area: 'Estimating', kind: 'new', text: 'Each line has Qty, Unit (SF, LF, EA, LS…) and Unit cost — fill them and Qty × Unit cost becomes the sub cost (e.g. 3 shower pans × $5,000). Typing a sub cost straight in still works.', where: 'Estimating → a sheet → Subcontractor columns' },
      { area: 'Estimating', kind: 'new', text: 'Enter the total square feet to see the cost per square foot for the job and for each scope.', where: 'Estimating → Totals' },
      { area: 'Estimating', kind: 'new', text: 'General Liability can be typed as dollars per $1,000 (e.g. $7) as well as a %; a Total profit line shows markups plus profit, in dollars and as a % of the project.' },
      { area: 'Estimating', kind: 'new', text: '“Duplicate scope” copies a scope with all its lines and notes right below it.', where: 'Estimating → a scope’s ⋯ menu' },
      { area: 'Clients', kind: 'improved', text: 'The estimate email no longer attaches a PDF — the client reviews and accepts it in the system, and their dashboard lists their estimates.' },
    ],
  },
  {
    id: '2026-11-13p',
    date: '2026-11-13',
    title: 'Two-step sign-in by text or email',
    items: [
      { area: 'Sign-in', kind: 'new', text: 'Staff can get their sign-in code by text message or email instead of an authenticator app — chosen when setting it up. A code works for 10 minutes, once; “Send a new code” is there if it doesn’t arrive.' },
      { area: 'Settings', kind: 'new', text: 'Switch how your codes come (app, text, email, or a different mobile) — the first code from the new way confirms it.', where: 'Settings → Two-step sign-in' },
      { area: 'Settings', kind: 'new', text: 'Administrators choose which ways are allowed (texts cost per message) and can switch two-step sign-in off for everyone.', where: 'Settings → Two-step sign-in' },
    ],
  },
  {
    id: '2026-11-13o',
    date: '2026-11-13',
    title: 'Texts: opt out, settings link and mass texts',
    items: [
      { area: 'Texts', kind: 'new', text: 'Every text now ends with “Reply STOP to opt out” and a link where the person chooses which texts they get (project updates, announcements) or stops them all. People who opted out aren’t texted.' },
      { area: 'Texts', kind: 'new', text: 'STOP and START replies are picked up from Quo once its webhook is added (Settings → SMS shows the address and takes the signing secret).', where: 'Settings → SMS' },
      { area: 'People', kind: 'new', text: 'Mass texts: pick people (by project, company or kind) and CRM leads (by stage), write one message with {first name}, see who is skipped and why, then each person gets their own text — never a group thread. Progress and past sends are kept.', where: 'People → Mass text' },
    ],
  },
  {
    id: '2026-11-13n',
    date: '2026-11-13',
    title: 'Projects tidy themselves; task lists stay current',
    items: [
      { area: 'Projects', kind: 'new', text: 'Closed-out and cancelled projects move to the archive 10 days after they reach that stage. Administrators see what it would do first and switch it on with “Apply and switch on”. “Archived” lists them, and Restore brings one back.', where: 'Projects' },
      { area: 'Projects', kind: 'new', text: 'A project can be marked Internal (e.g. business development). Internal projects can be filtered on their own and are never shown to clients or subs.', where: 'Projects → a project → Internal project' },
      { area: 'Tasks', kind: 'fixed', text: 'Task lists, the programme and the dashboard always load fresh, and everything reloads when you come back to the tab — a teammate’s update shows on your next refresh.' },
      { area: 'Tasks', kind: 'improved', text: 'The task dashboard says what each number means; Incomplete is broken down by status.' },
    ],
  },
  {
    id: '2026-11-13m',
    date: '2026-11-13',
    title: 'More than one email per person',
    items: [
      { area: 'Admin', kind: 'new', text: 'A person can have other email addresses as well as their main one — for example an apogeec.com address and an Origami one. Signing in (password or Google), their People record, project access, timesheets and their employee record all match any of them. An address can only belong to one account.', where: 'Admin → users → “+ other emails”; Manpower → employee → Contact → Other emails' },
    ],
  },
  {
    id: '2026-11-13l',
    date: '2026-11-13',
    title: 'QA/QC checklists, and where backup sheets go',
    items: [
      { area: 'QA/QC', kind: 'new', text: 'QA/QC checklists: inspections and quality checks tied to a programme task (e.g. Final Inspection) or a label. Every project’s matching task gets the checklist when its programme is set up, and open tasks that already exist get it as soon as the checklist is saved.', where: 'QA/QC & Safety → QA/QC → QA/QC templates' },
      { area: 'QA/QC', kind: 'new', text: 'The QA/QC page lists every QA/QC checklist on tasks across your projects, with how many items are done; pick a project to narrow it and click one to open the project’s programme.', where: 'QA/QC & Safety → QA/QC' },
      { area: 'Settings', kind: 'new', text: 'Backup sheets can go in a folder inside each project’s Drive folder (e.g. Admin / Backups). Existing sheets move there at the next refresh.', where: 'Settings → Google Workspace → Backup sheets' },
    ],
  },
  {
    id: '2026-11-13k',
    date: '2026-11-13',
    title: 'Tasks go to the role, and the role to the person',
    items: [
      { area: 'Projects', kind: 'new', text: 'Each project has a team: who is its Project Manager, Project Coordinator, Estimator, Architect, Designer, Superintendent, Foreman, Admin, Accounting and Permits person. Programme tasks given to a role go to whoever fills it — when the project is set up, and whenever the team changes. A person picked by hand is never changed.', where: 'Projects → a project → People → Project team' },
      { area: 'Projects', kind: 'new', text: 'The team comes over from the CRM when a lead becomes a project. Projects converted before this are listed for administrators with “Copy the CRM team”.', where: 'Projects' },
      { area: 'Tasks', kind: 'new', text: 'A task given to a role nobody fills shows “Project Coordinator — unfilled” in amber, and the project team shows how many tasks wait on each empty role.' },
      { area: 'CRM', kind: 'improved', text: 'The lead’s Internal Team has the same roles as the project team (Admin, Accounting and Permits added).' },
    ],
  },
  {
    id: '2026-11-13j',
    date: '2026-11-13',
    title: 'Restricted File Room folders',
    items: [
      { area: 'File Room', kind: 'new', text: 'Keep a folder — and everything inside it — to staff only, or to chosen roles, companies and people. Others on the project don’t see it in the tree, the file lists, searches, All Files, progress photos or the contract and RFI file pickers, and can’t open its files by link. Administrators and File Room managers always see everything.', where: 'File Room → open a folder → Restrict…' },
      { area: 'File Room', kind: 'new', text: 'A 🔒 marks restricted folders.' },
    ],
  },
  {
    id: '2026-11-13i',
    date: '2026-11-13',
    title: 'View as: see the app as any role or person',
    items: [
      { area: 'Admin', kind: 'new', text: 'Administrators can view the app as a role (e.g. Client Closed Book, Internal Super) or as a person: their menus, projects and data, exactly as the server gives them. It’s read-only — nothing can be changed while viewing as — and a yellow bar shows who you’re viewing as, with “Stop viewing as”.', where: 'Top bar → View as…' },
      { area: 'Admin', kind: 'improved', text: 'The old “View as: Internal / Client / Consultant” switch, which only showed sample dashboards, is gone.' },
    ],
  },
  {
    id: '2026-11-13h',
    date: '2026-11-13',
    title: 'Two-step sign-in for staff',
    items: [
      { area: 'Sign-in', kind: 'new', text: 'Staff sign in in two steps: after the password or Google, a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…). The first time, you scan a QR code and get 10 backup codes to keep. Clients, subs and guest links are unchanged.', where: 'Sign in' },
      { area: 'Sign-in', kind: 'new', text: '“Remember this device” skips the code on that browser for 30 days. Lost your phone? Use a backup code (each works once), or ask an administrator to reset your two-step sign-in.' },
      { area: 'Settings', kind: 'new', text: 'Two-step sign-in in your settings: on since when, backup codes left, and new backup codes.', where: 'Settings → Two-step sign-in' },
      { area: 'Admin', kind: 'new', text: 'User Access shows whether each staff member has two-step sign-in on, with “Reset 2-step” for a lost phone.', where: 'Admin → User Access & Roles' },
    ],
  },
  {
    id: '2026-11-13g',
    date: '2026-11-13',
    title: 'People are linked to projects, not project names',
    items: [
      { area: 'People', kind: 'improved', text: 'Renaming a project no longer cuts people off it: clients, consultants and subs stay linked to the project itself, and their record shows the new name.' },
      { area: 'People', kind: 'new', text: 'People still linked by name are listed with the project each name becomes, and names that match no project (to fix); “Link by project” moves them.', where: 'People' },
      { area: 'People', kind: 'improved', text: '“Projects they can access” lists the real projects, so a new project can be picked before anyone is on it, and names no longer in use are marked ⚠.', where: 'People → a person → Projects they can access' },
    ],
  },
  {
    id: '2026-11-13f',
    date: '2026-11-13',
    title: 'Estimating: bid packages for subs',
    items: [
      { area: 'Estimating', kind: 'new', text: '“Bid packages”: pick scopes of an estimate to send to subs for pricing. They get the scope, its lines and the inclusions / exclusions — never our costs, markup or prices.', where: 'Estimating → an estimate → Bid packages' },
      { area: 'Estimating', kind: 'new', text: 'Invite subs from the Contractors list: each gets an email with a private link (or copy the link for a sub without email). They price each line or give a total, add notes, or decline — on a phone or computer, no account. Each invite shows on the Contractors page as a bid (invited, then pending, awarded or not).' },
      { area: 'Estimating', kind: 'new', text: 'Compare the prices line by line, with the lowest total marked. “Use this bid” puts that sub’s prices into the draft revision as sub cost and names them (a total only is spread over the lines by their current cost); they’re marked awarded and the others not.' },
    ],
  },
  {
    id: '2026-11-13e',
    date: '2026-11-13',
    title: 'Estimating: set up the job from an accepted estimate',
    items: [
      { area: 'Estimating', kind: 'new', text: '“Set up the job” on an accepted estimate shows what it will make, then makes it: the contract value (the accepted total), the cost budget per CSI code (direct cost before markup; GR and General Liability under 01), a draft subcontract for each named sub on “Subcontract used” lines, and a billing milestone for each payment on the schedule. Untick anything you’ll do by hand; each step runs once.', where: 'Estimating → an accepted estimate → Set up the job' },
      { area: 'Estimating', kind: 'new', text: '“Mark accepted…” records a client who accepted on paper or by email, for a sent estimate.', where: 'Estimating → a sent estimate' },
    ],
  },
  {
    id: '2026-11-13d',
    date: '2026-11-13',
    title: 'Estimating: send an estimate, and the client accepts it online',
    items: [
      { area: 'Estimating', kind: 'new', text: 'A “Letter” tab beside the sheet for the words of the client’s letter: opening, description of work, terms, notes and closing. The scopes, inclusions / exclusions and totals come from the sheet.', where: 'Estimating → an estimate → Letter' },
      { area: 'Estimating', kind: 'new', text: '“PDF” shows the client’s copy on the letterhead, with the money the project’s book type allows (closed book: prices only; open book: costs and markups too).', where: 'Estimating → an estimate → PDF' },
      { area: 'Estimating', kind: 'new', text: '“Send to client…” emails the PDF with a link to accept it online (to the bill-to contact unless you give another address). A draft is marked sent and frozen.', where: 'Estimating → an estimate → Send to client…' },
      { area: 'Estimating', kind: 'new', text: 'The client reads the estimate on their phone or computer, types their name and signs. The revision becomes Accepted, the signed PDF is filed in the project’s File Room (Estimates), and whoever sent it gets an email. A replaced revision can’t be signed — the page points to the latest.' },
      { area: 'Estimating', kind: 'new', text: '“Excel” downloads the estimate as a spreadsheet — the lines your role may see, scope subtotals as formulas, GR and totals, and a sheet of the inclusions / exclusions / assumptions.', where: 'Estimating → an estimate → Excel' },
    ],
  },
  {
    id: '2026-11-13c',
    date: '2026-11-13',
    title: 'Estimating: each role sees only the money it should',
    items: [
      { area: 'Estimating', kind: 'new', text: 'Estimates follow the financial data types in User Access & Roles (Line items amount, Subcontracted total, Markups, Line item total, Subtotal, General Requirements, Profit, Contingency, Total construction). A role sees only the figures it’s allowed — for example a Super sees costs and line totals but not markups, GR, profit or the totals. Hidden amounts never leave the server.', where: 'Estimating' },
      { area: 'Estimating', kind: 'new', text: 'Someone who can’t see all of an estimate’s money can still edit descriptions, notes, strategies and subs, but not amounts; saving never changes what they couldn’t see.' },
      { area: 'Financials', kind: 'new', text: 'Book type per project — Open book, Modified open book, Closed book or Lump sum closed book. The client’s copy of the estimate shows what that client role may see.', where: 'Project → Financials → Settings' },
      { area: 'Projects', kind: 'fixed', text: 'A project’s contract amount was still shown on the project page and the Design board to roles without financial access. Fixed.' },
    ],
  },
  {
    id: '2026-11-13b',
    date: '2026-11-13',
    title: 'Estimating: totals beside the sheet, General Liability as a rate, compare revisions',
    items: [
      { area: 'Estimating', kind: 'improved', text: 'The Estimating page groups projects into CRM, Design, Precon (Kickoff) and Construction, each with its count; fold any you don’t need (remembered). Closed and cancelled projects show with “Show closed & cancelled”. Searching looks through all of them.', where: 'Estimating' },
      { area: 'Estimating', kind: 'new', text: 'Compare two revisions: every scope and line added, removed or changed, the old and new value of what changed (sub cost, markup, price, strategy, sub), ↑ / ↓ with the amount, and the totals side by side. “Only changes” hides what stayed the same.', where: 'Estimating → an estimate with more than one revision → Compare…' },
      { area: 'Estimating', kind: 'new', text: 'Restore an older revision: open it and press “Restore as new draft” — it’s copied as the next revision, and the later ones stay as they were.', where: 'Estimating → an older revision' },
      { area: 'Estimating', kind: 'improved', text: 'On a wide screen, General Requirements, General Liability and the totals sit in a panel beside the sheet, so direct costs and the below-the-line figures are visible together. “Totals panel” closes it (the button then shows the total); on iPad and phones they stay below the sheet.', where: 'Estimating → an estimate' },
      { area: 'Estimating', kind: 'new', text: 'General Liability is worked out as a rate: GL % × (Subtotal + GR), counted in the total build cost like GR (formula F20 behind the ⓘ). Leave it empty for none. A company default comes from the default template.', where: 'Estimating → an estimate → General Liability' },
      { area: 'Estimating', kind: 'improved', text: 'New estimates no longer start with a “General Liability” lump-sum GR line. Existing estimates keep theirs and their totals don’t change; if you set a GL rate, a note reminds you to exclude that GR line.' },
    ],
  },
  {
    id: '2026-11-13a',
    date: '2026-11-13',
    title: 'Estimating: Edward’s performing strategies',
    items: [
      { area: 'Estimating', kind: 'improved', text: 'Performing strategy now offers Subcontract used, Subcontract required, Self perform, OFCI, Subcontractor procures, Prime procures, Designer procures and Not In Scope.', where: 'Estimating → an estimate → Performing strategy' },
      { area: 'Estimating', kind: 'new', text: 'Naming a sub on a line sets “Subcontract used”, clearing it sets “Subcontract required”, and OFCI pricing sets OFCI. A strategy you picked yourself (self perform, procures, not in scope) is left alone.' },
      { area: 'Estimating', kind: 'new', text: 'Lines saved with the old strategies are listed with where each goes (Subcontract and Contract Required by whether a sub is named, Owner → OFCI, Other → blank); “Update strategies” moves them. Amounts don’t change. Formulas that compare against an old name (e.g. "Owner") need the new one.', where: 'Estimating' },
      { area: 'Estimating', kind: 'improved', text: 'The column bands are easier to tell apart: Prime contract green, Precon gold, Subcontractor blue and Markup green each tint their headings, with a coloured rule where one band meets the next.', where: 'Estimating → an estimate' },
      { area: 'Estimating', kind: 'new', text: 'Standard statements: tick several and press “Insert N statements” — the first fills the row, the rest are added just below in the order ticked. One Undo takes them all back.', where: 'Estimating → an Inclusions / Exclusions row → Enter' },
    ],
  },
  {
    id: '2026-11-12e',
    date: '2026-11-12',
    title: 'Drawing markups is smoother on busy sheets',
    items: [
      { area: 'Drawings', kind: 'improved', text: 'Pen lines, clouds, boxes and measurements follow the pen smoothly on sheets with hundreds of markups; moving or resizing a markup no longer redraws the whole sheet.', where: 'Drawing viewer' },
      { area: 'Drawings', kind: 'improved', text: 'Pen lines are saved lighter (the same line with fewer points), so sheets stay quick as markups pile up.' },
      { area: 'Drawings', kind: 'fixed', text: 'On a computer, a box or cloud could vanish while being drawn right after a pen line (the browser picked up the sheet’s label text). Fixed.' },
    ],
  },
  {
    id: '2026-11-12d',
    date: '2026-11-12',
    title: 'Drawings: faster, sheet pictures, sketches, one RFI from many markups',
    items: [
      { area: 'Drawings', kind: 'improved', text: 'A drawing opens straight from your browser after the first time (no download), until a newer version is uploaded.', where: 'File Room → open a PDF' },
      { area: 'Drawings', kind: 'new', text: 'The sheet list shows a small picture of every sheet, with a search box.', where: 'Drawing viewer → sheet name at the top' },
      { area: 'Drawings', kind: 'fixed', text: 'Measurement labels wrap and stay on the sheet on phones; older text notes wrap at the edge of the page, on screen and in the downloaded PDF.' },
      { area: 'Drawings', kind: 'new', text: '“Pick several” in the Markups list (or ☑ beside a layer) makes one RFI, task, change order or FOR RECORD item listing every picked markup with a link back to it.', where: 'Drawing viewer → side panel → Markups' },
      { area: 'File Room', kind: 'new', text: '“✎ Sketch” gives a blank sheet to draw on with the markup tools, kept in the project’s Sketches folder.', where: 'File Room → a project' },
      { area: 'Progress Photos', kind: 'improved', text: 'Photos load from small saved copies as you scroll, and show the day they were added when it differs from the day taken.', where: 'Progress Photos' },
    ],
  },
  {
    id: '2026-11-12c',
    date: '2026-11-12',
    title: 'Review and fix: field roles, consultants',
    items: [
      { area: 'Access', kind: 'new', text: 'User Access & Roles shows which field roles (superintendent, foreman, labour) still allow estimates or financial figures, with every change listed. “Apply to field roles” keeps them to their own entries (reimbursables, timesheets, projected labour) and makes People and Projects view-only.', where: 'Admin → User Access & Roles' },
      { area: 'People', kind: 'new', text: 'Consultants saved with the firm as their name are listed with what each would become (the person as the name, the firm as their company); “Update consultants” changes them.', where: 'People' },
    ],
  },
  {
    id: '2026-11-12b',
    date: '2026-11-12',
    title: 'Tighter access for site roles; Cancelled projects',
    items: [
      { area: 'Access', kind: 'fixed', text: 'Superintendents, foremen and labour reach only their own projects everywhere: project changes, daily logs, the program, project history, lead files, columns, crew assignments, workflows, guest links, File Room share history and project texts.' },
      { area: 'Access', kind: 'fixed', text: 'Below internal level 2, clients’ phone numbers, emails and addresses are hidden in People and the CRM, contacts outside your projects can’t be opened, and company-wide dashboard figures aren’t shown.' },
      { area: 'Access', kind: 'improved', text: 'The contract amount on projects shows only to roles that see project financials.' },
      { area: 'Projects', kind: 'new', text: 'A “Cancelled” stage for projects that won’t go ahead. Closed and Cancelled projects — and Cold/Lost and Cancelled/Pass leads in the CRM — are hidden unless “Show closed & cancelled” is on.' },
    ],
  },
  {
    id: '2026-11-12a',
    date: '2026-11-12',
    title: 'Fixes from the Nov 10 sync',
    items: [
      { area: 'Photos', kind: 'fixed', text: 'Marking up a photo no longer freezes phones and iPads: it opens from a 2400 px copy instead of the full 12–48 MP original. Esc closes it, and on a phone the photo viewer has a ✕ on the photo itself.' },
      { area: 'Meetings', kind: 'fixed', text: 'Meetings you create are always yours to see (you’re added as an attendee). A project’s Meetings tab finds its meetings even after the project is renamed, and “Nothing coming up” offers “Show all” for meetings already held.' },
      { area: 'People', kind: 'fixed', text: 'Adding a consultant asks for their first and last name (and their firm), instead of saving the firm as their name.' },
      { area: 'Tasks', kind: 'fixed', text: 'A task moved on the board while its panel is open no longer jumps back to its old status.' },
      { area: 'Branding', kind: 'fixed', text: 'The logo and name from Settings → Branding now show in the app itself, and documents and emails use the same fallback name and colour.' },
      { area: 'Cost codes', kind: 'fixed', text: 'A CSI code added in Settings shows up at once in every picker and in Estimating, without reloading. Editing codes follows the same rights as the server.' },
    ],
  },
  {
    id: '2026-11-05b',
    date: '2026-11-05',
    title: 'Meeting notes from Google: easier to find',
    items: [
      { area: 'Meetings', kind: 'new', text: '“Import notes from Google” at the top of Meetings lists the “Notes by Gemini” from the last 30 days and the meeting each goes on. Import one: if the meeting isn’t in Origami yet, it’s made from the notes.', where: 'Meetings → Import notes from Google' },
      { area: 'Meetings', kind: 'improved', text: 'Every meeting has “Import notes from Google” right on it — no need to mark it Occurred and open the review first. Importing marks it Occurred and opens the review on the notes, with “Review items” ready.' },
    ],
  },
  {
    id: '2026-11-05a',
    date: '2026-11-05',
    title: 'File Room: real thumbnails, fast',
    items: [
      { area: 'File Room', kind: 'new', text: 'Photos, PDFs and Office files show a picture instead of a “JPG” or “PDF” badge: a small 300 px copy (about 15–25 KB) made once when the file arrives, so a folder of 50 photos opens about as fast as one full photo used to.', where: 'Plan & File Room' },
      { area: 'File Room', kind: 'improved', text: 'Pictures load only as they come on screen, keep their place while loading, and are remembered by the browser.' },
      { area: 'File Room', kind: 'improved', text: 'Opening a photo or PDF shows a 1200 px preview at once while the original loads.' },
      { area: 'File Room', kind: 'improved', text: 'Files uploaded before today get their small copies in the background; a new upload’s appears a few seconds later.' },
    ],
  },
  {
    id: '2026-11-04o',
    date: '2026-11-04',
    title: 'Estimates: standard statements',
    items: [
      { area: 'Estimating', kind: 'new', text: 'Editing a Details, Inclusions, Exclusions or A&C row (Enter or double-click) lists the standard statements for the scope’s CSI code, plus wording used on earlier estimates with the same code — click one to use it.' },
      { area: 'Estimating', kind: 'new', text: '“Save this text as a standard statement” keeps what you typed for that CSI code (or for every scope if the scope has no code).' },
      { area: 'Estimating', kind: 'new', text: 'The standard statements library — add, edit or delete, filtered by CSI code.', where: 'Preconstruction → Estimating → Standard statements' },
    ],
  },
  {
    id: '2026-11-04n',
    date: '2026-11-04',
    title: 'Estimates: your own columns and formulas',
    items: [
      { area: 'Estimating', kind: 'new', text: 'Add your own columns — text, number, amount, percent, date, choice list, checkbox or formula — from “Columns ▾” or by clicking any column header (“Insert column to the right…”). Values copy and paste like any other cell.' },
      { area: 'Estimating', kind: 'new', text: 'Formulas work like Excel and name columns in brackets: =[Sub cost]*1.1, =IF([Performing strategy]="Owner",0,[Line item total]). SUM, MIN, MAX, AVERAGE, ROUND, ABS, IF, AND, OR, NOT. Mistakes are shown as you type; a loop shows “Circular reference”. Renaming a column updates the formulas that use it.' },
      { area: 'Estimating', kind: 'new', text: 'Click a column header to rename, move, widen, narrow or hide it. Columns you add are internal (🔒) unless set to show to clients or subs. They never change the totals.' },
      { area: 'Estimating', kind: 'new', text: 'A template can be the “Company default”: blank estimates then start with its columns, General Requirements, percentages and payments.', where: 'Estimating → Templates → open one' },
    ],
  },
  {
    id: '2026-11-04m',
    date: '2026-11-04',
    title: 'Reuse estimates: templates, copies and scopes',
    items: [
      { area: 'Estimating', kind: 'new', text: '“Save as template” on any estimate keeps it as a named company template (e.g. “Bathroom remodel”). Templates are listed on the Estimating page, where they can be opened, edited or deleted.', where: 'Preconstruction → Estimating → Templates' },
      { area: 'Estimating', kind: 'new', text: '“+ New estimate” can start blank, from a template, or from any estimate on a project you can see — everything is copied: scopes, lines, notes, subs, amounts, General Requirements, percentages and payments.' },
      { area: 'Estimating', kind: 'new', text: '“+ Scopes from a template or estimate…” copies the scopes you tick, with their lines and notes, onto the end of the estimate you’re in.' },
    ],
  },
  {
    id: '2026-11-04l',
    date: '2026-11-04',
    title: 'Estimates, built like the team’s spreadsheet',
    items: [
      { area: 'Estimating', kind: 'new', text: 'A project’s estimate is now built in ODIN: scopes by CSI code, each with its lines and its Details, Inclusions, Exclusions and Assumptions rows, numbered 1.01, 1.02… as in the sheet.', where: 'Projects → Precon → Estimating, or Preconstruction → Estimating' },
      { area: 'Estimating', kind: 'new', text: 'Works like Excel: arrow keys, Tab and Enter, type to edit, Ctrl+C / Ctrl+V to and from Excel (rows past the end become new lines), Ctrl+D fills down, Ctrl+Z / Ctrl+Y undo and redo, Alt+↑/↓ moves a line. Saves as you go.' },
      { area: 'Estimating', kind: 'new', text: 'Precon range (factor × line = higher end), Subcontractor (strategy, sub, duration, start, sub cost) and Markup ($ or %) columns can each be shown or hidden.' },
      { area: 'Estimating', kind: 'new', text: 'Below the line: General Requirements (base × qty, Included or Excluded), suggested GR max and balance, profit, contingency, discounts, design cost, total project cost and the payment schedule. Every total has an ⓘ that shows its formula with the numbers.' },
      { area: 'Estimating', kind: 'new', text: 'Not In Scope lines stay on the estimate but count $0. “Mark as sent” freezes an estimate; “New revision” makes Rev 2 to keep working.' },
    ],
  },
  {
    id: '2026-11-04k',
    date: '2026-11-04',
    title: 'A tidier menu',
    items: [
      { area: 'Menu', kind: 'fixed', text: 'Special Actions under Main no longer sit pushed to the right: every item lines up with the rest.' },
      { area: 'Menu', kind: 'improved', text: 'Menu groups start closed, except Main and the group of the page you’re on, so the menu stays short. Open or close any group with its heading — your choice is remembered on this computer. Searching the menu still shows every match.' },
    ],
  },
  {
    id: '2026-11-04j',
    date: '2026-11-04',
    title: 'Drawings on iPhone and iPad',
    items: [
      { area: 'Drawings', kind: 'improved', text: 'iPhone: one slim bar on top (close, the sheet, the list, ⋯ More) instead of five rows of buttons; Download, Email, Save copy, Search, Fit, sheet names and Private drafts are under ⋯ More.', where: 'File Room → Mark up, on a phone' },
      { area: 'Drawings', kind: 'improved', text: 'iPhone: the tools sit in six groups along the bottom — Select, Move, Draw, Shapes, Text & pins, Measure — each a tap away, plus colour and undo / redo. On its side, the tools run down the left edge.' },
      { area: 'Drawings', kind: 'new', text: 'Polylines, shapes, paths and areas finish with “✓ Done” (or a double-tap) — no double-click needed. “↶ Point” takes back the last corner.' },
      { area: 'Drawings', kind: 'new', text: 'Hold a finger on a markup to select it, whatever tool is on; a bar at the bottom offers Details, colour and Delete.' },
      { area: 'Drawings', kind: 'improved', text: 'Touch: double-tap to zoom in and back out, drag empty paper with Select to move the sheet, no text-selection pop-ups, and typing in a box no longer zooms the page. The list and dialogs slide up from the bottom on a phone.' },
      { area: 'App', kind: 'new', text: 'Added to the iPhone or iPad home screen, Origami now opens full screen like an app, with its own icon.' },
    ],
  },
  {
    id: '2026-11-04i',
    date: '2026-11-04',
    title: 'Duplicate roles',
    items: [
      { area: 'Access', kind: 'fixed', text: 'The roles list had doubles (two “Consultant”, two “Subcontractor”, and overlapping project manager, superintendent and authority roles). User Access & Roles now shows them with exactly who would move; “Merge duplicates” moves those people to the access-matrix role and removes the old one. Nothing changes until you press it.', where: 'User Access & Roles' },
      { area: 'Access', kind: 'improved', text: 'The old roles no longer come back after a restart once their matrix role exists, and the “Internal Super” role gets the field Daily Report like Site Superintendent.' },
    ],
  },
  {
    id: '2026-11-04h',
    date: '2026-11-04',
    title: 'CSI codes from the drawing to the contract',
    items: [
      { area: 'CSI codes', kind: 'new', text: 'Give a markup, an RFI or a Special Actions Log entry its CSI code. A change order made from a markup takes the code onto its line, and an RFI or task made from it keeps it — so an issue can be followed from the drawing to the contract.', where: 'Mark up → select a markup → CSI code; RFI → CSI code; Log entry → CSI code' },
      { area: 'CSI codes', kind: 'new', text: 'Filter RFIs and the Special Actions Log by CSI code.' },
    ],
  },
  {
    id: '2026-11-04g',
    date: '2026-11-04',
    title: 'Meeting notes arrive from Google',
    items: [
      { area: 'Meetings', kind: 'new', text: 'After a meeting, its “Notes by Gemini” are fetched from Google Drive by themselves (checked every hour for three days): the notes go into Notes / minutes, the transcript into Transcript, and the meeting says how many items are waiting to review.', where: 'Meetings → a meeting → Review notes & transcript' },
      { area: 'Meetings', kind: 'new', text: '“Import from Google” fetches them now — paste the Doc’s link, or leave it empty to find it by the meeting’s title and date.' },
      { area: 'Meetings', kind: 'improved', text: 'Turning notes into items reads Gemini’s layout: each point under a heading becomes FOR RECORD, each decision a Decision, each next step a task with its owner and due date — once, even though Gemini lists them twice. Nothing is added until you tick it.' },
      { area: 'Meetings', kind: 'improved', text: 'For the notes to arrive, the meeting must be shared with the connected Google account — the simplest way is to invite that account to the meeting.' },
    ],
  },
  {
    id: '2026-11-04f',
    date: '2026-11-04',
    title: 'Field report for admins',
    items: [
      { area: 'Daily reports', kind: 'improved', text: 'Admins see “Daily Report (field)” in the menu, so they can fill in or try the superintendent’s form without signing in as one.', where: 'Construction → Daily Report (field)' },
      { area: 'Daily reports', kind: 'improved', text: 'A daily report waiting in Approvals opens that report itself (crew, hours, notes), and links from a project open its reports.' },
    ],
  },
  {
    id: '2026-11-04e',
    date: '2026-11-04',
    title: 'Stay in the project',
    items: [
      { area: 'Projects', kind: 'improved', text: 'The open project and its tab are kept in the address, so the browser’s Back button returns to it instead of a closed list.' },
      { area: 'Projects', kind: 'new', text: 'Open the CRM lead, daily reports, the files, a task or a meeting from a project and the page shows “← Back to <project>” — one click returns to the same project and tab.' },
      { area: 'Projects', kind: 'improved', text: 'The project overview panel is wider.' },
    ],
  },
  {
    id: '2026-11-04d',
    date: '2026-11-04',
    title: 'Photos no longer hide each other',
    items: [
      { area: 'Files', kind: 'fixed', text: 'Phones name every photo “image.jpg”, so a new photo used to be filed as a new *version* of the last one and the older photo was hidden. Photos are now never versions: a same-name photo is saved as “image (2).jpg”. Drawings and documents still keep versions as before.' },
      { area: 'Files', kind: 'new', text: 'Sort files by name or by date (newest or oldest first), in the grid and the list.', where: 'File Room → Sort' },
    ],
  },
  {
    id: '2026-11-04c',
    date: '2026-11-04',
    title: 'Sheet titles read from the title block',
    items: [
      { area: 'Drawings', kind: 'new', text: 'Opening a drawing set names every page by its title block — sheet number and title, e.g. “A-201 — FLOOR PLAN” — so a 100-page set doesn’t need typing. Scanned sheets are read by Google Drive’s OCR (no AI). Fix any page with ✎; ↻ reads the whole set again.', where: 'File Room → Mark up → page picker' },
    ],
  },
  {
    id: '2026-11-04b',
    date: '2026-11-04',
    title: 'Drawings: notes stay in the list, Email, iPhone',
    items: [
      { area: 'Drawings', kind: 'fixed', text: 'A markup’s note is kept in the side panel and the list — it’s no longer written on the drawing or the download. Notes can now be longer (up to 1,000 characters, with line breaks). Use the Text tool to put words on the sheet.', where: 'File Room → Mark up → select a markup → Note' },
      { area: 'Drawings', kind: 'new', text: '“Email” in the drawing: saves a marked-up copy (the layers you’re showing) and emails a link to it.' },
      { area: 'Drawings', kind: 'fixed', text: 'iPhone: the tools sit clear of the home bar, and with a drawing tool on, one finger draws anywhere on the sheet instead of scrolling it.' },
    ],
  },
  {
    id: '2026-11-04a',
    date: '2026-11-04',
    title: 'Superintendents see only their own work',
    items: [
      { area: 'Access', kind: 'fixed', text: 'Superintendents, foremen and labour roles see only the projects on their People record, unless their access says otherwise.' },
      { area: 'Access', kind: 'fixed', text: '“Assigned projects” now holds in CRM & Leads too: only leads that became one of their projects, or that they’re assigned to.' },
      { area: 'Access', kind: 'fixed', text: 'The address book shows our own team, but clients, subs, consultants, authorities and vendors only when they’re on one of your projects (unless your role sees all of People).' },
      { area: 'Access', kind: 'fixed', text: 'Adding, changing or deleting in Manpower and resource management, leads and People needs “manage” on that module — viewing alone is no longer enough. Approving daily reports and workforce requests needs Manpower manage.' },
    ],
  },
  {
    id: '2026-11-03k',
    date: '2026-11-03',
    title: 'A backup sheet for every project',
    items: [
      { area: 'Backups', kind: 'new', text: 'Each active project can have a Google Sheet in its Drive folder — tabs for Tasks, RFIs, Change orders, FOR RECORD and Meetings — rewritten every night at 2am, so work can carry on if the system is down. Off until an admin switches it on; “Refresh now” makes or updates them at once.', where: 'Settings → Integrations → Google Workspace → Backup sheets' },
    ],
  },
  {
    id: '2026-11-03j',
    date: '2026-11-03',
    title: 'Drive keeps the record',
    items: [
      { area: 'Files', kind: 'new', text: 'Each fully signed contract, and each Project Program as it’s sent, is also saved as a PDF in the project’s “Backups of record” folder (in the File Room and its Google Drive), numbered REV1, REV2… when it changes.', where: 'File Room → project → Backups of record' },
    ],
  },
  {
    id: '2026-11-03i',
    date: '2026-11-03',
    title: 'Two file areas: All Files and the build set',
    items: [
      { area: 'Files', kind: 'new', text: 'Mark a project’s build-set folders with ☆ (drawing set, selections, specifications). Field staff opening the project’s Plan & File Room then see only those folders.', where: 'Construction → Plan & File Room' },
      { area: 'Files', kind: 'improved', text: 'All Files still shows everything, for the back office.' },
      { area: 'Files', kind: 'improved', text: 'Only people who manage the File Room can move, rename, delete, mark as latest, make or remove folders, or add files to the build set — checked by the server too. Everyone else views and marks up; field photos and daily report files still upload.' },
    ],
  },
  {
    id: '2026-11-03h',
    date: '2026-11-03',
    title: 'The menu, regrouped',
    items: [
      { area: 'Menu', kind: 'improved', text: 'Special Actions sit nested under Main, as on a project page.' },
      { area: 'Menu', kind: 'improved', text: 'Pre-construction is for the back office: site superintendents and outside accounts no longer see it.' },
      { area: 'Menu', kind: 'improved', text: 'Construction now holds Project Management, QA/QC & Safety (one item, with a tab each), Schedule, Daily Reports, Progress Photos and the Plan & File Room.' },
      { area: 'Menu', kind: 'new', text: 'Resource Enterprise Management brings Procurement, Equipment and Manpower together, a tab each.', where: 'Financial & Resource → Resource Enterprise Management' },
      { area: 'Menu', kind: 'improved', text: 'Nothing moved behind the scenes: old links still open, and who sees what still comes from User Access & Roles.' },
    ],
  },
  {
    id: '2026-11-03g',
    date: '2026-11-03',
    title: 'Drawings on the iPad',
    items: [
      { area: 'Drawings', kind: 'improved', text: 'On an iPad (or any touch screen) the markup tools, colours, buttons and layer controls are fingertip-sized, and the text box’s resize grip is bigger.', where: 'File Room → Mark up' },
      { area: 'Drawings', kind: 'improved', text: 'In portrait the drawing gets the whole screen; the list slides over it from ☰.' },
      { area: 'Drawings', kind: 'new', text: 'With an Apple Pencil, a palm or finger resting on the screen moves the sheet instead of drawing on it.' },
    ],
  },
  {
    id: '2026-11-03f',
    date: '2026-11-03',
    title: 'Choose who sees each markup layer',
    items: [
      { area: 'Drawings', kind: 'new', text: 'Each layer on a drawing has “Who sees it” (👁): everyone who can open the drawing, our team only, or our team plus picked people or companies — e.g. just the electrical sub. Restricted layers show a 🔒 or 👥 badge, and downloads follow the same rule.', where: 'File Room → Mark up → Layers' },
      { area: 'Drawings', kind: 'improved', text: 'Anyone with markups on a layer, and admins and principals, can change who sees it; admins and principals always see every layer.' },
    ],
  },
  {
    id: '2026-11-03e',
    date: '2026-11-03',
    title: 'One shared list of tags',
    items: [
      { area: 'Tags', kind: 'new', text: 'A tag anyone types on a task joins one shared list, so it’s suggested as you type everywhere and can be filtered on. Board tasks now have the standard tags too.', where: 'Any task → Tags' },
      { area: 'Tags', kind: 'new', text: 'New special actions tag themselves: Internal unless made by or assigned to a client or consultant; CRM, Design or Construction from where they were made; Financial when they carry a change order; and a personal tag (“Astrid private”) keeps an item Internal. Untag anything by hand.' },
      { area: 'Tags', kind: 'improved', text: 'Ticking Client or External on an Internal item shares it (Internal comes off), unless it’s Financial.' },
      { area: 'Tags', kind: 'new', text: 'Filter the board and the Special Actions Log by any tag, standard or custom.', where: 'Special Actions → Task' },
      { area: 'Tags', kind: 'new', text: 'Admins rename, merge or delete custom tags across every task.', where: 'Settings → Workspace → Tags' },
      { area: 'Tags', kind: 'fixed', text: 'Changing the standard tags on a Special Actions Log entry now saves.' },
    ],
  },
  {
    id: '2026-11-03d',
    date: '2026-11-03',
    title: 'Emergency tasks alert the team at once',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Setting a task (or a Special Actions Log entry) to Emergency — or creating one as Emergency — immediately sends a text and an email, and adds it to the bell, for its assignee, collaborators and originator plus every admin. It’s sent once; later saves don’t repeat it.', where: 'Any task → Priority → Emergency' },
      { area: 'Notifications', kind: 'new', text: '“Emergency tasks” is always on, by text and email, and can’t be turned off. Add your mobile number so the text reaches you.', where: 'Settings → My account → Notifications' },
    ],
  },
  {
    id: '2026-11-03c',
    date: '2026-11-03',
    title: 'Contracts keep their formatting',
    items: [
      { area: 'Contracts', kind: 'improved', text: 'Pasting a contract from Word or Google Docs keeps its headings, bold and italic, numbered and bulleted lists (with sub-levels) and tables; Word’s hidden clutter is left behind.', where: 'Settings → Contract templates' },
      { area: 'Contracts', kind: 'new', text: '“⤓ Word” brings in a whole .docx contract with its headings, lists and tables.', where: 'Settings → Contract templates (also email templates in the Library)' },
      { area: 'Contracts', kind: 'improved', text: '“+ Insert field” lists the contract fields by group — owner name, project address, amounts, our company, change order — and they fill in when a contract is made.' },
      { area: 'Contracts', kind: 'new', text: '“Email me a preview” sends you the template filled with sample details and the PDF attached, exactly as a client would get it.', where: 'Settings → Contract templates' },
    ],
  },
  {
    id: '2026-11-03b',
    date: '2026-11-03',
    title: 'Access settings are enforced everywhere',
    items: [
      { area: 'Access', kind: 'fixed', text: 'What a role may see is now checked by the server, not only hidden from the menu. A module that isn’t ticked for a role (or for the person) can’t be opened or read some other way — for example the dashboard’s money figures, CRM & Leads, People, Meetings, contracts and proposals.', where: 'Settings → User Access & Roles' },
      { area: 'Access', kind: 'fixed', text: '“Assigned projects” now holds everywhere: the Special Actions Log, Meetings, People, the File Room, project tasks, finance, RFIs and contracts only show that person’s projects (the ones on their People record).' },
      { area: 'Access', kind: 'improved', text: 'A person’s own access changes now also decide their menu (before, only their role did).' },
    ],
  },
  {
    id: '2026-11-03a',
    date: '2026-11-03',
    title: 'Every login is in People',
    items: [
      { area: 'Access', kind: 'fixed', text: 'A login invited from Access now gets its People record straight away (linked to an existing one with the same email, or added), so it can be given projects. Before, a login made in Access couldn’t be assigned to a project.', where: 'Settings → User Access & Roles → + Invite person' },
      { area: 'Access', kind: 'new', text: 'Logins made before this that aren’t in People are listed at the top of User Access & Roles, with “Add them to People” to fix them in one go.' },
    ],
  },
  {
    id: '2026-10-31h',
    date: '2026-10-31',
    title: 'A cleaner Project Program PDF',
    items: [
      { area: 'Projects', kind: 'improved', text: 'The Project Program PDF is laid out afresh: a cover with your logo, the project and the date; an at-a-glance page listing every section with its budget and actual; About Us; then the sections, each with a clear heading band and tables that carry their headings onto the next page. Every page has your logo, the project and page numbers. It no longer goes through Google Docs, which dropped most of the styling.', where: 'A project → Project Program → Download / Send' },
    ],
  },
  {
    id: '2026-10-31g',
    date: '2026-10-31',
    title: 'Templates: formatting, preview, more merge fields',
    items: [
      { area: 'Templates', kind: 'new', text: 'Every template but SMS now has the formatting toolbar — bold, headings, lists, links, images, tables. Older plain-text templates open as paragraphs.', where: 'Library → Email, SMS & Documents (and Settings) → a template' },
      { area: 'Templates', kind: 'new', text: 'Preview a template before using it: it’s filled with a sample client and your company’s details and shown as the exact PDF that’s sent (SMS shows as a text bubble).', where: 'A template → Preview' },
      { area: 'Templates', kind: 'new', text: 'More merge fields — client first name, project address / number / type of work, your phone, and the company’s name, phone, email, address and website (from Settings → Branding) — picked from “+ Insert field” in the editor.' },
      { area: 'Projects', kind: 'improved', text: 'The Project Program’s cover message has the formatting toolbar and the same merge fields.' },
    ],
  },
  {
    id: '2026-10-31f',
    date: '2026-10-31',
    title: 'Drawings: your own symbols',
    items: [
      { area: 'Drawings', kind: 'new', text: 'A shared symbol library: admins add symbols (PNG, JPG or SVG) with a name; anyone marking up picks one with the ◆ tool and clicks to drop it (or drags to size it). Pointing at a placed symbol shows its name, and it prints in the downloaded PDF.', where: 'File Room → Mark up → ◆ Symbol (＋ to add, ⚙ to rename or delete — admins)' },
    ],
  },
  {
    id: '2026-10-31e',
    date: '2026-10-31',
    title: 'Mark up photos',
    items: [
      { area: 'Drawings', kind: 'new', text: 'Photos (JPG, PNG) can be marked up with the same tools as drawings — open a photo in the File Room and choose ✎ Mark up, or open a pin’s photo and choose “Mark up this photo”. Download marked-up PDF gives the photo with its markups.', where: 'File Room → a photo → ✎ Mark up' },
    ],
  },
  {
    id: '2026-10-31d',
    date: '2026-10-31',
    title: 'Drawings: sheet names and touch gestures',
    items: [
      { area: 'Drawings', kind: 'new', text: 'Pages are named by their sheet number (A100, E103…), read from each page’s title block the first time a drawing is opened. Pick a sheet from the list at the top; ✎ names or corrects one. Links, the markup list and search show the sheet names, and so do links in the downloaded PDF.', where: 'File Room → Mark up → the sheet list at the top' },
      { area: 'Drawings', kind: 'new', text: 'On a tablet or phone: pinch with two fingers to zoom, move two fingers to pan; one finger or a stylus draws.' },
    ],
  },
  {
    id: '2026-10-31c',
    date: '2026-10-31',
    title: 'Drawings: polylines, path lengths, more shapes, wrapping text',
    items: [
      { area: 'Drawings', kind: 'new', text: 'Measure a path: click each point and double-click to finish — the segments are added up into one length (set the page’s scale first).', where: 'File Room → Mark up → 〽' },
      { area: 'Drawings', kind: 'new', text: 'Polyline: straight lines from point to point; double-click (or Enter) to finish.' },
      { area: 'Drawings', kind: 'new', text: 'Triangle and polyshape join the box and circle. Tick Fill for a see-through fill of the colour, or select a shape and choose Fill it / Outline only.' },
      { area: 'Drawings', kind: 'improved', text: 'Text wraps in a box. Select it and drag the blue handle on its right edge to make it wider or narrower; older text can be wrapped with “Wrap in a box”. The downloaded PDF wraps it the same way.' },
    ],
  },
  {
    id: '2026-10-31b',
    date: '2026-10-31',
    title: 'Drawings: recolour, white, copy and paste, notes',
    items: [
      { area: 'Drawings', kind: 'new', text: 'Change a markup’s colour after it’s drawn: select it and pick a colour in its panel.', where: 'File Room → Mark up → select a markup' },
      { area: 'Drawings', kind: 'new', text: 'White is in the colours — draw over black lines to cover them.' },
      { area: 'Drawings', kind: 'new', text: 'Copy and paste: select a markup, Ctrl/⌘+C, then Ctrl/⌘+V on this page or another. Duplicate (Ctrl/⌘+D) puts a copy beside it.' },
      { area: 'Drawings', kind: 'new', text: 'Give any markup a short note — it shows beside the markup, in the list, in the downloaded PDF, and search finds it.' },
      { area: 'Drawings', kind: 'improved', text: 'Making an RFI, task, change order or FOR RECORD item from a markup keeps you in the drawing; open it from the markup’s panel when you’re ready.' },
      { area: 'Drawings', kind: 'improved', text: 'Admins and principals see and manage every markup, private drafts included.' },
    ],
  },
  {
    id: '2026-10-31a',
    date: '2026-10-31',
    title: 'Six priority levels',
    items: [
      { area: 'Special Actions', kind: 'new', text: 'Priorities now run Emergency (1 to 3 hours), Urgent (24 hours), High (5 business days), Medium (2 weeks), Low (a month) and Very Low (past a month). Picking one fills in the due date — Emergency is today — and a due date fills in the priority. Tasks already set keep their priority.', where: 'Any priority picker; Settings → Task priorities' },
    ],
  },
  {
    id: '2026-10-29a',
    date: '2026-10-29',
    title: 'Drawings: change orders and FOR RECORD from a markup; revert to the original',
    items: [
      { area: 'File Room', kind: 'new', text: 'Select a markup or pin and make a draft change order from it, or add it to FOR RECORD as an Observation, FYI or Decision — each links back to that spot on the drawing, next to Create RFI and Create task.', where: 'File Room → a drawing → Mark up → select a markup' },
      { area: 'File Room', kind: 'new', text: '“Revert to original (v1)” makes the first upload of a revised drawing current again, and “Make current” does the same for any older version. Later versions stay in the history; nothing is deleted.', where: 'File Room → a revised drawing → Version history' },
    ],
  },
  {
    id: '2026-10-28zc',
    date: '2026-10-28',
    title: 'Outside meetings',
    items: [
      { area: 'Meetings', kind: 'new', text: 'A new “Outside” meeting type for someone else’s invite — the city on Teams, a consultant’s Zoom. Paste their invite and it fills in the link, platform, organiser, their company, the date, time and title; the meeting ID and passcode stay on the meeting.', where: 'Special Actions → Meetings → + Meeting → Type: Outside' },
      { area: 'Meetings', kind: 'new', text: 'Outside meetings carry the steps to follow: paste the invite, add who’s going, add their notes or ours afterwards, then review for special actions like any meeting.' },
    ],
  },
  {
    id: '2026-10-28zb',
    date: '2026-10-28',
    title: 'Change events, sub pricing and sub change orders',
    items: [
      { area: 'Change orders', kind: 'new', text: 'Start a change as a change event (CE) before anyone has a price. Ask the subs it touches for pricing (PCO) — each gets a change order request (COR), emailed if they have an address.', where: 'Change Orders → Change events; a project → Financials → Change orders' },
      { area: 'Change orders', kind: 'new', text: 'Enter each sub’s price, then validate, hold or reject it (hold and reject need a note). Tick the validated CORs and create one owner change order (PCCO) at cost plus your markup.', where: 'Change events → open an event' },
      { area: 'Change orders', kind: 'new', text: 'When the owner approves a PCCO, each sub gets their own change order (CCO) — mark it sent, record their signature (it adds to their subcontract), void it or print it.', where: 'Change Orders → Sub change orders (CCO)' },
      { area: 'Change orders', kind: 'new', text: 'Record a directive (CCD / DCD) on a change event to let work start before the price is agreed — signed, verbal or by email.', where: 'Change events → open an event → Directive' },
    ],
  },
  {
    id: '2026-10-28za',
    date: '2026-10-28',
    title: 'Access tags on special actions',
    items: [
      { area: 'Special Actions', kind: 'new', text: 'Tasks and FOR RECORD items take access tags — Internal, Client, External, Financial, CRM, Design, Construction (one or more). Tagging Financial adds Internal too. Internal or Financial items are never shown to client or consultant accounts, even when assigned to them.', where: 'Open a log entry; meeting items; Turn notes into items' },
      { area: 'Special Actions', kind: 'new', text: 'Filter the Special Actions Log and FOR RECORD by tag.', where: 'Special Actions → Task → Special Actions Log; FOR RECORD' },
    ],
  },
  {
    id: '2026-10-28z',
    date: '2026-10-28',
    title: 'Client score on every client',
    items: [
      { area: 'CRM', kind: 'new', text: 'The client score — the Project Fit score from the lead’s Project Fit Review — shows on the lead (header and Client Card), is filled into the Pass dialog, and shows on the project Overview. Green from 70%, amber from 40%.', where: 'CRM & Leads; Projects → Overview' },
    ],
  },
  {
    id: '2026-10-28y',
    date: '2026-10-28',
    title: 'Projects: tabs by phase — CRM, Design, Precon, Build',
    items: [
      { area: 'Projects', kind: 'improved', text: 'A project’s tabs are now Overview, Special Actions, CRM, Design, Precon, Build, Financials, People and Files. CRM shows the lead it came from (stage history, FYI notes, files) read-only. Design holds the design phases of the Phase Board and the Project Program; Build holds the construction phases and daily reports; Precon links the schedule (estimating and selections are still to come).', where: 'Projects → open a project' },
    ],
  },
  {
    id: '2026-10-28x',
    date: '2026-10-28',
    title: 'Project People: who works on which phase',
    items: [
      { area: 'Projects', kind: 'new', text: 'Each person on a project can be marked for CRM, Design, Precon and/or Construction, and the list filters by phase.', where: 'Projects → open a project → Project People' },
    ],
  },
  {
    id: '2026-10-28w',
    date: '2026-10-28',
    title: 'Drawings: stamps that scale with the sheet',
    items: [
      { area: 'File Room', kind: 'new', text: 'The Stamp tool drops an icon on a drawing — check, X, warning, question, north arrow, section or detail bubble. Click for a standard size or drag to size it; it scales with the drawing and prints into the downloaded PDF.', where: 'File Room → open a PDF → Mark up → ✓ Stamp' },
      { area: 'File Room', kind: 'improved', text: '“Save marked-up copy” now says what it does: a separate PDF beside the drawing — the original is never changed and the markups stay editable, so deleting the copy takes you back.', where: 'File Room → Mark up' },
    ],
  },
  {
    id: '2026-10-28v',
    date: '2026-10-28',
    title: 'Meetings: turn the notes into FOR RECORD items and tasks',
    items: [
      { area: 'Meetings', kind: 'new', text: 'Paste the Google Meet notes into a meeting and press “Turn notes into items”: each summary bullet becomes a FOR RECORD item titled with its heading, and each “Next steps” line a task — [Name] is the assignee, the text before the colon the title, and a date like “Monday” or “Tuesday the 27th” the due date (no date: High priority). Check, change or untick each one before adding.', where: 'Meetings → open a meeting → Review → Turn notes into items' },
      { area: 'Meetings', kind: 'improved', text: 'Everything raised from a meeting says where it came from, e.g. “Hom Cafe Weekly Sync - 2026/10/24 12:45”.', where: 'Special Actions Log, FOR RECORD' },
    ],
  },
  {
    id: '2026-10-28u',
    date: '2026-10-28',
    title: 'Change orders: what drives them, their category, and who raised and approves them',
    items: [
      { area: 'Change Orders', kind: 'new', text: '“Drives the change” is one of: force majeure, unknown site conditions, authority driven, procurement, client request, design E&O, builder, or sub / third-party driven. Older change orders keep their reason.', where: 'Change Orders → open one' },
      { area: 'Change Orders', kind: 'new', text: 'Category: tick one or more of additive, deductive or zero-sum, on dollar, timeline or scope. Originator and approver: internal, client or third party.', where: 'Change Orders → open one' },
    ],
  },
  {
    id: '2026-10-28t',
    date: '2026-10-28',
    title: 'Projects: every special action on the project, and a blink when something changes',
    items: [
      { area: 'Projects', kind: 'new', text: 'The project tab “Tasks & RFIs” is now “Special Actions”: Tasks, RFIs, Meetings, FOR RECORD, Change Orders and Approvals for that project, each one button away. A button blinks when something in it changed since you last opened it.', where: 'Projects → open a project → Special Actions' },
      { area: 'Projects', kind: 'improved', text: 'The Overview’s special actions summary adds Meetings, FOR RECORD, open change orders and Approvals; each tile opens that list.', where: 'Projects → open a project → Overview' },
    ],
  },
  {
    id: '2026-10-28s',
    date: '2026-10-28',
    title: 'Lead panel: clearer tabs, and Full Details shows what changed',
    items: [
      { area: 'CRM', kind: 'improved', text: 'The lead panel tabs are now Current Stage (the stage’s tools and the audit trail), Special Actions (the lead’s tasks and FYI notes), Client Card, CRM Files and Full Details.', where: 'CRM & Leads → open a lead' },
      { area: 'CRM', kind: 'new', text: 'Full Details shows one section at a time. A value changed after it was first filled in is highlighted orange (hover for what it was), and each section ends with its earlier versions — who changed what, and when.', where: 'CRM & Leads → open a lead → Full Details' },
    ],
  },
  {
    id: '2026-10-28r',
    date: '2026-10-28',
    title: 'CRM: move a lead anywhere; someone owns every hold and referral',
    items: [
      { area: 'CRM', kind: 'new', text: '“Move to” in the lead panel sends a lead straight to any stage — e.g. Project Programming → Hold - 3 Months — with the same checks as dragging.', where: 'CRM & Leads → open a lead → Move to' },
      { area: 'CRM', kind: 'new', text: 'Putting a lead on hold asks who picks it back up; they get a task due on the hold date. Referring a lead out asks who monitors it. Both show (and can be changed) on Holding & Refer Out.', where: 'CRM & Leads; Holding & Refer Out' },
    ],
  },
  {
    id: '2026-10-28q',
    date: '2026-10-28',
    title: 'Dead leads: Cold / Lost and Cancelled / Pass, with the full reasons',
    items: [
      { area: 'CRM', kind: 'improved', text: 'The dead-lead columns are now Cold / Lost and Cancelled / Pass, and Holding & Refer Out groups them as “Dead leads”.', where: 'CRM & Leads; Holding & Refer Out' },
      { area: 'CRM', kind: 'new', text: 'Moving a lead to Cold / Lost asks: Cold (ours or theirs, with the last conversation date) or Lost (unclear, value, experience, reputation, trust, quality, timeline — one or more). Moving to Cancelled / Pass asks: Cancelled (budget, funding, legal, site, market or other, each with its own sub-reasons) or Pass (score too low, bandwidth, cash flow, too small, too big, scope). Our own notes go with every one.', where: 'CRM & Leads → drag to a dead column, or Reject' },
      { area: 'CRM', kind: 'new', text: 'Lost for Reputation asks where the review was found and makes a high-priority task for the lead’s owner to follow it up.', where: 'CRM & Leads' },
    ],
  },
  {
    id: '2026-10-28p',
    date: '2026-10-28',
    title: 'You can always see when something is loading',
    items: [
      { area: 'General', kind: 'improved', text: 'A thin bar runs along the top of the screen while a page or its data is on the way, so a slow first open no longer looks frozen.', where: 'Everywhere' },
      { area: 'General', kind: 'improved', text: 'Pages and panels show shimmering placeholders until their data arrives, instead of a blank space or a misleading “0” / “No one matches” (Dashboard, Projects, People, CRM & Leads and every list).', where: 'Everywhere' },
    ],
  },
  {
    id: '2026-10-28o',
    date: '2026-10-28',
    title: 'Task panel: actions first, history in pages',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Duplicate…, Convert to and Delete task now sit above the comments, so you don’t scroll past the whole history to reach them.', where: 'Open any task' },
      { area: 'Tasks', kind: 'improved', text: 'A task’s comments and history show 20 at a time with page numbers, loaded from the server a page at a time, so long histories open quickly.', where: 'Open any task → Activity' },
    ],
  },
  {
    id: '2026-10-28n',
    date: '2026-10-28',
    title: 'Faster pages: smaller downloads, pages, and quick back-and-forth',
    items: [
      { area: 'General', kind: 'improved', text: 'The app loads much less up front: each page’s code is fetched the first time you open it.', where: 'Everywhere' },
      { area: 'General', kind: 'improved', text: 'Going back to a page you just visited is instant: lists you opened in the last minute come from memory. Anything you open to edit is always fresh, and your own saves show straight away.', where: 'Everywhere' },
      { area: 'File Room', kind: 'improved', text: 'The File Room opens straight away: folders and counts load first, then files 50 a page with page numbers. Search covers every file.', where: 'File Room' },
      { area: 'Tasks', kind: 'improved', text: 'The Special Actions Log shows 50 entries a page, with page numbers and a page-size picker; search, filters and sorting cover every entry.', where: 'Special Actions → Task → Special Actions Log' },
      { area: 'Tasks', kind: 'improved', text: 'Long board columns show their first 25 cards with “Show more”.', where: 'Special Actions → Task' },
      { area: 'Dashboard', kind: 'improved', text: 'The Dashboard’s task cards and My Tasks load just the figures they show.', where: 'Dashboard' },
    ],
  },
  {
    id: '2026-10-28m',
    date: '2026-10-28',
    title: 'Task lists load in a moment',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'The Dashboard, My Tasks, the Task board, Special Actions, Meetings and My Calendar now get their task lists straight from the server’s memory instead of the database each time — they open in a moment, and any change anyone saves shows on the next load.', where: 'Dashboard · Special Actions → Task · My Tasks' },
    ],
  },
  {
    id: '2026-10-28l',
    date: '2026-10-28',
    title: 'Faster Task page and notifications',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'The Task board and the Special Actions Log open much faster: the list no longer carries every task’s full comment thread and history — a task’s comments and history load when you open it.', where: 'Special Actions → Task' },
      { area: 'General', kind: 'improved', text: 'The notifications bell now checks only your own open tasks, instead of downloading every task every two minutes in each open tab — the whole site is lighter as a result.', where: 'The bell, top right' },
    ],
  },
  {
    id: '2026-10-28k',
    date: '2026-10-28',
    title: 'Drawing markup: compare two revisions',
    items: [
      { area: 'Files', kind: 'new', text: 'Compare a drawing with another revision (⇄ Compare): what was removed shows in red, what was added in blue, and what’s unchanged in black. Flip to the older or newer one on its own, and nudge it to line up scans. Your markups stay on top.', where: 'All Files → a revised PDF → Mark up → ⇄ Compare' },
    ],
  },
  {
    id: '2026-10-28j',
    date: '2026-10-28',
    title: 'Drawing markup: links to other pages and files',
    items: [
      { area: 'Files', kind: 'new', text: 'Draw a 🔗 link box over a callout and point it at another page of the drawing (e.g. the detail sheet) or another file in the project — like an inspection card, which you can upload right from the link. Clicking someone’s link (or double-clicking your own) follows it; “← Back” takes you back.', where: 'All Files → a PDF → Mark up → 🔗' },
      { area: 'Files', kind: 'improved', text: 'In a downloaded marked-up PDF, page links are clickable and file links open the file in Origami.', where: 'All Files → a PDF → Mark up → Download marked-up PDF' },
    ],
  },
  {
    id: '2026-10-28i',
    date: '2026-10-28',
    title: 'Drawing markup: text size, search, clearer closing, faster',
    items: [
      { area: 'Files', kind: 'improved', text: 'Pick the text size (8–36 pt) before adding text, and make a selected text bigger or smaller with A− / A+.', where: 'All Files → a PDF → Mark up → T' },
      { area: 'Files', kind: 'new', text: 'Search a drawing (🔍 or Ctrl+F): room names, notes and sheet titles across every page, plus the notes on markups and pins. Each match is highlighted; Enter goes to the next.', where: 'All Files → a PDF → Mark up → 🔍' },
      { area: 'Files', kind: 'improved', text: 'Closing is clearer: “✕ Close drawing” closes it, “Hide list” only hides the side list, and Esc just backs out of what you’re doing — it no longer closes the drawing. Markups save as you draw (“✓ Saved”).', where: 'All Files → a PDF → Mark up' },
      { area: 'Files', kind: 'improved', text: 'Faster on big sheets: zooming no longer redraws on every step, pages you’ve just seen come back instantly, and zooming far in on a large drawing no longer leaves the page blank.', where: 'All Files → a PDF → Mark up' },
    ],
  },
  {
    id: '2026-10-28h',
    date: '2026-10-28',
    title: 'Drawing markup: pins with site photos, and named layers',
    items: [
      { area: 'Files', kind: 'new', text: 'Drop a pin (📌) on a drawing to mark a spot, with a note and site photos from your phone’s camera or files. Tap a photo to see it full size. From a pin you can make an RFI or a task, like any markup. Photos are kept in the project’s “Markup photos” folder.', where: 'All Files → a PDF → Mark up' },
      { area: 'Files', kind: 'new', text: 'Named layers: pick “+ New layer…” under Layers (e.g. “Electrical walk”, “Owner comments”), and what you draw goes on it. Rename a layer with ✎ and it changes for everyone; move a markup to another layer from its details. Show or hide layers, and the download or saved copy includes only the ones you’re showing.', where: 'All Files → a PDF → Mark up → Layers' },
    ],
  },
  {
    id: '2026-10-28g',
    date: '2026-10-28',
    title: 'See when a client opened what you sent',
    items: [
      { area: 'CRM', kind: 'new', text: 'A sent proposal shows “Opened Oct 28, 9:12 AM · 3 views” or “Not opened yet”, and the lead’s timeline and your notifications say when the client first opens it.', where: 'CRM & Leads → a lead on Proposal' },
      { area: 'Contracts', kind: 'improved', text: 'Each signer shows when they opened their contract and how many times.', where: 'Contracts → a contract' },
      { area: 'Finance', kind: 'new', text: 'Change orders emailed to the client now include a “View the change order” button (the PDF is still attached); the change order shows when they opened it.', where: 'Change Orders → a change order' },
      { area: 'Files', kind: 'new', text: 'Files emailed from the File Room show whether they’ve been opened. Opens count people only — email security scanners that check every link are left out.', where: 'All Files → Shared' },
    ],
  },
  {
    id: '2026-10-28f',
    date: '2026-10-28',
    title: 'Text a client from a template, through Quo',
    items: [
      { area: 'CRM', kind: 'new', text: '“Text client” on a lead, a contact and a project: pick an SMS template and it fills in the client’s name, the project and your name; edit and send. Every text — sent or not — is listed under it.', where: 'CRM & Leads → a lead · People → a contact · Projects → Overview' },
      { area: 'Settings', kind: 'new', text: 'Texts can go out through Quo from the office line (650) 761-4661, so replies come back to Quo. An administrator switches SMS to Quo and adds the Quo API key; Twilio still works as before.', where: 'Settings → SMS' },
    ],
  },
  {
    id: '2026-10-28e',
    date: '2026-10-28',
    title: 'Tasks first on the Dashboard',
    items: [
      { area: 'Dashboard', kind: 'improved', text: 'Needs attention / My latest tasks and This week now come first on the Dashboard, ahead of the project and money cards — on a phone they’re the first thing you see.', where: 'Dashboard' },
    ],
  },
  {
    id: '2026-10-28d',
    date: '2026-10-28',
    title: 'Save & close everywhere; Project People; audit trail on the Overview',
    items: [
      { area: 'Projects', kind: 'new', text: 'The project Overview has its audit trail back — who changed what and when. Changes since you last looked are marked New and highlighted.', where: 'Projects → a project → Overview' },
      { area: 'Projects', kind: 'improved', text: 'The Subcontractors tab is now Project People: who is on the project (consultants, subs, client), their subcontracts, and guest access, in one place. The separate Guest Access tab is folded in.', where: 'Projects → a project → Project People' },
      { area: 'Everywhere', kind: 'improved', text: 'Editing panels now end the same way: “Save & close” saves and closes in one press, and the × at the top right closes (your edits are kept). The separate “Done” buttons on the People and Project forms are gone; “Discard” appears only for a new record you haven’t named yet.', where: 'Tasks, Special Actions Log, Phase Board, Projects, People, RFIs, Change orders' },
    ],
  },
  {
    id: '2026-10-28c',
    date: '2026-10-28',
    title: 'Same task columns on every board',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Task board columns are now the same on every project’s board and General. Adding, renaming (saved when you leave the name), moving or deleting a column changes it on every board; a deleted column’s tasks move to each board’s first column.', where: 'Task → Board' },
      { area: 'Tasks', kind: 'new', text: '“Make every board match” lines every other board up with the one you’re on — once, after you confirm. No task is deleted. New project boards start with General’s columns.' },
      { area: 'Access', kind: 'improved', text: 'Only administrators and principals can add, rename, move or delete columns.' },
      { area: 'Tasks', kind: 'improved', text: 'The Task page controls stay in three fixed rows — views, then filters and sort, then saved views — so nothing moves when you switch between Dashboard, Board, Timeline and List. On a phone the pill groups swipe sideways instead of running off the screen.' },
    ],
  },
  {
    id: '2026-10-28b',
    date: '2026-10-28',
    title: 'Dead leads: Cold / Loss and Cancelled / Passed',
    items: [
      { area: 'CRM', kind: 'improved', text: '“Cold Lead” is now Cold / Loss and “Cancelled / Rejected” is now Cancelled / Passed.' },
      { area: 'CRM', kind: 'new', text: 'Moving a lead to Cold / Loss, or marking that the client passed, asks why: value proposition, experience, trust, quality, timeline or other. The reason shows on the card and is kept for marketing and training.' },
      { area: 'CRM', kind: 'new', text: 'Cold / Loss and Cancelled / Passed leads leave the board on their own 7 business days later (restore them from Archived). Leads on hold stay put. Leads already there get the full 7 business days from today.' },
    ],
  },
  {
    id: '2026-10-28a',
    date: '2026-10-28',
    title: 'Special Actions Log; update notice on the login page',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'The Request Log is renamed the Special Actions Log everywhere — the Task page toggle, Settings, Meetings, notifications and the audit log. Nothing in it changed.', where: 'Special Actions → Task → Special Actions Log' },
      { area: 'System', kind: 'improved', text: 'The system notice now shows on the login page too, and the login page says when the server is restarting for an update — so an update isn’t mistaken for an outage. Post one before each update instead of emailing everyone.', where: 'Settings → System notice' },
    ],
  },
  {
    id: '2026-10-27p',
    date: '2026-10-27',
    title: 'No more “Hi {client_name}” emails',
    items: [
      { area: 'Email', kind: 'fixed', text: 'Emails, letters, proposals and texts can’t be sent while a merge field is still unfilled — the compose box lists what’s missing (e.g. project title) and Send waits until it’s filled.' },
      { area: 'Email', kind: 'improved', text: 'Merge fields can be written {{clientName}} or {client_name} — both fill in. Your name and email now fill {{senderName}} and {{senderEmail}}, and the template Send window has a Project field.' },
      { area: 'Templates', kind: 'improved', text: 'Saving a template with a misspelt merge field is refused with a suggestion (“{{client_nme}} isn’t a merge field — did you mean {{clientName}}?”). The editor lists the fields you can use.', where: 'Library → Email, SMS & Documents / Agreements' },
    ],
  },
  {
    id: '2026-10-27o',
    date: '2026-10-27',
    title: 'Site visit invites go out from the app',
    items: [
      { area: 'CRM', kind: 'improved', text: '“Save & send invite” on Schedule Site Visit now sends a real Google Calendar invite from your calendar to the client and the site visit team — Edward, Langston and Astrid by default. Mark each person Required or Optional, remove anyone, or add another guest by email.', where: 'CRM & Leads → a lead on Schedule Site Visit' },
      { area: 'CRM', kind: 'new', text: 'The invite description carries the scope (project type, vision, budget, timing), any preliminary info you add, and — if you tick it — the lead’s Zoning Analysis. Preview it before sending. Rescheduling updates the same invite.' },
      { area: 'Settings', kind: 'new', text: 'Set who is invited to site visits by default, each required or optional.', where: 'Settings → Calendars → Site visit team' },
    ],
  },
  {
    id: '2026-10-27n',
    date: '2026-10-27',
    title: 'Assign and describe a task as you add it',
    items: [
      { area: 'Tasks', kind: 'improved', text: '“+ Add task” on the board now asks who it’s for and any details before you add it — no need to open the task afterwards.', where: 'Task → Board, List or Timeline → + Add task' },
      { area: 'Tasks', kind: 'improved', text: 'Subtasks take details too, when you add or edit one.' },
      { area: 'Tasks', kind: 'fixed', text: 'Collaborators added to a Request Log entry are now saved (they were being dropped), and a Request Log entry’s resolution is kept when it’s created.' },
    ],
  },
  {
    id: '2026-10-27m',
    date: '2026-10-27',
    title: 'Task numbers carry the project code',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Task numbers now start with the project’s code — NARV-T-2026-0007 — so the same number never means two tasks. Tasks on no project use GEN. The code is made from the project name; change it under Edit project → Task number prefix.', where: 'Projects → Edit project' },
      { area: 'Tasks', kind: 'fixed', text: 'A project’s board tasks and Request Log entries now share one number sequence, and task ids are made so two saves at the same moment can no longer collide (that could overwrite a task).' },
    ],
  },
  {
    id: '2026-10-27l',
    date: '2026-10-27',
    title: 'New Lead: every field answered or N/A',
    items: [
      { area: 'CRM', kind: 'improved', text: 'Every field on the New Lead intake is required, with an N/A button for anything that doesn’t apply. You can still save as you go; the lead can’t move past New Lead (except to a hold or closed) until every field is answered or N/A. Each section shows how many are left.', where: 'CRM & Leads → New Lead' },
      { area: 'CRM', kind: 'improved', text: '“Is there a secondary contact?” Yes / No: the extra contacts only open when there is one.' },
    ],
  },
  {
    id: '2026-10-27k',
    date: '2026-10-27',
    title: 'Lead contacts: spouse and partner kept apart',
    items: [
      { area: 'CRM', kind: 'improved', text: 'Every extra contact on a lead has “Relationship to the lead” — Spouse, Partner, Business Partner, Family Member and more — separate from their job title. Older contacts with “Spouse” typed as their title show it as the relationship.', where: 'CRM & Leads → a lead → contacts' },
    ],
  },
  {
    id: '2026-10-27j',
    date: '2026-10-27',
    title: 'Contracts signed in ODIN',
    items: [
      { area: 'Contracts', kind: 'new', text: 'Draft GC, owner, sub and consultant contracts and change orders (with the owner or a sub) from templates that fill in the project, the people and the change order. Attach the estimate, drawings and specs from the File Room.', where: 'Special Actions → Contracts' },
      { area: 'Contracts', kind: 'new', text: 'Each signer gets their own link: they read the contract and its attachments, initial every marked section and sign — no account needed. Origami signs last, in ODIN. The signed PDF is saved to the project’s File Room (Contracts folder) and can be downloaded by everyone who signed.' },
      { area: 'Contracts', kind: 'new', text: 'A change order with the owner signed this way is marked approved by the owner automatically.' },
      { area: 'Admin', kind: 'new', text: 'Edit the wording for each kind of contract, with fields to fill in and {{initials}} boxes. The starting wording should be reviewed by counsel. Add your contractor licence number under Branding.', where: 'Settings → Workspace → Contract templates' },
    ],
  },
  {
    id: '2026-10-27i',
    date: '2026-10-27',
    title: 'Contacts: import from a phone, Gmail or Outlook',
    items: [
      { area: 'People', kind: 'new', text: 'Import contacts exported from a phone (.vcf vCard), Google Contacts / Gmail or Outlook (CSV or vCard). Pick what kind of contacts they are; for firms, the person becomes the primary contact.', where: 'People → Import' },
      { area: 'People', kind: 'improved', text: 'Imports skip anyone who looks like a contact already here — same name, email or phone, expired contacts included — and say who they matched.' },
    ],
  },
  {
    id: '2026-10-27h',
    date: '2026-10-27',
    title: 'Contacts: Activity, point of contact and alerts',
    items: [
      { area: 'People', kind: 'new', text: 'Each contact has an Activity section: log calls, emails, meetings, site visits and notes; see their RFPs and proposals; and tick who is the point of contact for their company (one per company).', where: 'People → open a contact → Activity' },
      { area: 'People', kind: 'new', text: 'Alerts move a contact to Review: no “interested” reply to the last 2 RFPs, no response after an RFP closed, said interested but never submitted, 3 proposals without an award (give feedback), or no known interaction in 12 months. Review lifts on its own when the alert clears.' },
      { area: 'Contractors', kind: 'improved', text: 'Estimates & bids have two new outcomes — “RFP sent — no reply” and “Interested — not submitted” — and a Bids due date.', where: 'Manpower → Contractors → Estimates & bids' },
    ],
  },
  {
    id: '2026-10-27g',
    date: '2026-10-27',
    title: 'Contacts: Connections',
    items: [
      { area: 'People', kind: 'new', text: 'Connections on every contact: the companies they used to work at (with their role and when), and on a company, the people who used to work there and where they are now. Linking an expired record as the same person adds its old company automatically.', where: 'People → open a contact → Connections' },
    ],
  },
  {
    id: '2026-10-27f',
    date: '2026-10-27',
    title: 'Contacts: duplicate check and a reason for Expired',
    items: [
      { area: 'People', kind: 'new', text: 'Adding a contact checks for someone already here with the same name, email or phone — expired contacts first. Choose "Same person" to link the two records (each shows the other under Reference, read-only) or "Not a duplicate" to add it on its own.', where: 'People → Add' },
      { area: 'People', kind: 'improved', text: 'Marking a contact Expired asks why; the reason is required and shows wherever the status does.' },
    ],
  },
  {
    id: '2026-10-27e',
    date: '2026-10-27',
    title: 'Task filters: All by default, sorting, saved boards',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Special Actions → Task always opens on all tasks, everyone\'s. Saved views bring back the board and filters you use often.', where: 'Special Actions → Task' },
      { area: 'Tasks', kind: 'new', text: 'Sort the Board, Timeline and List views by due date, priority, status, name, assignee or created date (or keep the board\'s own order). Saved views remember the sort and which board they were made on.' },
    ],
  },
  {
    id: '2026-10-27d',
    date: '2026-10-27',
    title: 'On hold needs a reason; project task panels match the board',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Putting a task on hold — from its status, or by dragging it into an On Hold column — asks why. The reason is required and shows on the card.' },
      { area: 'Tasks', kind: 'improved', text: 'Task panels opened from a project\'s phase board work like the Task Board: emails go out when you press Save, subtasks can be edited in place, and the assigner and task number show at the top.' },
    ],
  },
  {
    id: '2026-10-27c',
    date: '2026-10-27',
    title: 'Pick a role\'s type',
    items: [
      { area: 'Users & Roles', kind: 'new', text: 'New role asks for its type — Internal, Client or Third Party — instead of using the tab you were on. A role\'s type can be changed in Edit role while nobody has the role; built-in roles keep theirs.', where: 'User Access & Roles → Roles → + Role' },
      { area: 'Users & Roles', kind: 'improved', text: '"Third-party" is now written "Third Party" everywhere.' },
    ],
  },
  {
    id: '2026-10-27b',
    date: '2026-10-27',
    title: 'What each priority means',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Every priority picker (tasks, Request Log, phase tasks, RFIs) shows what the chosen priority means, with "What do priorities mean?" for all four and their due windows.' },
      { area: 'Admin', kind: 'new', text: 'Admins can change the wording of each priority\'s meaning. The due-date windows stay as they are.', where: 'Settings → Workspace → Task priorities' },
    ],
  },
  {
    id: '2026-10-27a',
    date: '2026-10-27',
    title: 'Audit log across the app',
    items: [
      { area: 'Admin', kind: 'new', text: 'An audit log of every change saved anywhere in the app — who made it, when, which record, and what changed (before and after for projects, contacts, users, roles, tasks, leads, deals and RFIs). Finance changes are included from Finance\'s own log. Search, filter by person, record, project and dates, and export to CSV. Admins only.', where: 'Settings → Workspace → Audit log' },
      { area: 'Tasks', kind: 'fixed', text: 'A Request Log task\'s Date Change Audit Trail now lists the real due-date changes and who made them (it showed example entries before), and Open Days counts from the meeting date.' },
    ],
  },
  {
    id: '2026-10-25b',
    date: '2026-10-25',
    title: 'Budget & Time vs Used by Project, on live figures',
    items: [
      { area: 'Dashboard', kind: 'new', text: 'The Classic dashboard\'s Budget & Time vs Used by Project chart is in the new look, on real figures: each bar is the contract plus change orders plus approved reimbursables, filled with what\'s been billed, with a marker for time used. A second line compares time used with costs spent (for people who can see costs). Filter by DO / BO / DB / PDB; click a project for the breakdown.', where: 'Dashboard' },
      { area: 'Projects', kind: 'new', text: 'Projects have Pricing (LS, T&M, T&M NTE, CS) and Labour (PW, CP), shown as badges on the dashboard chart.', where: 'Projects → Edit project' },
    ],
  },
  {
    id: '2026-10-25a',
    date: '2026-10-25',
    title: 'Email task links open the task after signing in',
    items: [
      { area: 'Tasks', kind: 'fixed', text: 'Opening a task or subtask link from an email while signed out (a phone, or a session that had expired) now opens that task once you sign in — it used to land on the Dashboard.' },
    ],
  },
  {
    id: '2026-10-24a',
    date: '2026-10-24',
    title: 'Dashboard charts in the new look',
    items: [
      { area: 'Dashboard', kind: 'new', text: 'Invoiced vs Collected: the last six months of issued invoices against payments received, with what’s still open on each month’s invoices (past due in orange). Tiles add up past due, within terms and retention held; click a month to list its open invoices.', where: 'Dashboard' },
      { area: 'Dashboard', kind: 'new', text: 'Budget & Time Used by Project: each project’s contract with what’s paid, billed but not paid, and left to bill, and a marker for how much of the planned time has gone (from the project’s start date and duration). A red ! marks projects where time is running well ahead of billing.', where: 'Dashboard' },
      { area: 'Dashboard', kind: 'improved', text: 'Both use the live finance figures (the Classic look showed sample figures) and appear for anyone who can see Project Finance.' },
    ],
  },
  {
    id: '2026-10-23a',
    date: '2026-10-23',
    title: 'Mark up PDFs and drawings',
    items: [
      { area: 'Plan & File Room', kind: 'new', text: 'Open any PDF and press ✎ Mark up: pen, highlighter, text, line, arrow, box, ellipse and revision cloud, in seven colours and five thicknesses, with undo/redo. Each markup saves as you draw it; the drawing itself never changes.', where: 'Plan & File Room → a PDF → ✎ Mark up' },
      { area: 'Plan & File Room', kind: 'new', text: 'Measure on the drawing: set the scale by drawing over a dimension you know (e.g. a 20\'-0" string or the scale bar) and typing its length, then measure lengths (ft-in or metres) and areas (sq ft or m²).', where: '✎ Mark up → ⇔ then 📏 / ⬠' },
      { area: 'Plan & File Room', kind: 'new', text: 'Markups are layers: everyone on the project sees them, and each person’s layer can be shown or hidden. Tick “Private” to keep new markups to yourself until you share them.' },
      { area: 'Plan & File Room', kind: 'new', text: 'Select a markup and press Create RFI or Create task: the RFI is drafted with the drawing and page linked, and the RFI or task links back to that exact spot on the sheet.' },
      { area: 'Plan & File Room', kind: 'new', text: '“Download marked-up PDF” gives the drawing with the layers you’re showing drawn in; “Save marked-up copy” keeps one beside the drawing in the File Room (the clean drawing stays Current).' },
    ],
  },
  {
    id: '2026-10-21a',
    date: '2026-10-21',
    title: 'High Viz projects',
    items: [
      { area: 'Notifications', kind: 'new', text: 'Mark a whole project High Viz with the ☆ High Viz button next to its name. From then on its design and construction status changes, and every task move on it, go to everyone following High Viz — the way each chose in their notification settings. Tasks labelled “High Viz” still work for one-off items.', where: 'Design / Construction → a project → ☆ High Viz' },
      { area: 'Design & Construction', kind: 'improved', text: 'High Viz projects show a ★ HIGH VIZ badge on their board card.' },
    ],
  },
  {
    id: '2026-10-20c',
    date: '2026-10-20',
    title: 'Notifications your way: text or email, now or in a daily / weekly digest',
    items: [
      { area: 'Notifications', kind: 'new', text: 'For each event — incoming lead, lead status changes, design and construction status changes, High Viz, task status, newly assigned tasks, comments, @mentions, coming due in 1 day, past due, and a Monday three-week look-ahead — tick how you want to hear: a text or an email as it happens, a text or an email daily digest, a weekly digest, or None.', where: 'Settings → My account → Notifications' },
      { area: 'Notifications', kind: 'new', text: 'Add your mobile number for texts (your People record’s number is used until you do). If you pick texts with no number — or texting isn’t set up for the workspace — the page says so.', where: 'Settings → Notifications → Mobile number for texts' },
      { area: 'Notifications', kind: 'new', text: 'Digests go out once a day at the reminder hour (weekly ones on Mondays), as one email and/or one text with a link. Everything you’re notified about is also listed on the new Notifications page.', where: 'Bell → All notifications' },
      { area: 'Notifications', kind: 'new', text: 'High Viz: label a task “High Viz” and its moves go to everyone who follows High Viz — the team decides which work gets the label.' },
      { area: 'Tasks', kind: 'improved', text: 'When a task moves status or is done, everyone on it hears — assignee, collaborators, the assigner and the source — the way each chose.' },
    ],
  },
  {
    id: '2026-10-20b',
    date: '2026-10-20',
    title: 'From the Oct 20 sync: task rules, @mentions, People dashboard, design tabs',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Putting a start date on an assigned task moves it to In Progress — straight away if the date is today or earlier, otherwise on that day. Moving a task to In Progress still fills in today’s start date.', where: 'Tasks → a task → Start date' },
      { area: 'Tasks', kind: 'new', text: 'A task can’t go In Progress without an assignee: the option says “assign someone first”.' },
      { area: 'Tasks', kind: 'new', text: 'Marking a task complete asks “What was done?”. The note is shown on the task and in its Activity for the assigner to read before confirming. Closing a task (the assigner’s call) doesn’t ask.' },
      { area: 'Tasks', kind: 'new', text: 'Three roles on every task: Source (who asked for it — pick anyone), Assigner (whoever entered it; they confirm and close it) and Assignee (who does it). The top of the task shows its project, the assigner and the source.', where: 'Tasks → a task' },
      { area: 'Tasks', kind: 'new', text: 'Type @ in a comment to mention someone; they get an email saying you mentioned them.', where: 'Tasks → a task → Activity' },
      { area: 'Tasks', kind: 'improved', text: 'The Assignee list shows the people attached to the task’s project in People (the internal team for lead and General tasks); “Show everyone…” is at the bottom when needed.' },
      { area: 'Tasks', kind: 'improved', text: 'Subtasks are listed under their parent card on the board in their own tint, with who has each; click one to open it. Long titles and project names now wrap instead of being cut off.' },
      { area: 'People', kind: 'improved', text: 'The dashboard tiles are back on every view, and an “Out of compliance” list sits under the people. Click Compliance Alerts or Needs Review to filter.', where: 'People' },
      { area: 'People', kind: 'improved', text: 'The list shows name, role, company, compliance, type and tier — projects are a filter (All projects ▾) rather than a column.' },
      { area: 'People', kind: 'improved', text: 'People are entered with a first and last name, and a company’s primary contact the same way. Trade, discipline and company are picked from lists (“Other…” to type a new one).', where: 'People → Add member' },
      { area: 'Design & Construction', kind: 'improved', text: 'Project tabs are now Dashboard, Board, List, Timeline | Special Actions (the project’s tasks and RFIs), People (everyone on the project, then its subcontracts) and Financials.' },
    ],
  },
  {
    id: '2026-10-20a',
    date: '2026-10-20',
    title: 'Task activity newest first; start dates fill themselves',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'A task’s Activity now lists the newest entry at the top, with the comment box above it.', where: 'Tasks → open a task → Activity' },
      { area: 'Tasks', kind: 'new', text: 'Request Log tasks now have a Start date. It fills in with today the first time the task goes In Progress, as board tasks already do, and can still be changed by hand. Moving it back and forth later keeps the first date.', where: 'Tasks → Request Log → open a task' },
    ],
  },
  {
    id: '2026-10-18g',
    date: '2026-10-18',
    title: 'The PEOPLE ACCESS sheet is now the built-in default',
    items: [
      { area: 'User Access & Roles', kind: 'improved', text: 'The PEOPLE ACCESS sheet’s 25 roles, with each one’s level and extent for every menu item and financial item, are now built in and set up automatically on first start — no import needed. The Executive is the Administrator, which is never changed.', where: 'Admin → User Access & Roles' },
      { area: 'User Access & Roles', kind: 'improved', text: 'The accounts the sheet names are created (or moved to their role) at the same time, without emails: send each person their invite from their row when they’re ready. The passwords in the sheet are not used.', where: 'User Access & Roles → a person → Re-send the invitation (envelope button)' },
      { area: 'User Access & Roles', kind: 'improved', text: 'The “Import access sheet” button is gone. After the first start, roles are edited here and the sheet is never applied again.' },
    ],
  },
  {
    id: '2026-10-18f',
    date: '2026-10-18',
    title: 'Granular access: levels, extents, per-person changes, and the access sheet import',
    items: [
      { area: 'User Access & Roles', kind: 'new', text: 'Roles can now set an access level for every menu item — Block, Block as permit, View only, Input, User, Dashboard, Modify, Full edit — and an extent: Assigned projects or Portfolio, with an Overall access line that anything not set follows.', where: 'Admin → User Access & Roles' },
      { area: 'User Access & Roles', kind: 'new', text: '“Import access sheet” reads the PEOPLE ACCESS spreadsheet and shows a preview: every role (the Executive becomes the built-in Administrator), what it maps onto, and every account. Import creates the roles and the accounts and emails each new person an invite — the passwords in the sheet are ignored, and an Administrator always stays one.', where: 'User Access & Roles → Import access sheet' },
      { area: 'User Access & Roles', kind: 'new', text: 'Change a person’s access from their role’s (the lock button on their row): anything changed shows in red, with “Reset all to role”.', where: 'User Access & Roles → a person → Access' },
      { area: 'Projects', kind: 'improved', text: 'Staff whose access is “Assigned projects” see only the projects they’re linked to in People. Hiding individual financial figures (markups, profit, contingency…) per role comes in the next release; their settings are already imported.', where: 'Everywhere projects are listed' },
    ],
  },
  {
    id: '2026-10-18e',
    date: '2026-10-18',
    title: 'Progress Photos: photos in the Progress view, and every photo shows',
    items: [
      { area: 'Progress Photos', kind: 'fixed', text: 'The Progress view shows each category’s latest photos under its progress bar (click to open; “View all” when there are more), with “+ Add photos” for a category that has none.', where: 'Progress Photos → Progress' },
      { area: 'Progress Photos', kind: 'fixed', text: 'Photos always show: a tile falls back to the photo itself while Drive is still making its thumbnail, and the viewer shows a large preview that works for iPhone (HEIC) photos too. Download still gives the original.', where: 'Progress Photos' },
    ],
  },
  {
    id: '2026-10-18d',
    date: '2026-10-18',
    title: 'Progress Photos: progress updates and descriptions',
    items: [
      { area: 'Progress Photos', kind: 'new', text: 'Progress updates for each category: % complete, status (not started, in progress, on hold, complete) and a description of what’s happening, dated, with an option to share with the client. They show on the timeline, beside each category, and in a new Progress view with history; the Overall progress card averages the categories.', where: 'Progress Photos → + Progress update / Progress' },
      { area: 'Progress Photos', kind: 'improved', text: 'Each photo shows its description under it. Adding photos can post a progress update for the same category at the same time.', where: 'Progress Photos' },
    ],
  },
  {
    id: '2026-10-18c',
    date: '2026-10-18',
    title: 'Progress Photos',
    items: [
      { area: 'Progress Photos', kind: 'new', text: 'Every project’s photos by stage: Construction (existing conditions, framing, rough plumbing / electrical / HVAC, insulation, drywall, finishes, inspections, punch list, completion…) and Design (site survey, inspiration, sketches, drawings, renderings, samples, selections…). See them on a timeline by week, by category, or two dates side by side.', where: 'Construction → Progress Photos' },
      { area: 'Progress Photos', kind: 'new', text: 'Add photos (up to 20 at once; on a phone it opens the camera). Each keeps the date it was taken from the camera. Give a category, area or room and caption, and tick “Client can see” to share it with the client.', where: 'Progress Photos → + Add photos' },
      { area: 'Progress Photos', kind: 'new', text: '“Before it’s covered up” shows which framing, rough-in and insulation photos exist and which are still missing. Photos already in the File Room (including daily-report uploads) appear under Unsorted to be given a category.', where: 'Progress Photos' },
    ],
  },
  {
    id: '2026-10-18b',
    date: '2026-10-18',
    title: 'Completed tasks always in Done, and Close task',
    items: [
      { area: 'Task', kind: 'fixed', text: 'A completed task always shows in Done — on All tasks and on each board — instead of sometimes in To Do or a column like “In Review”. Dragging a finished card into a column that isn’t a status puts it back in progress. Existing tasks were straightened out once.', where: 'Task board' },
      { area: 'Task', kind: 'new', text: '“Close task” marks a task complete and moves it to the archive straight away (with its subtasks). Reopen it from Archived. It’s on the task window and in each card’s Move menu, and on Request Log tasks.', where: 'Task → a task → ✓ Close task' },
    ],
  },
  {
    id: '2026-10-18a',
    date: '2026-10-18',
    title: 'Business cards on contacts — snap, read, review, save',
    items: [
      { area: 'People', kind: 'new', text: 'Add a photo of a business card (front and back — on a phone it opens the camera). “Read card & fill in” reads it and fills the empty fields: name, title, company, phone, email, website and business address. Check them, and the contact saves with the card photos kept on it. For a company entry the firm becomes the name and the person on the card the primary contact.', where: 'People → Add (or Edit) → Business card' },
      { area: 'People', kind: 'new', text: 'A contact’s card photos show in their details — click for full size, or remove one.', where: 'People → a contact' },
      { area: 'Task', kind: 'improved', text: 'Subtasks have an Open link (as well as Edit) in the task’s Subtasks list.', where: 'Task → a task → Subtasks' },
      { area: 'Task', kind: 'improved', text: 'The Urgent priority badge is red.', where: 'Task board' },
    ],
  },
  {
    id: '2026-10-17j',
    date: '2026-10-17',
    title: 'Task emails on Save, editable subtasks, email links that open the task, and “My tasks” your way',
    items: [
      { area: 'Task', kind: 'fixed', text: 'The link in a task email opens that task or subtask — also when you have to sign in first (signing in used to drop the link and land on the dashboard).', where: 'Task emails' },
      { area: 'Task', kind: 'improved', text: 'Emails go out when you press Save & close, not while you type. A new subtask’s email waits for its parent to be saved. If the page is closed without saving, held emails still go out 15 minutes later.', where: 'Task and Request Log editors' },
      { area: 'Task', kind: 'improved', text: 'Subtasks can be edited: Edit on a subtask changes its title, who it’s assigned to and its due date. Clicking a subtask opens it in full, with a link back to its parent.', where: 'Task → a task → Subtasks' },
      { area: 'Task', kind: 'improved', text: '“My tasks” can show tasks assigned to you, ones you collaborate on and ones you originated — tick any mix.', where: 'Task → My tasks' },
      { area: 'Task', kind: 'improved', text: 'The originator, date and number are at the top of every task. On hold asks why, and the reason shows on the card. The status hints follow the agreed meanings, and Confirmed tasks archive a week later unless they are moved or changed.', where: 'Task' },
      { area: 'Task', kind: 'improved', text: 'Administrators set up the board’s columns: add, rename, delete and move them left or right.', where: 'Task → a project or General board' },
    ],
  },
  {
    id: '2026-10-17i',
    date: '2026-10-17',
    title: 'Link tasks to leads as well as projects',
    items: [
      { area: 'Task', kind: 'new', text: 'Every task can be linked to a lead as well as a project, for work done before a contract is signed. New Task, the Request Log task and the board task all have a Lead field, and the Request Log’s Project can now be changed after the task is made.', where: 'Special Actions → Task' },
      { area: 'Task', kind: 'new', text: 'The board’s Project picker lists open leads too: pick one to see and add that lead’s tasks. The Request Log filter and rows show “Lead · name”.', where: 'Task → Task Board / Request Log' },
      { area: 'CRM', kind: 'improved', text: 'Tasks on a lead follow it into the project when it converts, and stay linked to the lead.', where: 'CRM & Leads' },
    ],
  },
  {
    id: '2026-10-17h',
    date: '2026-10-17',
    title: 'Estimate and bid history on subcontractors',
    items: [
      { area: 'Subcontractors', kind: 'new', text: 'Each subcontractor record has an “Estimates & bids” log: the project (in Origami or not), trade, date received, amount, and whether it was awarded, not awarded, withdrawn or declined. Totals at the top show estimates received, projects bid, awards, and how many estimates they have sent since their last job.', where: 'Construction → Manpower & Resource → Contractors → a contractor' },
      { area: 'Subcontractors', kind: 'new', text: 'Subs with 3 or more estimates since their last award are flagged “without a job”. The contractor list has a Bids column, an “Owed a job” filter and a “Most bids without a job” sort, so they can be considered first.', where: 'Contractors list; People → a Sub' },
    ],
  },
  {
    id: '2026-10-17g',
    date: '2026-10-17',
    title: 'Change orders save themselves, serial numbers, and checklists that add themselves',
    items: [
      { area: 'Change Orders', kind: 'improved', text: 'A draft change order now saves by itself a moment after each change, like the other special actions. The footer shows “Saved just now”, and Save still forces it. Submitting or approving saves anything typed first.', where: 'Special Actions → Change Orders' },
      { area: 'Special Actions', kind: 'new', text: 'Tasks, FOR RECORD entries and meetings get a serial number per project and year — T-2026-0142, FR-2026-0031, MTG-2026-0012. It shows next to the originator and in the lists, and you can search by it. Existing records were numbered oldest first. RFIs and change orders keep RFI-004 and CO-003.', where: 'Task, FOR RECORD, Meetings' },
      { area: 'Checklists', kind: 'new', text: 'A checklist template can be marked “Add automatically to” all new tasks, all FOR RECORD entries, one type (e.g. Observations) or tasks with a label (e.g. Safety). New records start with its items; people can still remove items, add more or add another checklist.', where: 'Settings → Workspace → Checklist templates' },
    ],
  },
  {
    id: '2026-10-17f',
    date: '2026-10-17',
    title: 'Approvals for contracts and change orders, one priority scale, originators and more sorting',
    items: [
      { area: 'Approvals', kind: 'improved', text: 'Approvals now leads with contracts and change orders: subcontracts and purchase orders waiting to be approved, client contracts sent and not signed yet, and change orders in review. Everything else waiting on a decision is on the next tab.', where: 'Special Actions → Approvals' },
      { area: 'Priority', kind: 'improved', text: 'RFIs and Request Log tasks use the same priority scale as board tasks — None, Urgent, High, Medium, Low — and picking one fills in the due date (or the date sets the priority).', where: 'Any RFI or task' },
      { area: 'Special Actions', kind: 'new', text: 'Every task, FOR RECORD item, meeting, RFI and change order shows its originator, the date it was created and its number at the top.', where: 'Open any special action' },
      { area: 'RFI', kind: 'new', text: 'A dashboard at the top of RFIs: awaiting an answer, overdue, answered, drafts, cost impact and average days open. Click a card to filter.', where: 'Special Actions → RFI' },
      { area: 'Lists', kind: 'improved', text: 'More tables sort by their headings: People, Reimbursements, the finance approvals and the project portfolio.', where: 'People; Financial & Resource' },
    ],
  },
  {
    id: '2026-10-17e',
    date: '2026-10-17',
    title: 'The new menu, one set of task buckets, and all tasks in one place',
    items: [
      { area: 'Menu', kind: 'improved', text: 'The sidebar now follows the agreed structure: Main, Special Actions, CRM (with Feedback), Design, Preconstruction, Construction (QA/QC, Safety, Equipment, Procurement, Daily Reports, Manpower & Resource (Build), Progress Photos), Financial & Resource (Business, Project Invoicing, Manpower & Resource Management, Accounting, Affiliates), Insight & Documents and Admin. Modules still being built show what they’ll do.', where: 'Sidebar' },
      { area: 'Tasks', kind: 'new', text: 'The Task page opens on All tasks — every project and General Tasks — on the Dashboard for Everyone. On the board, the columns are the task buckets; moving a card sets its status. Each card shows its project.', where: 'Special Actions → Task' },
      { area: 'Tasks', kind: 'improved', text: 'Request Log tasks use the same buckets as the board: To Do, Assigned, In Progress, On hold, Complete, Confirmed. Open became To Do (or Assigned) and Closed became Complete. Only whoever raised a task can confirm it, and confirmed tasks go to the archive after 7 days.', where: 'Special Actions → Task → Request Log' },
      { area: 'Tasks', kind: 'new', text: '“From” joins Everyone, My tasks, From me and Assigned. For Assigned and From, type a name and pick from the suggestions.', where: 'Task board and Request Log' },
    ],
  },
  {
    id: '2026-10-17d',
    date: '2026-10-17',
    title: 'Transmittal and equipment forms in the Daily Report, and the weekly report',
    items: [
      { area: 'Daily Report', kind: 'new', text: 'VII. Deliveries now has the transmittal built in: supplier, PO / ticket number, items, quantity, who received it, condition on arrival and a photo. A damaged or short delivery can become a task. A signed paper transmittal can still be attached.', where: 'Daily Report (field) → VII. Deliveries' },
      { area: 'Daily Report', kind: 'new', text: 'VIII. Equipment now has the Equipment Utilization form: each machine, owned or rented (and from whom), operator, hours used and hours idle, with totals. Notes can become a task. The “Upload … form” task is only added when nothing was filled in or attached.', where: 'Daily Report (field) → VIII. Equipment used' },
      { area: 'Daily Reports', kind: 'new', text: 'Weekly report: pick a project and a week to see every day (and the days with no report), hours by cost code and by worker, delays, inspections, visitors, deliveries, equipment and notes. “Email PDF / Excel” sends it to the usual list or to anyone you type in.', where: 'Construction → Daily Reports → Weekly report' },
      { area: 'Daily Reports', kind: 'improved', text: 'The PDF and Excel copies emailed with each daily report now include the transmittal and the equipment form.', where: 'Daily report emails' },
    ],
  },
  {
    id: '2026-10-17c',
    date: '2026-10-17',
    title: 'Checklist templates, contact statuses and moving leads back',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Checklist templates: “Add from template” drops a ready-made checklist (e.g. Pre-pour inspection) into any task, unticked. “Save as template” turns a task’s checklist into one. Manage them in Settings → Checklist templates.', where: 'Any task → Checklist; Settings → Checklist templates' },
      { area: 'People', kind: 'new', text: 'Every contact is Active, Review or Expired. Anyone with no activity for 12 months (no edits, tasks or files sent to them) moves to Review by itself, and back to Active when there’s new activity. Expired is set by hand, with a reason. Filter by status, and see “Needs review” at the top.', where: 'People → status chips; open a person → Status' },
      { area: 'CRM', kind: 'new', text: 'Move a lead back a stage without dragging: “← Back to …” in the lead panel, or click an earlier stage on its progress bar. An optional reason goes in the timeline.', where: 'CRM & Leads → open a lead' },
    ],
  },
  {
    id: '2026-10-17b',
    date: '2026-10-17',
    title: 'Duplicate and convert special actions',
    items: [
      { area: 'Special Actions', kind: 'new', text: '“Duplicate…” copies a task, FOR RECORD item, meeting, RFI or change order — onto this project or onto several projects at once (Edward’s weather change order on every job). Copies start fresh; any project that can’t take one (say, no financials set up for a change order) is listed and the rest still go ahead.', where: 'Open any task, FOR RECORD item, meeting, RFI or change order → Duplicate…' },
      { area: 'Special Actions', kind: 'new', text: '“Convert to ▾” makes a new special action from this one: a FOR RECORD item into a task, RFI or change order; a task into an RFI or change order; an RFI into a task or change order; and so on. The original stays as it is.', where: 'Same panels → Convert to ▾' },
      { area: 'Audit trail', kind: 'new', text: 'Both records say what happened — “Converted from Observation #…”, “Converted to CO-003”, “Duplicated to Maple as RFI-007” — in their history, with chips at the top that open the other one. RFIs turned into change orders, and RFIs or change orders raised from a meeting, are recorded the same way.', where: 'History / activity on each record' },
    ],
  },
  {
    id: '2026-10-17a',
    date: '2026-10-17',
    title: 'Saved views, Clear all filters and sortable lists',
    items: [
      { area: 'Lists', kind: 'new', text: 'Set the filters you want, then “+ Save view” to keep them under a name. Views are yours alone and follow you to any device; click one to apply it, × to delete it. “Clear all filters” puts the list back to normal.', where: 'Tasks (board and Request Log), Special Actions, Meetings, FOR RECORD, RFI, Change Orders' },
      { area: 'Lists', kind: 'new', text: 'Click a column heading to sort by it — A–Z, newest / oldest, low / high — and again to reverse. Lists without headings have a “Sort” menu. The sort is saved with a view.', where: 'RFI, Change Orders, Request Log, task List view; Sort menu on Special Actions, Meetings, FOR RECORD and Approvals' },
    ],
  },
  {
    id: '2026-10-16b',
    date: '2026-10-16',
    title: 'Save & close, one Special Actions menu, Approvals, and receipt numbers',
    items: [
      { area: 'Saving', kind: 'improved', text: 'Task panels now have a “Save & close” button: it saves at once and closes. “Saved 58s ago” stays, and autosave still runs. The Save button elsewhere can always be pressed to force a save.', where: 'Any task' },
      { area: 'Menu', kind: 'improved', text: 'Special Actions now holds My Calendar, My Timesheets, Meetings, FOR RECORD, RFI, Task, Change Orders and Approvals. The separate “My Stuff” group is gone; Daily Report (field) moved under Construction.', where: 'Sidebar → Special Actions' },
      { area: 'Approvals', kind: 'new', text: 'One list of everything waiting on a decision — change orders, reimbursements and other finance items, submitted daily reports, timesheets and workforce requests. Each row opens the place where it’s approved.', where: 'Special Actions → Approvals' },
      { area: 'Reimbursements', kind: 'new', text: 'Each expense takes the receipt number and a CSI code. A receipt number already used on another expense shows a warning (“Receipt 1043 is already on RE-012”) so nothing is claimed twice. Both show in the list, and search finds receipt numbers.', where: 'Financial → Reimbursements → + Expense' },
      { area: 'Drawers', kind: 'fixed', text: 'Side panels (expenses, change orders, tasks) open over the whole page again instead of being cut off inside the page area.' },
    ],
  },
  {
    id: '2026-10-16a',
    date: '2026-10-16',
    title: 'Task buckets, originators and priorities that set due dates',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Tasks move through To Do → Assigned → In Progress → On Hold → Complete → Confirmed. Giving a To Do task an assignee makes it Assigned. Only whoever created a task (or an admin) can confirm it, and confirmed tasks move to the archive after 7 days. Anything can move back to any bucket.', where: 'Tasks → Task Board' },
      { area: 'Tasks', kind: 'improved', text: 'One status per task: a column named after a bucket (To Do, In Progress, On Hold, Done…) and the task’s status now stay together — drag a card into Done and it’s Complete; set it to On Hold and it moves to that column.', where: 'Tasks → Task Board' },
      { area: 'Tasks', kind: 'new', text: 'Picking a priority fills in the due date — Urgent: tomorrow, High: 5 business days, Medium: 2 weeks, Low: a month. Typing a due date first sets the priority instead. Anything you type yourself is never overwritten.', where: 'Any task → Priority / Due date' },
      { area: 'Tasks', kind: 'new', text: 'Each task shows its originator, the date it was made and its number. The start date fills in by itself when a task first goes In Progress.', where: 'Any task' },
      { area: 'Tasks', kind: 'improved', text: 'Views are now Dashboard (opens first, and the board remembers your last choice), Board, Timeline and List. Filter by Everyone, My tasks, From me (ones you created for others) or Assigned, with a person picker.', where: 'Tasks → Task Board' },
      { area: 'Tasks', kind: 'new', text: '“Move ▾” on each card moves it to another column without dragging — handy on a phone. The board’s sideways scrollbar is now always visible.', where: 'Tasks → Task Board → Board' },
    ],
  },
  {
    id: '2026-10-15a',
    date: '2026-10-15',
    title: 'Stop orders and holidays look after themselves',
    items: [
      { area: 'Daily Report', kind: 'new', text: 'Submitting a report with a stop order puts the project on HOLD (until the projected end date, or a follow-up in 14 days when the end is unknown). Only a person can take it off hold, from the project.', where: 'Daily Report (field) → II. Activity → No → Stop order' },
      { area: 'Daily Report', kind: 'new', text: 'Each stop-order or holiday day now gets a report made automatically as the day arrives (stop days only while the project stays on hold). Anyone can still file their own for that day — it’s kept as an update next to the automatic one.', where: 'Daily Report (field), Daily Reports' },
      { area: 'Daily Report', kind: 'new', text: 'A week and two days before a stop order’s end date, whoever filed it and the admins get an email to plan the restart.', where: 'Email' },
      { area: 'Daily Reports', kind: 'improved', text: 'The list shows no-work days with their reason, marks automatic reports, and labels updates.', where: 'Daily Reports' },
    ],
  },
  {
    id: '2026-10-14a',
    date: '2026-10-14',
    title: 'The Daily Report, FOR RECORD and meeting review',
    items: [
      { area: 'Daily Report', kind: 'new', text: 'The field daily log is now the full Daily Report in ten sections: General information (with % invoiced, % of schedule and task / RFI / change-order counts — never dollar amounts), Activity, Internal workers (the timesheet), Subcontractors, Inspectors, Site meeting & visitors, Deliveries, Equipment, Notes and Certification. Answering “No work today” marks Sections III–IX N/A so you can go straight to the signature.', where: 'Daily Report (field)' },
      { area: 'Daily Report', kind: 'new', text: 'Start a day blank, from a named template, or by duplicating the previous day. A duplicate keeps everything except Sections I and X, and anything you haven’t changed stays highlighted yellow until you do.', where: 'Daily Report (field)' },
      { area: 'Daily Report', kind: 'new', text: 'Delays (with a known or unknown get-well date), failed or partial inspections, visitors and notes can each be turned into a To Do task with “Convert to task”. Answering No to photos, transmittals or the equipment form adds an “Upload …” task for you when you submit.', where: 'Daily Report (field)' },
      { area: 'Daily Report', kind: 'new', text: 'A second report for a day you’ve already filed is kept as an update, with tabs between the original and each update. Save a draft and submit later, save any report as a template the whole team can use, and sign with your finger — the signing time is stamped once and kept. Filling it in for someone else sends them a copy.', where: 'Daily Report (field)' },
      { area: 'FOR RECORD', kind: 'new', text: '“Observations & FYI” is now FOR RECORD and holds observations, FYIs and decisions. Open any entry to attach it to a task or change order, or create a linked task or change-order draft from it.', where: 'Special Actions → FOR RECORD' },
      { area: 'Meetings', kind: 'new', text: 'Meetings hold a recording link and a transcript (link or pasted text). “Review notes & transcript” puts them beside a form to pull out tasks, RFIs, change orders, observations, FYIs and decisions — select a passage and “Use selection” fills it in.', where: 'Special Actions → Meetings' },
      { area: 'Meetings', kind: 'improved', text: 'Meetings are Scheduled, Rescheduled, Occurred, Reviewed, Complete or Cancelled; a reviewed meeting turns Complete by itself once everything raised in it is done. Meetings marked “Held” now show as Occurred. New meetings ask how they’re held — Virtual, Call, Text or In-Person — and the list filters by both.', where: 'Special Actions → Meetings' },
    ],
  },
  {
    id: '2026-10-08f',
    date: '2026-10-08',
    title: 'Task cards show subtasks and everyone on the task',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'Task cards are laid out more clearly: a tile with the task’s initials (click it to mark the task done), the title with “2 of 3 subtasks” under it and the priority beside it, labels in their own row, and files and due date at the bottom.', where: 'Tasks → Board' },
      { area: 'Tasks', kind: 'new', text: 'The assignee and all collaborators show as overlapping avatars at the bottom right of each card (and in the list view), with “+N” when there are more.', where: 'Tasks → Board / List' },
    ],
  },
  {
    id: '2026-10-08e',
    date: '2026-10-08',
    title: 'Email files to anyone, with a sent history',
    items: [
      { area: 'Files', kind: 'improved', text: 'When emailing files, type any email address or start typing a name to pick someone from People or the team. Several recipients can get the same email.', where: 'All Files → tick files → Email (or a file → Email this file)' },
      { area: 'Files', kind: 'new', text: 'Every file emailed from the File Room is recorded: who sent which files, to whom, when, and the note. See it for the whole project under Sent history, or for one file in its panel.', where: 'All Files → a project → Sent history; a file → Email history' },
    ],
  },
  {
    id: '2026-10-08d',
    date: '2026-10-08',
    title: 'Share, email or move several files at once',
    items: [
      { area: 'Files', kind: 'new', text: 'Tick several files in a project’s File Room (up to 25) and then copy all their share links, email them together in one message, or move them all into a folder or subfolder — in Google Drive too.', where: 'All Files → a project → tick files' },
    ],
  },
  {
    id: '2026-10-08c',
    date: '2026-10-08',
    title: 'Files, lead details on projects, invoice approval',
    items: [
      { area: 'Files', kind: 'new', text: 'Word, Excel, PowerPoint, PDF and Google documents now open as a preview in the file panel (with Open full screen) instead of downloading. Download is still there.', where: 'All Files → click a file' },
      { area: 'Files', kind: 'new', text: 'Move a file to another folder of its project with “Move to”. It moves in Google Drive too, along with its older versions. Renaming also renames it in Drive, so a sync no longer brings the old name back.', where: 'All Files → click a file' },
      { area: 'Files', kind: 'new', text: 'Standard project folders: list them once in settings and every new project’s File Room gets them in Drive the first time it’s synced. Existing projects get them with the Standard folders button.', where: 'Settings → Integrations → Google Workspace; All Files → a project' },
      { area: 'Projects', kind: 'new', text: 'A project’s Overview shows what the CRM knows about the client: contacts, lead source, site address, budget, timing, meetings and notes, with a link back to the lead.', where: 'Projects → open a project → Overview' },
      { area: 'Projects', kind: 'new', text: 'Site access: keep the lockbox / gate code and how to get on site on the project. Superintendents see it on their home page.', where: 'Projects → Overview; Superintendent home' },
      { area: 'Finance', kind: 'new', text: 'Approving an invoice is now its own permission. A draft sent for approval has to be approved (or returned) by someone with “Approve invoices” before it can be issued; editing it afterwards needs a fresh approval. Roles that can issue invoices can approve too until you set it.', where: 'Admin → Users & Roles → Financial actions; invoice drafts' },
    ],
  },
  {
    id: '2026-10-08b',
    date: '2026-10-08',
    title: 'Parent and child tasks',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Every subtask now has its own assignee and due date — both are needed to add one. The person it’s assigned to is emailed, it shows in their own task lists and reminders, and it’s flagged when it runs late.', where: 'Tasks → open a task → Subtasks' },
      { area: 'Tasks', kind: 'new', text: 'A parent task can’t be marked done until all its subtasks are done.', where: 'Tasks, Phase boards' },
      { area: 'Tasks', kind: 'new', text: 'Cards show a link badge: P with how many subtasks are done on a parent, C on a subtask (click it to open the parent).', where: 'Task board, list and phase views' },
    ],
  },
  {
    id: '2026-10-08a',
    date: '2026-10-08',
    title: 'From the Oct 6 sync: quick fixes',
    items: [
      { area: 'Sign in', kind: 'improved', text: 'Password fields have a Show / Hide button, so you can check what you typed — handy on a phone.', where: 'Sign in, Set password, Signed-out pop-up' },
      { area: 'Timesheets', kind: 'fixed', text: 'Changing someone in People to Staff now links them to an employee record straight away, so their timesheet shows up in My Stuff without waiting for a restart.', where: 'People → edit → Type: Staff' },
      { area: 'Files', kind: 'new', text: 'Each project’s File Room shows when its Drive folder was last synced, next to the Sync Drive button.', where: 'All Files → a project' },
      { area: 'Users & Roles', kind: 'improved', text: 'User groups are now Internal, Third-party (consultants, subcontractors, authorities) and Client.', where: 'Admin → Users & Roles' },
    ],
  },
  {
    id: '2026-10-07d',
    date: '2026-10-07',
    title: 'A separate Google client for the company connection',
    items: [
      { area: 'Settings', kind: 'new', text: 'Google Workspace settings can now take a second, optional OAuth client for the company connection (Gmail sending and Drive). Created in an Internal Google Cloud project, it needs no Google verification or yearly security assessment, so the main client only has to cover sign-in and Calendar. Leave it blank to keep using one client.', where: 'Settings → Integrations → Google Workspace' },
    ],
  },
  {
    id: '2026-10-07c',
    date: '2026-10-07',
    title: 'Meetings',
    items: [
      { area: 'Special Actions', kind: 'new', text: 'Meetings: schedule a meeting (type, project, date, time, where), add who’s attending from the team or by name, and keep its agenda and minutes — all saved as you type. Mark it held or cancelled, or add it to your Google Calendar (attendees get the invite).', where: 'Special Actions → Meetings' },
      { area: 'Special Actions', kind: 'new', text: 'Raise what came out of a meeting right from it: a task, FYI or observation goes to the Request Log linked to the meeting (the person it’s assigned to is emailed), and an RFI is drafted in the RFI log. Past meetings that were only recorded in the Request Log (by meeting type and date) are listed too, with their entries.', where: 'Special Actions → Meetings' },
      { area: 'Special Actions', kind: 'improved', text: 'The Design & Preconstruction and Construction Special Actions pages now include that phase’s meetings.', where: 'Design & Preconstruction / Construction → Special Actions' },
    ],
  },
  {
    id: '2026-10-07b',
    date: '2026-10-07',
    title: 'Business finances and the Schedule',
    items: [
      { area: 'Financial', kind: 'new', text: 'Business: every project’s finances added up — contract value, work done, billed, collected, still owed (and overdue), retention and, for roles that may see it, forecast margin. Split into Design + Build, Build only and Design only, with client payments collected per month and a sortable table of projects; click one to open its finances.', where: 'Financial → Business' },
      { area: 'Construction', kind: 'new', text: 'Schedule: every project on one timeline, its bar made of its phases dated from the phase tasks, with today marked. Projects with nothing dated yet use the estimated start and duration from the project card (shown hatched). Click a project to see each phase’s dates and progress; switch between 6 months, 12 months and 2 years.', where: 'Construction → Schedule' },
    ],
  },
  {
    id: '2026-10-07a',
    date: '2026-10-07',
    title: 'No more lost changes',
    items: [
      { area: 'Saving', kind: 'fixed', text: 'You no longer get signed out in the middle of work: while you’re using Origami your session renews itself. If a session does end (a tab left for a long time), a “You were signed out” box appears over the page — sign in there (password or Google) and you stay exactly where you were; anything not saved yet is sent the moment you’re back.', where: 'Everywhere' },
      { area: 'CRM', kind: 'fixed', text: 'Editing a lead right after scheduling a meeting or site visit, saving zoning or a fit score could be refused as “updated by someone else” and the edit lost. Every save now knows the lead’s latest version, so this no longer happens.', where: 'CRM & Leads' },
      { area: 'Saving', kind: 'fixed', text: 'Moving a lead to another stage, deleting a lead, renaming or deleting a Task Board section, and a few other quick saves used to fail silently (the board looked right until a refresh). They now keep retrying while the server restarts, wait for you to sign back in if needed, and tell you plainly if something still couldn’t be saved.', where: 'CRM, Tasks, Help' },
      { area: 'People', kind: 'fixed', text: 'Edits to a subcontractor in People (its type, name, phone or email) were being put back to the Manpower contractor’s values after every update was installed. They now stay as you left them.', where: 'People' },
    ],
  },
  {
    id: '2026-10-06r',
    date: '2026-10-06',
    title: 'Four new pages, and the menu reorganised',
    items: [
      { area: 'CRM', kind: 'new', text: 'Holding & Refer Out: every lead on hold with the date to pick it back up (overdue ones flagged), leads referred out and to whom, and cold or cancelled leads. Click one to open it on the CRM board.', where: 'CRM → Holding & Refer Out' },
      { area: 'Special Actions', kind: 'new', text: 'Observations & FYI: the observations and FYIs raised from site or meetings, open ones first, with + Observation and + FYI to add one. They are Request Log entries, so a new topic type “Observation” sits beside Task, FYI and RFI.', where: 'Special Actions → Observations & FYI' },
      { area: 'Construction', kind: 'new', text: 'Daily Reports: every site’s daily log — date, superintendent, crew, hours, notes and approval status. Click a day to see each worker’s hours, cost code and work done.', where: 'Construction → Daily Reports' },
      { area: 'Special Actions', kind: 'new', text: 'Special Actions for Design & Preconstruction and for Construction: that phase’s RFIs, tasks, observations and FYIs, and change orders in one list, open and overdue first. Each row opens the RFI, task or change order itself.', where: 'Design & Preconstruction / Construction → Special Actions' },
      { area: 'Menu', kind: 'improved', text: 'The menu follows the new outline: Design & Preconstruction is one section (with its own Manpower and Special Actions), Construction holds Project Management, Quality & Safety, Schedule, Manpower & Resource Management, Daily Reports and Special Actions, and Financial has Business, Project, Reimbursements, Resources and Affiliates. Consultant and subcontractor prequalifying share one entry.', where: 'Side menu' },
    ],
  },
  {
    id: '2026-10-06q',
    date: '2026-10-06',
    title: 'Hear when a timesheet is submitted',
    items: [
      { area: 'Timesheets', kind: 'new', text: 'When someone submits their weekly timesheet, administrators, HR and project coordinators — and the person’s supervisor — see it in the bell: “George Finau submitted a timesheet · Week of Oct 5 · 21 h”. Click it to open Manpower → Timesheets. It stays there until the week is approved or sent back, and a re-submitted week shows as new again.', where: 'Bell (top right)' },
    ],
  },
  {
    id: '2026-10-06p',
    date: '2026-10-06',
    title: 'Daily log: the whole crew, and a menu fix',
    items: [
      { area: 'Daily Report (field)', kind: 'improved', text: 'The superintendent’s daily log lists every worker assigned to the project in Manpower → Deployment — including people whose deployment starts later (marked “Deployment starts Oct 8”) and, on past days, people whose deployment has since ended. “+ Add worker” puts anyone else on the log (marked “Not deployed here”), so a whole day’s crew can always be submitted.', where: 'Daily Report (field)' },
      { area: 'Manpower', kind: 'fixed', text: 'The menus under People, Operations, Payroll, Employee Services and Setup open on top of the page again instead of behind the cards below them.', where: 'Manpower & Resources' },
      { area: 'Access', kind: 'fixed', text: 'Refreshing while an update was being installed could briefly show every page in the menu to someone whose role doesn’t include them (for example a superintendent). The menu now always follows your own role.', where: 'Side menu' },
    ],
  },
  {
    id: '2026-10-06o',
    date: '2026-10-06',
    title: 'Search the menu',
    items: [
      { area: 'Navigation', kind: 'new', text: 'There’s a search box at the top of the side menu. Type a few letters to narrow the menu to matching pages (“fin” shows the finance pages); press Enter to open the first one. The last line searches projects, people, leads and tasks for the same words, and Ctrl K still opens the full search from anywhere.', where: 'Side menu' },
    ],
  },
  {
    id: '2026-10-06n',
    date: '2026-10-06',
    title: 'Help & Support, answers first',
    items: [
      { area: 'Help', kind: 'improved', text: 'In the New look Help & Support opens on your common questions — filter them by category, search them, and click one to read the answer. Beside them: submit a ticket, the Finance guide, what’s new, search, the guides, and keyboard shortcuts. People who manage Help also see the ticket queue there and can change a ticket’s status or add and edit questions.', where: 'Admin → Help & Support' },
    ],
  },
  {
    id: '2026-10-06m',
    date: '2026-10-06',
    title: 'Settings, reorganised',
    items: [
      { area: 'Settings', kind: 'improved', text: 'In the New look Settings has three tabs. My account: your profile, a button to email yourself a password link, sign out, your notification choices and your Google Calendar, side by side. Workspace: branding, cost codes, CRM response times, calendars, Request Log statuses, the system notice and daily log backup. Integrations: Google Workspace and SMS.', where: 'Admin → Settings' },
      { area: 'Settings', kind: 'fixed', text: 'Settings no longer opens on a blank page — it starts on your notifications.', where: 'Admin → Settings' },
      { area: 'Settings', kind: 'fixed', text: 'Branding’s accent colour shows a real colour (#232321) again instead of the text “var(--forest)”.', where: 'Settings → Branding & letterhead' },
    ],
  },
  {
    id: '2026-10-06l',
    date: '2026-10-06',
    title: 'User Access & Roles on one page',
    items: [
      { area: 'Admin', kind: 'improved', text: 'In the New look, people and roles are side by side. People: filter by Internal / Client / Consultant, search, change someone’s role from the list, see when they were last active or that their invite is pending, and re-send the invite, edit or remove them with the icons. Roles: one column per role with a switch for every module (off → view → manage), a quick “all of this group” count per section, and the finance actions underneath. Changes collect until you press Save changes. Click a role’s name to rename or delete it; + Role adds one.', where: 'Admin → User Access & Roles' },
    ],
  },
  {
    id: '2026-10-06k',
    date: '2026-10-06',
    title: 'Task Board in the New look',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'In the New look the Task Board has light rounded cards: priority on top (High in yellow, Urgent in black), a round tick to mark a task done, the title, labels, then a footer with the due date (“Today” in yellow, “2d overdue” in black), subtask, checklist, comment and file counts, and who it’s assigned to. Columns get large headings with a count; dragging, reordering, renaming and adding tasks and sections work as before.', where: 'Tasks → Task Board' },
    ],
  },
  {
    id: '2026-10-06j',
    date: '2026-10-06',
    title: 'Your meetings on the Dashboard week',
    items: [
      { area: 'Dashboard', kind: 'new', text: 'The “This week” card on the Dashboard now shows your Google Calendar meetings for Monday to Sunday next to your tasks due, each with its time, earliest first. Click a meeting to open it in Google Calendar. If your calendar isn’t connected yet, the card offers a Connect Google Calendar button.', where: 'Dashboard → This week (New look)' },
    ],
  },
  {
    id: '2026-10-06i',
    date: '2026-10-06',
    title: 'Reimbursements page rebuilt around your expenses',
    items: [
      { area: 'Reimbursement', kind: 'improved', text: 'In the New look the Reimbursement page now follows how expenses actually move: four totals at the top (waiting for approval, approved and ready to bill, billed to clients, spent this month vs last), a status filter with counts, project filter and search, then every expense grouped by month with its amount, markup, receipt and status. Approve straight from the list; click an expense to open, edit or reject it. Spend by project and by category sits on the right, and expenses missing a receipt are called out.', where: 'Financial → Reimbursements' },
    ],
  },
  {
    id: '2026-10-06h',
    date: '2026-10-06',
    title: 'Projects board in the New look',
    items: [
      { area: 'Projects', kind: 'improved', text: 'In the New look the Projects board has light rounded cards instead of the dark banners: the project name in large type with its address underneath, the contract type and kind of work as small tags, the contract amount written in dollars (e.g. “2,413,262” shows as $2,413,262), a yellow progress bar, start and duration, and who it’s with. High-priority projects get a yellow tag. Drag and drop between CRM, Design, Construction and Closed works as before.', where: 'Projects' },
    ],
  },
  {
    id: '2026-10-06g',
    date: '2026-10-06',
    title: 'Dashboard shows your real numbers',
    items: [
      { area: 'Dashboard', kind: 'improved', text: 'In the New look every card on the Dashboard now comes from Origami: active projects, your open tasks, live leads, work done / invoiced / collected across contracts, client payments collected per month, and the share of contracts invoiced. The dark project card highlights the project with the most overdue invoices (or overdue tasks). The sample charts that used to sit below are hidden in the New look.', where: 'Dashboard (New look)' },
      { area: 'Dashboard', kind: 'improved', text: '“Needs attention” now lists your latest open tasks from both the Task Board and the Request Log, with overdue ones flagged. Click one to open it.', where: 'Dashboard → Needs attention' },
    ],
  },
  {
    id: '2026-10-06f',
    date: '2026-10-06',
    title: 'See who created a task',
    items: [
      { area: 'Tasks', kind: 'new', text: 'Every task now shows who created it and when (“Created by Sara R. · Oct 1”, plus “reassigned by …” when someone else handed it on) under its subject in the Request Log, under the assignee when a task is open, on the Task Board, and in My tasks. It comes from the task’s history, so tasks assigned before today show it too. A new request’s Originator is filled in with whoever created it.', where: 'Tasks → Request Log / Task Board · Dashboard → My tasks' },
    ],
  },
  {
    id: '2026-10-06e',
    date: '2026-10-06',
    title: 'Tasks have a Subject and a Description',
    items: [
      { area: 'Tasks', kind: 'improved', text: 'A new task now has a Subject (its name) and a separate Description. Before, the description’s first line doubled as the task’s name, so the name appeared twice. The subject can be edited at the top of an open task; older tasks keep showing their first line until a subject is typed.', where: 'Tasks → Request Log → + New Task' },
    ],
  },
  {
    id: '2026-10-06d',
    date: '2026-10-06',
    title: 'Projects by CRM, Design, Construction, Closed; people by level',
    items: [
      { area: 'Projects', kind: 'improved', text: 'The project board’s columns now read CRM, Design, Construction and Closed. CRM holds leads and won work that hasn’t started; Closed is what used to be Closeout.', where: 'Projects' },
      { area: 'People', kind: 'new', text: 'The internal team is split by level: Executive, Staff, Super, Foreman and Labor, each with its own filter. A level is suggested from the person’s role title (Principal → Executive, Superintendent → Super, Foreman, Laborer → Labor) and can be set by hand on their record.', where: 'People → filter chips · person form → Internal level' },
    ],
  },
  {
    id: '2026-10-06c',
    date: '2026-10-06',
    title: 'A new menu',
    items: [
      { area: 'Everywhere', kind: 'improved', text: 'The menu is reorganised into Main, My Stuff, Special Actions, CRM, Design, Preconstruction, Construction, Financial & Resource, Insight & Documents and Admin. Hover over an item to see what it is for.' },
      { area: 'Everywhere', kind: 'new', text: 'New entries: All Files (every project’s Drive files in one place, limited access), Special Actions → Task (opens the Request Log), and Schedule under Construction as well as Preconstruction. Modules still to be built (Meetings, Observations & FYI, Holding & Refer Out, Feedback, Warranty, GC and Subcontractor Prequalifying & RFP, Safety, Equipment, Deliveries, Daily Reports, Affiliates) show what they will do.' },
      { area: 'Admin', kind: 'improved', text: 'The new modules appear in User Access & Roles. Except where a menu entry reuses an existing page (Task, the second Schedule), roles see them only once an administrator ticks them.', where: 'Admin → User Access & Roles' },
    ],
  },
  {
    id: '2026-10-06b',
    date: '2026-10-06',
    title: 'New-look Dashboard, People and Reimbursement',
    items: [
      { area: 'Dashboard', kind: 'improved', text: 'In the New look the dashboard opens with a greeting, headline bars (budget used, time used, collected, overdue) and big numbers, then cards: a project that needs a look, monthly collections, a budget ring, what is closest to slipping, the lead funnel and team workload, and this week’s due dates.', where: 'Dashboard (New look)' },
      { area: 'People', kind: 'improved', text: 'People is now a clean list in the New look: search, filter chips with counts, tick boxes (ticked rows can be exported to a spreadsheet) and a Compliance chip when insurance or a licence needs attention.', where: 'People (New look)' },
      { area: 'Finance', kind: 'improved', text: 'Reimbursement is a month board in the New look: projects on the left, the month’s spend with a calendar in the middle, and the chosen expense with its receipts and Approve button on the right.', where: 'Reimbursement → Reimbursables (New look)' },
    ],
  },
  {
    id: '2026-10-06',
    date: '2026-10-06',
    title: 'Search everything from the top bar',
    items: [
      { area: 'Everywhere', kind: 'new', text: 'The search box in the top bar now works. Click it or press Ctrl+K (⌘K on a Mac), type a few letters, and jump straight to a project, lead, person, employee, task or page. It only shows what your role can open. Use ↑ ↓ and Enter to pick, Esc to close.', where: 'Top bar → Search' },
      { area: 'CRM', kind: 'fixed', text: 'Picking “Other” in a lead’s drop-downs (pronouns, lead source and the rest) is recognised again, so the box to say what the other thing is appears.', where: 'CRM & Leads → lead details' },
    ],
  },
  {
    id: '2026-10-05',
    date: '2026-10-05',
    title: 'A new look, and the classic one is a click away',
    items: [
      { area: 'Everywhere', kind: 'new', text: 'New look across the app: a warm cream background with a soft yellow glow, rounded cream cards, black pill buttons and one yellow highlight colour. The menu is a floating card and the page you are on is a black pill. Headings and numbers use a lighter, larger font, pages ease in, and dashboard figures count up.' },
      { area: 'Everywhere', kind: 'new', text: 'Prefer the original green look? Switch between the New and Classic looks with the round button next to the notifications bell. Your choice is remembered on that computer or phone.', where: 'Top bar → theme button (sun / leaf)' },
      { area: 'Everywhere', kind: 'improved', text: 'The New look now covers every page: cards lift softly off the cream background, small capital labels become calm sentence-case labels, buttons and chips are pills, the chosen tab is a black pill, inputs and drop-downs are rounded, and pop-ups blur what is behind them.' },
    ],
  },
  {
    id: '2026-09-28',
    date: '2026-09-28',
    title: 'A home screen made for the superintendent',
    items: [
      { area: 'Manpower', kind: 'new', text: 'Superintendents can request workers by trade from their dashboard, follow each request through approval and allocation, and fix and resend a rejected one. HR is emailed when a request is waiting for approval.', where: 'Dashboard → Workforce requests · Manpower → Workforce Requests' },
      { area: 'Manpower', kind: 'improved', text: 'The daily log is now a sheet inside the app: one row per employee deployed to that project. Click an hours button to put someone on the log, pick the cost code, task and team on the same row, fill down for everyone, and move with ↑ ↓ / Enter.', where: 'Daily Report (field)' },
      { area: 'Dashboard', kind: 'new', text: 'Superintendents get their own dashboard: today’s daily log, their tasks (overdue first), requests they’ve raised for others, their daily log history and their timesheets — no company figures or charts.', where: 'Dashboard (Site Superintendent role)' },
      { area: 'Tasks', kind: 'new', text: 'A superintendent’s Tasks page shows only their own tasks and the requests they’ve raised, with “+ New request” to ask the office or a team member for something. They can update their own tasks.', where: 'Tasks (Site Superintendent role)' },
      { area: 'Settings', kind: 'improved', text: 'The Site Superintendent role no longer includes the Projects page or the Plan & File Room; its menu is Dashboard, My Timesheet, Daily Report (field) and Tasks.', where: 'User Access & Roles → Site Superintendent' },
    ],
  },
  {
    id: '2026-09-27',
    date: '2026-09-27',
    title: 'Superintendents: a short menu and the daily log',
    items: [
      { area: 'Everywhere', kind: 'fixed', text: 'Staff who aren’t administrators saw every page and “Admin” under their name, whatever their role. Each login now sees only its role’s pages, with the right role name.' },
      { area: 'Manpower', kind: 'improved', text: 'On an employee whose designation is Superintendent, the Login card starts on the Site Superintendent role, and flags a login that has a different role with a one-click “Switch to Site Superintendent”.', where: 'Manpower → an employee → Login' },
      { area: 'Settings', kind: 'improved', text: 'The Site Superintendent role now shows just Dashboard, My Timesheet, Daily Report (field), Projects, Tasks and the Plan & File Room — the rest is hidden. Change it any time under User Access & Roles.', where: 'User Access & Roles → Site Superintendent' },
      { area: 'Manpower', kind: 'improved', text: 'The phone daily log shows in the menu only for superintendents — the Site Superintendent role or an employee whose designation is Superintendent. Everyone else sees and approves daily logs in Manpower.', where: 'Daily Report (field) · Manpower → Daily Log' },
    ],
  },
  {
    id: '2026-09-26',
    date: '2026-09-26',
    title: 'RFIs, one record per subcontractor, logins for clients and subs, spreadsheet import',
    items: [
      { area: 'Files', kind: 'new', text: 'Every file on a lead and on the project it becomes, in one numbered list — stage files, client uploads, and task files with the task number in front.', where: 'Lead → Files · Project → Files' },
      { area: 'Leads', kind: 'new', text: 'Welcome email for the client: a thank-you, a summary of what they told us, the documents we need, and a private upload link (no account, 30 days). Their uploads land in the lead’s Files.', where: 'Lead → Files → Send welcome email' },
      { area: 'Leads', kind: 'new', text: 'Files on every lead stage — site visit photos, surveys, the client’s plans — tagged with the stage they were added in.', where: 'Lead → Overview / Files' },
      { area: 'People', kind: 'new', text: 'Import people from a spreadsheet (CSV or Excel) with a template, a row-by-row preview, and matching to people already in the system.', where: 'People → Import from spreadsheet' },
      { area: 'People', kind: 'new', text: 'A subcontractor is one record: added in People or in Contractors it appears in both, and name, contact, licence, insurance and login stay the same everywhere.', where: 'People → Sub · Manpower → Contractors' },
      { area: 'People', kind: 'new', text: 'Anyone can be given a login from their People record — clients, consultants and subs (Subcontractor portal or project access). They get an email to set their own password.', where: 'People → a person → Login' },
      { area: 'Projects', kind: 'new', text: 'RFIs: numbered per project, emailed with a PDF, answered, closed — linked to the drawings in the File Room, and turned into a change order when there’s a cost.', where: 'RFIs · Project → Tasks & RFIs' },
      { area: 'Projects', kind: 'new', text: 'Subcontractors tab on every project: the companies on the job, their contacts, licence and insurance expiry, and their subcontracts.', where: 'Project → Subcontractors' },
      { area: 'Projects', kind: 'improved', text: 'Project layout: work at the top (Tasks & RFIs), money at the bottom; the Overview opens with open and overdue tasks and RFIs and ends with contract, billed and received.', where: 'Projects → a project' },
      { area: 'Change orders', kind: 'improved', text: 'Statuses now read Pending → Under client review → Approved / Rejected, and “Approve & send to client” emails the change order as a PDF for signature.', where: 'Project → Financial → Change orders' },
      { area: 'Tasks', kind: 'improved', text: '“Blocked” and “On hold” are one status, On hold; on a board with an On Hold column, the column and the status move together.', where: 'Project → Tasks & RFIs' },
      { area: 'Tasks', kind: 'new', text: 'Administrators can set the Request Log’s own statuses and choose which ones count as closed.', where: 'Settings → Request Log statuses' },
      { area: 'Manpower', kind: 'new', text: 'Payroll reports: taxes withheld and other deductions by employee or by pay run for any period, with CSV export.', where: 'Manpower → Payroll → Reports' },
      { area: 'Manpower', kind: 'new', text: 'Vacation and sick leave on each employee — balances side by side with their own “Record” — and a per-person yearly allowance.', where: 'Manpower → an employee → Overview' },
      { area: 'Manpower', kind: 'new', text: 'Picklists for departments, designations and skills & trades; new worker IDs carry the start year (W-2026-0012).', where: 'Manpower → Setup → Picklists' },
      { area: 'CRM', kind: 'fixed', text: 'Addresses on some leads (e.g. Qamaria Coffee, Joel Rodriguez) showed as missing or couldn’t be edited.' },
      { area: 'Projects', kind: 'fixed', text: 'The address on a project card is plain text again — clicking the card opens the project.' },
    ],
  },
  {
    id: '2026-09-25',
    date: '2026-09-25',
    title: 'Project hold, due-date reminders, maps and tap-to-call, autosave everywhere',
    items: [
      { area: 'Projects', kind: 'new', text: 'Put a project on hold with a reason and a follow-up date — the follow-up becomes a task for whoever picks it back up.', where: 'Project → Put on hold' },
      { area: 'Tasks', kind: 'improved', text: 'Due-date reminder emails: choose every morning, Mondays or off; tasks you collaborate on are included; each task links straight to it.', where: 'Settings → Notifications' },
      { area: 'Projects', kind: 'fixed', text: 'Construction projects no longer show on the Design board; construction phases (GC selection, CA, closeout) sit on the Construction side.' },
      { area: 'CRM', kind: 'new', text: 'Addresses open Google Maps and phone numbers dial on a phone; projects show the street address from the lead.' },
      { area: 'Manpower', kind: 'new', text: 'Each submitted daily log is emailed as a PDF and an Excel sheet as a backup.', where: 'Settings → Daily log backup' },
      { area: 'CRM', kind: 'improved', text: 'The proposal amount becomes the lead’s and the project’s contract amount — no retyping.' },
      { area: 'Everywhere', kind: 'new', text: 'A Save button and autosave (3 seconds after you stop typing) on tasks, leads, projects, people and Manpower.' },
      { area: 'People', kind: 'improved', text: 'People and Employees are one record, with the login managed on the employee record.' },
      { area: 'Manpower', kind: 'new', text: 'A daily log made for the superintendent’s phone on site.', where: 'Daily log (on a phone)' },
      { area: 'Tasks', kind: 'new', text: 'Collaborators on tasks, notes that collapse to two lines, and notes that turn into full tasks.' },
      { area: 'Everywhere', kind: 'new', text: 'A banner tells everyone when the system is about to update, and you stay signed in while it restarts.' },
    ],
  },
  {
    id: '2026-09-24',
    date: '2026-09-24',
    title: 'Project financials and the Manpower module',
    items: [
      { area: 'Finance', kind: 'new', text: 'Project financials: contract, schedule of values, invoices and payments; change orders, reimbursables and retention; job cost, profitability and reports.', where: 'Project → Financial' },
      { area: 'Finance', kind: 'new', text: 'Subcontractor portal: subs see their subcontracts, send invoices and follow payment.' },
      { area: 'Manpower', kind: 'new', text: 'Manpower & Resources: employees, deployment, timesheets, payroll, overtime, advances, leave, shifts, assets, housing and transport.', where: 'Manpower' },
      { area: 'Settings', kind: 'new', text: 'Company cost codes (CSI) and subcontractor trade classifications.', where: 'Settings → Cost Codes' },
    ],
  },
];

export const LATEST_RELEASE = RELEASES[0]?.id || '';
const SEEN_KEY = 'origami.releaseSeen';
export const releaseSeen = () => { try { return localStorage.getItem(SEEN_KEY) === LATEST_RELEASE; } catch { return true; } };
export const markReleaseSeen = () => { try { localStorage.setItem(SEEN_KEY, LATEST_RELEASE); window.dispatchEvent(new Event('origami:release-seen')); } catch { /* private window */ } };
