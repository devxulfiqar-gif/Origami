// Single source of truth for the sidebar navigation. The Admin role permission
// matrix and the access `can()` checks derive their module list from this, so
// nav and permissions never drift.

export interface NavItem {
  label: string;
  route: string;
  icon: string;
  badge?: string;
  note?: string;
  /** What the module is for, shown when hovering the menu item. */
  desc?: string;
  /** Where the page lives when that differs from the route (the route stays its permission key). */
  path?: string;
  /** Permission key when it differs from the route: a second menu entry for a module that already has one. */
  perm?: string;
  /** About the signed-in person themselves (their own timesheet): shown to every internal user, not a role permission. */
  personal?: boolean;
  /** Only for site superintendents -- not a role permission either. */
  superintendent?: boolean;
  /** Not in the menu (opened from another page) but still a module with its own permission. */
  hidden?: boolean;
  /** Dec 18 sync: reached from this page's tabs, so it isn't listed separately for whoever has that page. */
  under?: 'my-work';
  /** Dec 10: not built yet (a "Planned" page) -- only admins see it in the menu, as a roadmap. */
  planned?: boolean;
  /** A page that brings several modules together: shown to anyone who can see one of them (not a module itself). */
  anyOf?: string[];
}

export interface NavGroup {
  key: string;
  label: string;
  /** What the section as a whole covers, shown when hovering its heading. */
  hint?: string;
  /** Shown nested under another group (Oct 30 sync: Special Actions under Main). */
  parent?: string;
  /** For the back office only: hidden from site superintendents and outside accounts (Oct 30 sync). */
  backOffice?: boolean;
  items: NavItem[];
}

/** The permission key a menu item is checked against. */
export const permOf = (it: Pick<NavItem, 'route' | 'perm'>) => it.perm || it.route;

export const NAV_GROUPS: NavGroup[] = [
  { key: 'main', label: 'Main', items: [
    { label: 'Dashboard', route: 'dashboard', icon: 'dash' },
    { label: 'My Work', route: 'my-work', icon: 'check', personal: true, desc: 'Everything waiting on you (approve, answer, do, review), plus your calendar, timesheets and mail' },
    { label: 'Projects', route: 'projects', icon: 'folder', desc: 'All project cards: CRM, design, construction and closed' },
    { label: 'People', route: 'people', icon: 'people', desc: 'Internal executive, internal staff, clients, consultants, subs, authorities and vendors' },
    { label: 'All Files', route: 'allfiles', icon: 'files', desc: 'Every file in the business Google Drive. Limited access' },
  ] },
  { key: 'actions', label: 'Special Actions', parent: 'main', hint: 'Everything that needs action: meetings, FOR RECORD (observations, FYI, decisions), RFI, tasks, change orders and approvals', items: [
    { label: 'My Calendar', route: 'my-calendar', icon: 'cal', under: 'my-work', desc: 'Your calendar: meetings, due dates and Google Calendar' },
    { label: 'My Timesheets', route: 'my-timesheet', icon: 'clip', personal: true, under: 'my-work', desc: 'Your own hours, week by week' },
    { label: 'My Mail', route: 'mail', icon: 'q', personal: true, under: 'my-work', desc: 'Your own Gmail: read, reply and link mail to leads, projects and tasks' },
    { label: 'Meetings', route: 'meetings', icon: 'cal', desc: 'Manage, track and create meetings; generate the actions below from them' },
    { label: 'FOR RECORD', route: 'observations', icon: 'q', desc: 'Observations, FYIs and decisions on record; link them to tasks and change orders' },
    { label: 'RFI', route: 'rfis', icon: 'q', desc: 'Manage, track and create RFIs' },
    { label: 'Task', route: 'tasks', icon: 'check', desc: 'The task board and the Special Actions Log: manage, track and create tasks' },
    { label: 'Change Orders', route: 'changeorders', icon: 'swap', desc: 'Manage, track and create change orders' },
    // Seen by whoever sees change orders (same permission).
    { label: 'Contracts', route: 'contracts', perm: 'changeorders', icon: 'clip', desc: 'GC, owner, sub and consultant contracts and change orders, signed in ODIN' },
    { label: 'Approvals', route: 'approvals', icon: 'check', personal: true, desc: 'Contracts and change orders waiting for approval (and everything else waiting on a decision)' },
  ] },
  { key: 'crm', label: 'CRM', items: [
    { label: 'CRM & Leads', route: 'pipeline', icon: 'chart', desc: 'Lead and referral intake to initial contract' },
    { label: 'Holding & Refer Out', route: 'crm_holding', icon: 'swap', desc: 'Leads that are not active, and leads referred out' },
    { label: 'Feedback', route: 'feedback', planned: true, icon: 'q', desc: 'Feedback from lead and referral intake to initial contract' },
    { label: 'Warranty', route: 'warranty', planned: true, icon: 'shielda', desc: 'Construction, equipment and material warranties, and any required warranty work' },
  ] },
  { key: 'design', label: 'Design', items: [
    { label: 'Consultant Prequalifying & RFP', route: 'prequal', path: 'consultant_prequal', icon: 'shieldc', desc: 'Consultants: who is coming due for licences and insurance, RFPs sent and answered' },
    { label: 'Design', route: 'design', icon: 'pen', note: 'Board', desc: 'Design work, board view' },
  ] },
  { key: 'precon', label: 'Preconstruction', backOffice: true, items: [
    { label: 'Estimating', route: 'estimating', icon: 'calc', desc: 'Estimating tools for design and/or build work that needs estimating' },
    { label: 'Selections & Specifications', route: 'selections', planned: true, icon: 'list', desc: 'Our library, and one place to make selections, manage orders and track orders' },
    { label: 'Schedule', route: 'schedule', icon: 'cal', desc: 'All projects and their timelines' },
    { label: 'GC & Sub Prequalify & RFP', route: 'sub_prequal', icon: 'shieldc', desc: 'General contractors and subcontractors: prequalification and RFPs' },
  ] },
  { key: 'construction', label: 'Construction', items: [
    { label: 'Project Management', route: 'pm', icon: 'clip', note: 'Board', desc: 'Construction work, board view' },
    { label: 'QA/QC & Safety', route: 'quality', icon: 'shielda', desc: 'Quality and safety in one place: inspections and checklists, toolbox meetings, incident reports' },
    { label: 'Safety', route: 'safety', icon: 'shielda', hidden: true, desc: 'Safety inspections and checklists, toolbox meetings, incident reports' },
    { label: 'Schedule', route: 'schedule_con', perm: 'schedule', icon: 'cal', desc: 'All projects and their timelines' },
    { label: 'Equipment Management', route: 'equipment', icon: 'crew', hidden: true, desc: 'Equipment across projects: where it is, rentals, maintenance and cost' },
    { label: 'Procurement Management', route: 'procurement', icon: 'receipt', hidden: true, desc: 'Purchasing and deliveries for build: orders, lead times and receiving' },
    { label: 'Daily Report (field)', route: 'daily-log', icon: 'clip', superintendent: true, desc: 'Fill in today’s Daily Report for your site' },
    { label: 'Daily Reports', route: 'daily_reports', icon: 'clip', desc: 'Every site’s daily report, and the weekly report' },
    { label: 'Manpower & Resource (Build)', route: 'manpower_build', perm: 'manpower_con', icon: 'crew', desc: 'RFPs for several projects for build, equipment, timesheets for build, labor and resource projection, deliveries and daily reports' },
    { label: 'Progress Photos', route: 'progress_photos', icon: 'files', desc: 'Site progress photos by project and date' },
    { label: 'Plan & File Room', route: 'planroom', icon: 'files', desc: 'File management, tracking the latest files, and sending and managing RFPs' },
  ] },
  { key: 'financial', label: 'Financial & Resource', items: [
    { label: 'Business', route: 'fin_business', icon: 'bank', desc: 'Rolls up all projects, design and build' },
    { label: 'Project Invoicing', route: 'fin_project', icon: 'dollar', desc: 'Payables and receivables, including reimbursables and change orders: client, internal staff, subcontractors, consultants, vendors' },
    { label: 'Resource Enterprise Management', route: 'resources', icon: 'crew', anyOf: ['procurement', 'equipment', 'manpower_con'], desc: 'Procurement, equipment and manpower in one place' },
    { label: 'Manpower & Resource Management', route: 'manpower_con', icon: 'crew', hidden: true, desc: 'Plan and run the week(s) for subs, labor and admin, and manage timesheets' },
    { label: 'Accounting', route: 'accounting', planned: true, icon: 'calc', desc: 'For the accountant and bookkeeper' },
    { label: 'Affiliates', route: 'affiliates', planned: true, icon: 'people', desc: 'Affiliates and their rates, contracted projects, and amounts due, paid and overdue' },
    // Opened from Project Invoicing and Approvals / from Manpower; kept as their own permissions.
    { label: 'Reimbursements', route: 'reimbursement', icon: 'receipt', hidden: true },
    { label: 'Resources', route: 'fin_resources', icon: 'crew', hidden: true, desc: 'Resource costs, rate cards and utilization' },
  ] },
  { key: 'insight', label: 'Insight & Documents', items: [
    { label: 'Reports & Analytics', route: 'reports', planned: true, icon: 'chart' },
    { label: 'Document & Template Library', route: 'library', icon: 'book' },
  ] },
  { key: 'admin', label: 'Admin', items: [
    { label: 'User Access & Roles', route: 'users', icon: 'key', desc: 'Users, roles, and notification type and frequency preferences' },
    { label: 'Settings', route: 'settings', icon: 'key' },
    { label: 'Help & Support', route: 'help', icon: 'life' },
  ] },
];

export interface ModuleRef {
  key: string;   // = route
  label: string;
  group: string; // nav group label
}

// Flat, ordered list of every module (used by the role permission matrix).
// A second entry for a module (perm set) shares that module's permission, so it is not listed again.
export const MODULES: ModuleRef[] = NAV_GROUPS.flatMap((g) =>
  g.items.filter((it) => !it.personal && !it.superintendent && !it.perm && !it.anyOf).map((it) => ({ key: it.route, label: it.label, group: g.label })),
);

/** Route -> permission key, for the route guard. */
export const PERM_BY_ROUTE: Record<string, string> = {
  ...Object.fromEntries(NAV_GROUPS.flatMap((g) => g.items.filter((it) => !it.anyOf).map((it) => [it.route, permOf(it)]))),
  // Pages without their own menu entry: the Special Actions Log opens inside Tasks; the phase lists of special actions.
  requests: 'tasks',
  // Dec 10: the staff page moved off /prequal, which is the subs' public form.
  consultant_prequal: 'prequal',
  actions_design: 'design',
  actions_con: 'pm',
};

/** Routes every internal user may open regardless of role. */
export const PERSONAL_ROUTES = new Set(NAV_GROUPS.flatMap((g) => g.items.filter((it) => it.personal).map((it) => it.route)));

/** Pages that bring modules together: route -> the modules any one of which opens it. */
export const ANY_OF_BY_ROUTE: Record<string, string[]> = Object.fromEntries(NAV_GROUPS.flatMap((g) => g.items.filter((it) => it.anyOf).map((it) => [it.route, it.anyOf!])));
