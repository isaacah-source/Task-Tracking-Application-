# FSI Projects

A project and task tracker for the Frontier Security Institute. Staff sign in with their FSI
Microsoft 365 account, and the app keeps its data in SharePoint lists on the
**FSI Task Tracker** site, next to the Relationship Tracker. There is no separate server,
database, or password.

Try it without signing in: open the app with `?demo` at the end of the address. Demo mode
loads sample departments, people, and projects. Nothing is saved.

## What it does

- **Lines of effort** sit above projects: large, enduring bodies of work with no end date.
  Each belongs to a department and can have a lead and a description. Every project sits
  under one. Admins, a department's owner, and its Department Task Lead add and edit that
  department's lines of effort; one that no project uses can be deleted, otherwise mark it
  inactive. The **Lines of effort** page lists them by department with their projects.
- **Projects** belong to one department (Comms, Research, Ops with its Resourcing
  sub-department, Leadership) and carry an owner, one or more output types, operational
  details, dates, a planned budget, and actual spend. Milestones live in the project's tasks;
  the project list shows the next open one.
- **Tasks, events, and milestones** sit inside projects. Each has an owner, dates, an effort
  estimate in hours and minutes (in 15-minute steps), and an estimated cost.
- **New task from My work.** The **New task** button on My work adds a task without opening
  a project first: pick the project (one of yours is chosen to start), and you are the owner
  unless you change it. Handy on a phone.
- **Subtasks.** Open a task and add subtasks under it by name, with an owner and due date if
  you want. Tick one off right there, or open it to change anything else. Subtasks are tasks
  in their own right: they show on the Task list, My work, the timeline, and workload, and
  they can wait on other tasks. They stay in their parent's project, go one level deep, and
  are deleted with their parent. The project's Tasks tab lists them under their parent.
- **Task order.** A task can wait on other tasks, in any project. Instead of its own start
  date, a waiting task starts the day after the work it waits on is done (or due, while that
  work is still open), and you give it **Days to complete**, which sets its due date. When the
  earlier work moves or is marked done, every task waiting on it moves with it, and the
  History tab notes why. Typing a new due date on a waiting task changes its days to complete.
  Events keep their set date; the app will not let the work before an event run past it. Tasks
  already under way keep their dates. Waiting tasks show as **Blocked** everywhere.
- **Complete button.** Every open task has a **Complete** button wherever it is listed: My
  work, the Task list, a project's Tasks tab, the task window, Workload, meeting notes, and
  the Meeting display. One click marks it done, with the same rules as changing its status:
  it is greyed out while the task waits on unfinished work, it can trigger a stage handoff,
  and work waiting on the task moves to start the next day. Only people who can change the
  project see it. To undo, open the task and set its status back. Projects have a **Complete
  project** button on the Projects list and the project page; if tasks are still open it asks
  first, and they stay open.
- **Completed page.** Finished work leaves the active lists for the Completed page: completed
  tasks, completed projects, and cancelled tasks (listed separately with the reason). Search,
  filter by department and by when it finished, and reopen anything.
- **Cancelling a task.** The task window's **Cancel task** button asks why, and the reason is
  required. Open subtasks are cancelled with it, work waiting on it is no longer held up, and
  the reason is kept in History and on the Completed page. Cancelled work stays off the
  calendar and the Meeting display. Projects are completed, not cancelled.
- **High priority.** Tick High priority on a task. Open high-priority tasks get their own table
  at the top of the Task list (whatever the time period) and their own card at the top of My
  work, both in due-date order, and a red flag on the project's Tasks tab.
- **Idea Parking Lot.** A sidebar page for ideas for possible projects or work. Type one line
  and press Enter; More adds details, a kind, a department and which month's review should see
  it. Ideas are grouped by review month (anything not yet reviewed moves up to this month).
  Set each to Discuss at review, Adopted or Not now, or start a project from it. Anyone who can
  make changes can edit ideas; the person who added one, or an admin, can delete it.
- **Undo last action.** The button at the bottom of the side panel (under More on phones)
  reverses the last change you made in this browser tab, and names it first: for example
  "Mark task "Draft sections 4-6" done". It also reverses what the app did along with it, such as
  moving the tasks that waited on it. Click again to step further back (up to 20). It leaves
  alone any field someone else has changed since, and says so. History keeps both the change
  and the undo. Deletions can't be undone this way (each asks first, and the admin deletion
  log keeps a copy), and neither can meeting notes, which save as you type. Undo is per tab:
  reloading the page clears it.
- **Wide tables.** When a table is wider than the screen, its sideways scrollbar stays pinned to
  the bottom of the screen until you reach the end of the table.
- **Date changes need a reason.** Changing a project or task start or due date asks why. The
  reason, the old and new dates, and the person's name and email go into the History tab
  and the audit log for good.
- **Budget log.** Every change to planned budget or actual spend lands in the budget log
  with a note. Open tasks' estimated costs count as committed spend.
- **Timeline and calendar.** Each project has a Gantt chart with dependency arrows. The
  Calendar shows the whole org, or one department or sub-department. A busy day shows four
  items and "+N more"; click it to open that day, or use Expand all days.
- **Task list** for daily meetings and monthly, quarterly, and yearly reviews. Click any column
  to sort. Overdue work and work due within a week carry a flag and always appear.
- **Meeting display.** Choose what a meeting sees, then show it full screen: one department
  (sub-departments included), chosen projects, chosen people, or the whole organization;
  open work, done work, or both; tasks, events, and milestones; any time, overdue only, the
  next 7 or 30 days, this month or quarter, or dates you pick. Group by project, person, or
  department, and show a summary, a timeline (Gantt) per group, and a task list. Presets
  cover a department meeting, a whole-org meeting, and a weekly check-in. The choices live in
  the page address, so a display can be bookmarked. Print works too.
- **Teams transcription.** On a meeting display, **Transcribe with Teams** creates a Teams
  meeting set to record and transcribe automatically, or turns that on for a meeting already on
  your calendar (paste its join link; you must be the organizer). It also starts a meeting note.
  After the meeting, open that note and click **Get transcript**. See "Teams transcription" below.
- **Meeting notes mode.** Take notes and assign work during a meeting. While you fill in an
  assignment, the app checks it against existing commitments: other deadlines and events
  for that person, their hours against capacity, the project budget, and task order. When
  someone is over capacity, it suggests colleagues with room. Notes are filed by department. The page lists meetings from the last 5 days that have notes (typed or
  transcribed) and your meetings in the next 5 days set up for Teams transcription; **Past meetings** lists every older note you can see,
  with search across notes and transcripts.
  Admins read every note; everyone else reads their own department's notes (with its
  sub-departments, and departments they own or lead) plus notes from meetings they were in.
- **Handoffs.** Give a project ordered stages, each with its own owner and department.
  Completing a stage hands the project to the next owner. For example, when Research
  completes, Comms takes over for rollout. Each stage can have a **handoff date** and a
  **handoff milestone**: choose an existing task from a list grouped by project (this
  project first; any project works). When that task is marked done, the handoff happens on
  its own and the stage's note records why.
- **People and events.** Invite FSI colleagues to projects and to events inside them. Invited
  people see the invitation on their My work page.
- **Org chart.** Who reports to whom, from each person's "Reports to" (set by admins). Anyone
  without one appears under their department's owner. Filter to one department.
- **Deletion log.** Every deletion is recorded with who and when before anything is removed,
  in a SharePoint list only admins can read (see *Deletion log*).
- **Workload** (admins only). A live card per person: open tasks, booked hours for the next 7 days and 4
  weeks against capacity, overdue and blocked counts, and upcoming deadlines.
- **Relationships.** Link projects to external contacts and organizations from the
  Relationship Tracker, grouped as Government, Industry, and Research Partners, and Media.
  Sync pulls name and organization changes from the tracker and sends project involvement
  back.
- **Planning and Ask.** The Planning page builds daily, weekly, monthly, and yearly plans from
  FSI's own history. The Ask page answers plain-English questions about the data. Both run
  through Claude once an admin connects it (see *Connecting Claude*). Until then, Planning
  uses built-in rules over the same history, and Ask shows what data Claude will read.

## Roles

| Role | Can do |
|------|--------|
| Admin | Everything: departments, sub-departments, output types, people, deleting anything, and the deletion log |
| Department Task Lead | Keeps the data for their assigned departments (and sub-departments): adds, edits, and deletes there. Reports to the department owner |
| Staff | Adds projects and tasks; edits projects they own or have joined. Cannot delete |
| Viewer | Read-only |

**Department owners** (set on Admin, Departments) are the senior person in each department.
They can edit every project in their department and its sub-departments, but deleting is
for admins and Department Task Leads only. Anyone signed in but missing from the People list
gets read-only access until an admin adds them.

"Deleting" covers projects, tasks, task links, people on projects and events, project links,
handoff stages, and relationship links. People are never deleted: an admin marks them
inactive instead.

## Where the data lives

Setup creates these lists on the SharePoint site. People can open them in SharePoint, but
should not rename the lists or their columns.

| List | Holds |
|------|-------|
| FSI Departments | Departments and sub-departments, with owners |
| FSI People | Staff, role, department, weekly capacity |
| FSI Output Types | The editable list of output types |
| FSI Lines of Effort | Lines of effort, by department |
| FSI Projects | Projects |
| FSI Tasks | Tasks, events, and milestones |
| FSI Task Dependencies | Which task waits on which |
| FSI Project People | Invitations and membership for projects and events |
| FSI Project Links | Projects linked to other projects |
| FSI Project Stages | Handoff stages |
| FSI Project Relationships | Links to Relationship Tracker contacts and organizations |
| FSI Budget Log | Every budget and spend change |
| FSI Audit Log | Every change, with reasons for date changes |
| FSI Meeting Notes | Meeting notes |
| FSI Ideas | The Idea Parking Lot (added with Update SharePoint lists; the app runs without it until then) |
| FSI Deletion Log | Every deletion: what, who, when, and a copy of the deleted records. Admins only |

Dates are stored as plain text (`2026-11-03`) so a deadline never shifts with time zones.
Lists and items belong to the **site**, not to a folder. The Teams folder link for this app
points at the site's document library; the app uses the site address
`https://frontiersecurityinstitute11.sharepoint.com/sites/FSITaskTrackerApp`.

## Deletion log

Before the app deletes anything, it writes an entry to the **FSI Deletion Log** list: what was
deleted, the person's name and Microsoft email, the time, and a copy of the deleted records
(so an admin can restore them by hand). If the entry cannot be written, nothing is deleted.
Deletions do not appear in the project History tab, which everyone can see.

In the app, only admins see the log (Admin, Deletion log). To keep it admin-only in
SharePoint itself, a site owner turns on item-level permissions once:

1. Open the FSI Task Tracker site, then **Site contents**, then **FSI Deletion Log**.
2. Click the gear icon, then **List settings**, then **Advanced settings**.
3. Under **Item-level Permissions**, set **Read access** to *Read items that were created by
   the user* and **Create and Edit access** to *Create items and edit items that were created
   by the user*. Click **OK**.

After that, someone who deletes can add log entries but sees only their own. Site owners see
every entry.

Two things to know:

- **App admins need to be SharePoint site owners** to read every entry. The app's Admin role
  does not change SharePoint permissions.
- **Members with "Edit" permission can change list settings**, including this one, and could
  edit their own entries directly in SharePoint. List version history keeps the original
  either way. For a stricter setup, change the site's Members group to the **Contribute**
  permission level (Site settings, Site permissions), which can add and edit items but not
  change list settings.

**Upgrading a site set up before this version:** the first admin to open the app sees **Set up
site** again. Clicking it adds the new list and the new People columns (Reports to, lead
departments). Nothing existing is changed.

**Adding Lines of Effort to a site set up earlier:** the new FSI Lines of Effort list makes the
app show **Set up site** to the first admin who opens it; until then other people see a
message to wait for an admin. Setup adds the list and the projects' Line Of Effort column and
changes nothing else. Then add the lines of effort and choose one on each project (the
Lines of effort page links to the projects that still need one).

**New columns on existing lists** (for example the Teams columns on FSI Meeting Notes, the
handoff date and milestone on FSI Project Stages, the Parent Task, Duration Days, High Priority
and Cancel Reason columns on FSI Tasks, or the new FSI Ideas list): an admin
opens **Admin**, **Connections**. When a list is missing columns, a yellow box lists them with
an **Update SharePoint lists** button. Updating adds the columns and keeps all data.

## One-time setup

You need someone who can register apps in FSI's Microsoft 365 tenant. No Azure subscription is
required.

### 1. Register the app in Microsoft Entra ID

1. Open the Microsoft Entra admin center (entra.microsoft.com), then **App registrations**,
   then **New registration**.
2. Name: `FSI Projects`. Supported account types: **Accounts in this organizational directory
   only**.
3. Redirect URI: platform **Single-page application (SPA)**, address
   `https://isaacah-source.github.io/Task-Tracking-Application-/` (keep the trailing slash).
   Add `http://localhost:5176/` as a second SPA redirect URI for testing on a laptop.
4. Under **API permissions**, add Microsoft Graph **delegated** permissions `User.Read`,
   `Sites.ReadWrite.All`, and `Sites.Manage.All`, then click **Grant admin consent**.
   `Sites.Manage.All` lets an admin create the lists during setup. Everyday use needs only
   `Sites.ReadWrite.All`.
5. From **Overview**, copy the **Application (client) ID** and **Directory (tenant) ID**.

The app acts as the signed-in person. It reaches only what that person can open in
SharePoint.

### 2. Publish with GitHub Pages

1. In this repository, open **Settings**, **Pages**, and set **Source** to **GitHub Actions**.
2. Open **Settings**, **Secrets and variables**, **Actions**, **Variables**, and add:

   | Variable | Value |
   |----------|-------|
   | `FSI_TENANT_ID` | Directory (tenant) ID from step 1 |
   | `FSI_CLIENT_ID` | Application (client) ID from step 1 |
   | `FSI_SITE_URL` | `https://frontiersecurityinstitute11.sharepoint.com/sites/FSITaskTrackerApp` |
   | `FSI_SETUP_ADMINS` | Optional: comma-separated emails allowed to run first-time setup |

3. Push to `main`, or run **Deploy to GitHub Pages** from the **Actions** tab.

None of these values is a secret. Microsoft only lets a person in after sign-in, and only
shows them the site if they belong to it.

### 3. Set up and invite people

1. Open the app and sign in. Click **Set up site**. Microsoft may ask you to approve the
   permission to create lists. Setup creates the lists, adds the four standard departments
   and five output types, and makes you the first admin.
2. Make sure staff are members of the FSI Task Tracker site (or its Team). Members can edit;
   visitors can only read.
3. On **Admin, People and roles**, add each person with their Microsoft email, role,
   department, and weekly hours. On **Admin, Departments**, set each department's owner and
   add Resourcing under Ops.

## Connecting Claude

The Planning and Ask pages use Claude. A website cannot hold a credential safely, so a small
Azure Function, the **Claude relay** (`tools/claude-relay`), talks to Claude for the app. The
app sends each request there with the person's Microsoft sign-in. The relay checks that the
sign-in belongs to FSI and to this app, then asks Claude (`claude-opus-5-5`) and sends the
answer back. Anyone not signed in to FSI Projects is turned away.

The relay signs in to Claude with **workload identity federation**: the Function App's Azure
managed identity gets a short-lived Microsoft token, and Anthropic swaps it for a short-lived
Claude token under a federation rule. No API key or other secret is stored anywhere. (An
`ANTHROPIC_API_KEY` app setting also works, in place of the federation settings.)

One-time setup:

1. **Function App.** In the Azure portal, create a Function App: Consumption plan, Node.js 22,
   Windows. On the new app, open Settings > Identity, turn System assigned On, and copy its
   Object (principal) ID.
2. **Audience app registration.** In Microsoft Entra ID > App registrations, register a
   single-tenant app named "FSI Claude API audience". Under Expose an API, set the
   Application ID URI to `api://<its Application (client) ID>`. In its Manifest, set
   `requestedAccessTokenVersion` to `2` and save.
3. **Claude Console.** Under Settings > Billing, add billing and a spend limit. Then open
   the Workload identity page, click Connect workload, and choose Microsoft Entra ID:
   - Tenant ID: the FSI Directory (tenant) ID. Token issuer: **v2.0 (login.microsoftonline.com)**.
   - Audience: the audience app's Application (client) ID.
   - Match `oid` to the managed identity's Object ID from step 1 (and `tid` to the tenant ID).
   - Service account name `fsi-projects-relay`, scope `workspace:developer`, Default workspace.
   - On the Issuers tab, set the issuer's maximum JWT lifetime to 86400 seconds (managed
     identity tokens last up to a day).
   - Note the rule ID (`fdrl_...`), the service account ID (`svac_...`), and the
     organization ID (Settings > Organization).
4. **Function App settings** (Settings > Environment variables), then Apply:
   `FSI_TENANT_ID`, `FSI_CLIENT_ID` (the same values as the GitHub variables),
   `ANTHROPIC_FEDERATION_RULE_ID`, `ANTHROPIC_ORGANIZATION_ID`, `ANTHROPIC_SERVICE_ACCOUNT_ID`,
   and `ANTHROPIC_IDENTITY_AUDIENCE` (`api://<audience app ID>`). Then API > CORS: add
   `https://isaacah-source.github.io`. Then Settings > Configuration > General settings: turn
   on SCM Basic Auth Publishing Credentials. Then on Overview, note the Default domain and
   click Download publish profile.
5. **GitHub** (Settings > Secrets and variables > Actions): secret
   `AZURE_CLAUDE_PUBLISH_PROFILE` (the publish profile's contents); variables
   `FSI_CLAUDE_FUNCTION_APP` (the Function App's name) and `FSI_CLAUDE_RELAY_URL`
   (`https://<default domain>/api/claude`).
6. **Deploy.** Actions > "Deploy Claude relay to Azure" > Run workflow. Then Actions > "Deploy
   to GitHub Pages" > Run workflow, so the app picks up the relay's address.
7. **Check.** Admin > Connections shows Claude as Connected; ask a question on Ask about the
   data. If Claude refuses the relay's sign-in, the Workload identity page's authentication
   history in the Claude Console says why.

The relay redeploys on its own when `tools/claude-relay` changes on main. It logs who asked
and how many tokens each request used (Function App > Monitor). If Claude declines a request
on safety grounds, the relay lets the API retry on Anthropic's recommended fallback model.

`buildHistory()` in `src/integrations/ai/history.ts` assembles the structured history Claude
reads: each project's tasks, date changes and their reasons, budget changes, stage handoffs,
and per-output-type averages for duration, slip, and budget variance.

## Relationship Tracker

This app connects to the Relationship Tracker through the tracker's own Excel workbook, the
same file the Relationship Tracker app reads. It acts as the signed-in person, so it reaches
the workbook only if that person can open it.

- **Contacts and organizations** come from the workbook's **Master** tab. Columns are found by
  header (Unique ID, Name, Organization, Relationship Type, Title, Email), so the tracker can
  add or move columns. Organizations come from the contacts' Organization column.
- **Project involvement** goes to an **FSI Projects** tab that this app creates and keeps up
  to date: contact, project, status, owner, role on the project, whether the link is still
  active, and a link to the project. Linking or unlinking a contact sends the change right
  away. **Sync with tracker** also refreshes names and organizations and sends anything that
  could not be sent earlier. The Relationship Tracker app reads this tab to list each contact's
  FSI projects.
- `groupForType()` maps the tracker's relationship types (Policy/NatSec/Gov, Congress, AI Labs,
  Media, ...) onto this app's four groups. For other types, the person linking chooses.

To connect it:

1. In the Entra app registration (**API permissions**), add the Microsoft Graph delegated
   permission `Files.ReadWrite.All` and click **Grant admin consent**. This is the same
   permission the Relationship Tracker app uses.
2. In this repository, open **Settings**, **Secrets and variables**, **Actions**, **Variables**,
   and add `FSI_TRACKER_FOLDER_URL`: the sharing link to the folder holding the tracker
   workbook. Copy it from the Relationship Tracker repository's `TRACKER_FOLDER_URL` variable
   so both apps use the same file. If the folder holds more than one workbook, also add
   `FSI_TRACKER_WORKBOOK` with the file name.
3. Run **Deploy to GitHub Pages** (Actions tab), or push to `main`.

Staff need the tracker folder shared with them: view access to link contacts' names, edit
access for this app to write the FSI Projects tab. Without the folder link, the Relationships
tab says the tracker is not connected. Demo mode always uses sample contacts
(`MockRelationshipTracker`).

## Teams transcription

A web app cannot switch transcription on in a Teams call that is already running. Instead, the
app sets the meeting itself to **record and transcribe automatically** (the same switch as the
Teams meeting option), and after the meeting reads the transcript Teams made.

1. On a meeting display, click **Transcribe with Teams** and either:
   - **Create Teams meeting**: a new meeting named after the display, owned by you; or
   - **Turn on transcription** for a meeting you already scheduled in Outlook: paste its join
     link. Only the meeting's organizer can do this.
2. Open the meeting in Teams from the dialog and share the display screen. Recording and
   transcription start when the meeting starts.
   Or, on **Meeting notes**, click **Show my Teams meetings** under "Select Upcoming Meetings to Transcribe",
   tick the meetings you organize that should be transcribed, choose the department, and click
   **Transcribe and take notes**. Each one gets a meeting note.
3. After the meeting ends, open the meeting note (the dialog links to it, or **Meeting notes**)
   and click **Get transcript**. Teams usually needs a few minutes after the meeting ends.
   Only the organizer can fetch it. The transcript is saved on the meeting note, separate from
   the typed notes. Opening **Meeting notes** also fetches, quietly, any ready transcripts for
   Teams meetings you set up whose day has come.

To connect it:

1. In the Entra app registration (**API permissions**), add the Microsoft Graph delegated
   permissions `OnlineMeetings.ReadWrite`, `OnlineMeetingTranscript.Read.All`, and
   `Calendars.Read` (for the calendar list), then click **Grant admin consent**.
2. In the Teams admin center, the meeting policy for the people running meetings must allow
   **Transcription** and **Recording**.
3. In the Teams admin center, under **Meetings**, **Meeting settings**, turn on **Transcript
   API access** (Microsoft Graph access) and **Include speaker attribution**. Without it, Teams
   answers "Graph API access to transcripts is disabled for this tenant."
4. An admin clicks **Update SharePoint lists** on Admin, Connections, to add the new FSI
   Meeting Notes columns (Department, Teams Meeting, Teams Join Url, Transcript).

**Who can read meeting notes** is enforced by the app. The notes still sit in the FSI Meeting
Notes list, which every site member can open directly in SharePoint. To make the department
rule hold there too, the list needs item-level permissions per department.

Recordings and transcripts stay in Teams and the organizer's OneDrive under Microsoft 365's
normal retention. The app keeps a text copy on the meeting note. Long transcripts are cut at
60,000 characters, the most a SharePoint long text column holds; the full version stays in
Teams. Demo mode uses a sample transcript (`MockTeamsTranscription`).

## Weekly backup to your computer

`tools/backup/` holds two PowerShell scripts for Windows that copy the app's data to your
computer once a week:

- `Backup-FSIData.ps1` signs in as you, reads every "FSI ..." list on the FSI Task Tracker
  site and the Relationship Tracker workbook, and saves them in a dated .zip in
  `Documents\FSI Backups`. Each list is saved as JSON (every field, for restoring) and CSV
  (opens in Excel). It keeps the newest 12 backups and logs each run to `backup.log`. It only
  reads; nothing in SharePoint changes. Run it as an admin so the admin-only deletion log is
  included.
- `Register-WeeklyBackup.ps1` installs the Microsoft Graph sign-in module for your account if
  needed, runs a first backup (you sign in, and the first time approve read access for
  "Microsoft Graph Command Line Tools"), then adds a Task Scheduler task that runs the backup
  every Monday at 9:00. A missed week runs the next time the computer is on.

To set it up, download both files into one folder, then in that folder run:

```powershell
Get-ChildItem *.ps1 | Unblock-File
powershell -ExecutionPolicy Bypass -File .\Register-WeeklyBackup.ps1
```

Change the schedule with `-Day Friday -Time "4:30pm"`, the folder with `-BackupFolder`, and
how many to keep with `-Keep`. To stop: `Unregister-ScheduledTask -TaskName "FSI Projects weekly backup"`.

The task runs while you are signed in to Windows. If the saved Microsoft sign-in has expired,
a sign-in window appears and the backup continues once you sign in.

## Phone app

The app installs on a phone's home screen and opens full screen like any other app. There is
nothing to download from an app store, and updates arrive on their own the next time it opens.

**iPhone:** open the app link in Safari, tap Share, then Add to Home Screen.
**Android:** open the app link in Chrome, tap the menu, then Install app (or Add to Home screen).

Sign in once with your FSI Microsoft account. On a phone the menu moves to a bar along the
bottom (My work, Projects, Tasks, Meetings); everything else sits under More. Tables show the
key columns and fold the rest under each title.

The app needs a connection to load or save data; it keeps no copy of SharePoint data on the phone.

## Development

```bash
npm install
npm run dev        # http://localhost:5176/?demo  (sample data, no sign-in)
npm test           # rules, data layer, SharePoint mapping, sync, planner
npm run typecheck
npm run build
```

To run against SharePoint locally, copy `config.example.json` to `public/config.json`, fill in
the tenant ID, client ID, and site URL, and open `http://localhost:5176/`.

Code layout:

- `src/domain/`: business rules with no UI or storage code. `dependencies.ts` (order,
  blocking, loops, shifting), `conflicts.ts` (meeting assignment checks), `load.ts`
  (workload), `flags.ts` (due flags, review windows), `transitions.ts` (stage handoffs),
  `permissions.ts`.
- `src/data/repository.ts`: every change goes through here. Enforces the rules, writes the
  audit and budget logs, and requires reasons for date changes.
- `src/data/graphBackend.ts`: SharePoint lists through Microsoft Graph, including setup.
- `src/data/memoryBackend.ts` and `src/data/seed.ts`: demo mode and tests.
- `src/integrations/`: Relationship Tracker adapter, Teams transcription, and the Claude provider.
- `src/pages/`, `src/components/`: the UI (React, Tailwind, shadcn/ui components).

## Tasks from Relationship Tracker follow-ups

A contact page in the Relationship Tracker has **Create task in FSI Projects**. It opens this app
at `/?newTask=followup&title=...&due=...&owner=...&contact=...&org=...&link=...&note=...`, and the
app shows the new-task form with those values filled in and the project left blank, so you always
choose the project. Nothing is saved until you press Save. The request survives the Microsoft
sign-in redirect for that browser tab (`src/integrations/relationships/followUp.ts`).
