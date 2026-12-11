# ROSTRIX — Smart Roster Management System

A monthly roster planner for a team that runs outsourced processes (Customer Support, NDR, Retention, …) for many D2C brands. It generates rosters that respect staffing rules, explains every gap it cannot fill and blocks publishing until the rules are met.

**Live demo:** https://rostrix.vercel.app

The demo opens with sample data stored in your browser. Nothing you change there is shared with anyone else.

---

## Features

### Roster generation (`src/services/rosterGenerator.ts`)
- Generates a full month for the whole company, or for a scope you pick: selected pods, brands and/or processes.
- The generator is deterministic: the same data always gives the same roster. It uses no randomness and no machine learning.
- It never breaks a hard rule. Nobody is scheduled on approved leave, on a weekly off, before their joining date or while inactive. Nobody works a brand process they aren't mapped to, gets two assignments on one day, or has shifts that overlap across consecutive days (for example, a night shift followed by a morning shift, including across month boundaries).
- **Pre-flight check:** before generating, it explains in plain words why scheduling is impossible (errors) or only partly possible (warnings). Examples are brand processes nobody is mapped to, processes that only other pods can staff, and days where demand exceeds available people.
- **Options:**
  - *Keep manual assignments*: valid manual edits are locked and kept.
  - *Allow cross-pod support*: people mapped to another pod's brand can be scheduled there, ranked below home-pod staff.
  - *Use spare capacity as buffer staff*: once every minimum is met, remaining free people are added to the least-covered slots.
- **Drafts:** generation produces a draft that is kept apart from the published roster. You can edit the draft, regenerate it and then publish it as a new revision.

### Coverage rules per brand and process
- Each brand has an operating calendar: weekdays plus a public-holiday policy (open or closed). There are three presets: 365 days, all days except holidays, and Sundays & holidays off.
- Each brand runs its own set of processes. Each one has a **minimum staff per operating day** and can optionally have its **own calendar** that overrides the brand's.
- Each brand also has a **minimum daily coverage**: the number of distinct people on duty across all its processes.
- Paused brands and inactive processes create no demand.

### Conflict detection (`src/services/rosterValidation.ts`)
- Every manual edit is checked live. **Errors** block saving, and each comes with a suggested fix. Error cases: leave, weekly off, not mapped, brand paused or deleted, process inactive or removed, non-operating day, closed holiday, overlapping shift, duplicate entry.
- **Warnings** are informational and don't block. Warning cases: holiday duty, cross-pod support, a shift different from the employee's usual one, and an edit that leaves a process below its minimum.
- The whole roster is re-validated before every publish. Publishing is blocked only by genuine errors.

### Views
- **Monthly roster** with six tabs: *Monthly calendar*, *Employee-wise*, *Brand-wise*, *Pod-wise*, *Process-wise* and *Coverage* (required vs assigned for every brand-process-day).
- Filters for employee, pod, brand, process, date and status. A daily summary for any day, and a mobile layout.
- **Company dashboard** with KPIs, brand coverage, workforce allocation, process distribution, upcoming leaves and alerts.
- Directory and profile pages for **Employees, Pods, Brands and Processes**. Each shows its assignments, availability, coverage and operating rules.
- An **Analytics** page, and a **Reports** page with six report types: employees, roster, attendance, leave, brand staffing and process staffing.

### Leave handling
- Configurable leave types. The sample data includes Casual, Sick, Earned, Emergency, Unpaid and Comp-off. Each type has its own backdating limit, maximum days per request and annual allowance.
- Requests are approved or rejected with a comment. **Only approved leave affects scheduling.** Pending and rejected requests never block a shift.
- **Leave impact preview** (`src/services/leaveImpact.ts`): before you approve a request, ROSTRIX simulates it. It lists each brand process that would fall below its minimum, and on which days, and marks the days that *this* leave causes.
- A leave approved after a roster was published shows up as a blocking conflict and as a coverage gap. Regenerating removes the shift and re-staffs the slot where possible.

### Draft analysis (`src/services/rosterInsights.ts`)
After each generation or edit, the draft is analysed. Issues are ranked by severity, and each one gives a cause and a recommendation:
- understaffed processes, with the reason (people on leave, on weekly off, or needed elsewhere) and the names of people who could be mapped to the process
- days with no cover at all
- days with more demand than available staff
- shifts that clash with approved or pending leave
- employees who can't be assigned, and why
- idle employees
- brands below their minimum daily coverage

It also reports workload balance (min, max, average and standard deviation of shifts per person), brand switches, and what changed compared with the published roster.

### Exports
- **Excel workbook (.xlsx):** colour-coded roster, coverage, daily summary and legend sheets.
- **Roster CSV**, **Coverage CSV**, and a print layout for the roster.
- CSV export on the directory, analytics and report pages, plus a dashboard report export.

### Other
- Copy the previous month's roster, then edit it.
- Published rosters keep a revision number. ROSTRIX detects edits from another browser tab and refuses to overwrite a newer revision.
- Settings for shift timings and the coverage target, plus backup, restore and clear for all app data as a JSON file.

---

## Tech stack and architecture

- **React 19 + TypeScript + Vite**, Tailwind CSS 4, React Router 7, Recharts, ExcelJS (loaded only when you export).
- **Feature folders** (`src/features/*`) hold the pages and components. They call a **service layer** (`src/services/*`) that holds all business logic as plain TypeScript with no React, so it can be tested directly.
- The scheduling core is a pipeline:
  `rosterAvailability` (can this person work this day?) → `rosterEngine.buildDemand` (which brand-process-days need how many people?) → `rosterGenerator` (assign people) → `rosterValidation` (are the rules met?) → `rosterCoverage` and `rosterInsights` (how good is the result, and why?).
- **Storage:** all data is kept in the browser's `localStorage`, through a versioned store with integrity repair and backup of corrupt data.
- **Optional Supabase:**
  - `supabase/migrations` defines an organisation-based relational schema with row-level security (owner, manager and viewer roles) and revision-checked writes.
  - `src/services/cloudSync.ts` is a sync engine for that schema. It is tested against real Postgres (PGlite) in `tests/database.test.ts`.
  - The app does not start sync yet and has no sign-in screen. The deployed demo is local-only.
  - Two smaller integrations are built on top of it. An on-demand email digest is sent through an Edge Function once Supabase and the function are configured. Report history can be stored in the database, but only for a signed-in user, so until a sign-in screen exists it stays in the browser. See [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md).

---

## Sample data

The demo seed (`src/services/demo/*`) is fictional:

| | |
| --- | --- |
| Employees | **34**: 30 active, 2 on extended leave, 2 inactive (former employees) |
| Pods | **4** (Aurora, Nova, Zenith, Vertex), each with a lead and 3 brands |
| Brands | **12**: 10 active, 1 onboarding (Mirelle Haircare), 1 paused (Crumbwell Snacks) |
| Processes | **5**: Customer Support, Abandoned Cart Conversion, Retention, Non-Delivery Report and one custom process (Returns & Exchanges). All five are shared across brands. |
| Leave | 6 leave types, 36 requests (approved, pending and rejected; past, ongoing and upcoming, including comp-offs) |
| Calendars | All three brand presets, one process-level override (Lumora Skin's ACC is off on Sundays and holidays), 4 shifts, weekly offs spread across every weekday, and 4 national holidays a year |

**Single-resource vs multi-employee brands**, counted as non-inactive employees mapped to each brand:
- **Single-resource:** Mirelle Haircare, staffed by one person (Lakshmi Subramanian) who handles both CS and ACC.
- **Two people:** StrideLoop, and Crumbwell Snacks (paused). StrideLoop's CS also depends on a single person.
- **Multi-employee:** the other 9 brands, with 3–5 people each.

`tests/dataset.test.ts` checks this mix (at least 30 employees, at least one single-resource brand, at least three multi-resource brands, and so on).

---

## Setup

Requires Node.js 20.19+ or 22.12+ (required by Vite 8).

```sh
npm install
npm run dev          # http://localhost:5173
```

The app works with no configuration. On first load it seeds the sample data into `localStorage`. To start over, use **Settings → Data → clear**.

```sh
npm test             # Vitest: unit, integration, component and database tests (179 tests)
npm run lint
npm run build        # type-check and production build
npm run test:e2e     # builds, then runs browser end-to-end scripts (playwright-core; needs a local Chromium)
```

### Optional: Supabase

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Optionally set `VITE_EMAIL_DIGEST_FUNCTION`.
3. Apply the migrations with `supabase db push`.
4. Set server-side secrets with `supabase secrets set`, never in `.env`.

[docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) has the full steps, the security model and what is still missing.

---

## Assumptions

- **Rosters are planned a month at a time.** Each employee has at most **one assignment per day**: one brand and one process, on the employee's usual shift. A person does not split a day between brands or processes.
- **Who can work where is set by people, not inferred.** An employee can only be scheduled on brand processes mapped in their profile. Being trained on a process is not enough.
- **Minimum staff per process applies on every operating day** of that process. Shortages are counted per brand-process-day.
- **Shift overlap matters; consecutive-day limits do not.** Only the night shift (22:00–07:00) runs into the next day, so it blocks a morning shift the next day. I did not model maximum consecutive working days or rest hours beyond this overlap.
- **Weekly offs are fixed weekdays** on the employee profile. An extra day off can be marked on the roster.
- **Public holidays are company-wide.** The sample data uses 4 fixed national holidays. Each brand or process decides whether it operates on them.
- **Only approved leave reduces availability.** An employee marked "on leave" (extended leave) is unavailable from today onward.
- **Onboarding brands are scheduled. Paused brands are not.**
- **Single-manager setup.** With no sign-in, the app runs in one browser for one operations manager.

---

## Tell Us How You Think

### 1. How did you model employees, brands, processes, pods, and their relationships?

The types are in `src/types/domain.ts`. The relational version is in `supabase/migrations/20261211090000_core_data.sql`.

- **Process:** a reusable unit of work (CS, NDR, …) with a priority and a default minimum staff. I deliberately kept operating rules *off* the process, because the same process runs differently for different brands.
- **Brand:** belongs to exactly one pod. It has an operating calendar and a minimum daily coverage. It also has a list of `BrandProcessRule`s: which processes it runs, the minimum staff for each, and an optional calendar override per process. The brand–process link is where the staffing requirement lives.
- **Employee:**
  - belongs to one pod and has a weekly off, a usual shift, a joining date and a status;
  - `processIds` lists the processes they are trained on (the first is their primary skill);
  - `assignments` maps brands to processes (`brandId → processIds[]`). This mapping is the single source of truth for who can staff what. A mapping is only valid for processes the brand actually runs.
- **Pod:** a team. It stores only its own attributes, its lead and the processes it supports. Membership is derived from `Employee.podId`, and brand allocation from `Brand.podId`, so the same fact is never stored in two places.
- **Roster:** a `RosterEntry` is one employee on one date. It is a shift (with brand, process and shift) or a marked weekly off or holiday. It also records who produced it (`manual`, `copied`, `seed` or `generated`), so regeneration replaces only the generator's own work.
- **Leave:** a `LeaveRequest` uses a configurable `LeaveTypeConfig`.

Availability is never stored. It is derived on demand in this order: joining date → status → approved leave → weekly off → public holiday.

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?

**Demand.** `buildDemand` creates one slot per (brand, process, operating day) that needs `minStaff` people. It applies brand and process calendars, holiday policies, paused brands and inactive processes.

**Supply.** A person can fill a slot only if all of these hold:
- they are mapped to that brand process;
- they are schedulable that day;
- they have no other entry that day;
- their shift doesn't overlap a shift on the day before or after;
- they are in the brand's pod, unless cross-pod support is on.

**Generation.** These are hard constraints, and each day is solved independently:
1. **Lock existing entries.** Manager-marked offs, valid entries outside the scope and (optionally) manual edits are kept. Every existing entry is re-validated first. Invalid entries are removed and the reason is recorded.
2. **Greedy rounds.** The scarcest slots go first (fewest spare eligible people), then higher-priority processes. Each slot takes its best-scoring candidate.

   The score covers the soft preferences: balanced workload (the strongest weight), continuity with yesterday's brand and process, keeping the published assignment, primary skill and primary brand, home pod over cross-pod, and keeping versatile people free for slots only they can fill.
3. **Augmenting-path repair.** For every slot still short, a breadth-first search looks for a chain of moves: A moves into the short slot, B replaces A, and so on, until a free person fills the last gap. This is the augmentation step of bipartite matching. When no chain exists, that day's coverage is the maximum possible.

   Tests compare the result against an independent maximum-matching calculation on 30 random scenarios. Another test schedules 500 employees across 60 brands.
4. **Brand minimum.** Brands with fewer distinct people on duty than `minDailyCoverage` get extra eligible free people.
5. **Optional buffer staff.** Only if this option is switched on.

**Checking the result.**
- `validateRoster` checks every entry's hard rules plus duplicates and overlaps, including the neighbouring months. This check gates publishing.
- `getRosterCoverage` computes required vs filled for every brand-process-day.
- The result is marked `optimal` when there is no shortfall, and `best_feasible` otherwise, with every unfilled slot listed.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?

I didn't add a special case. Both go through the same model, and the difference shows up in the numbers.

For a multi-employee brand, the generator has room to choose. The scarcity ordering, the augmenting paths and the workload term spread the days across people. Coverage holds through one person's leave or weekly off.

For a single-resource brand, the only eligible person is fixed. On top of that, the "keep versatile people free" score term reserves people for slots only they can fill. As a result, a single resource is assigned to the slot that depends on them rather than being used up elsewhere.

Where the system cannot cover something, it says so instead of hiding it:
- Pre-flight warns about such brand processes.
- Brand pages show the coverage gap.
- The draft analysis names the brand process, how many days it is short, and the reason. It also suggests specific people trained on the process or already working on that brand who are free on those days.

Mirelle Haircare in the sample data shows two limits:
- **Monday is her weekly off**, so the brand has no cover on Mondays.
- **She can only hold one assignment a day**, but the brand needs one person on CS *and* one on ACC. So even on days she works, one of the two processes is reported as short.

That is a real staffing gap, and the system reports it instead of double-booking her.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?

- **Before generating:** pre-flight shows the day as short if demand exceeds available people.
- **During generation:** availability rules them out (leave, weekly off, not joined or inactive). Nobody else is mapped, so the augmenting-path search finds no chain. The slot stays unfilled. The generator never assigns someone who isn't mapped, and never schedules the person anyway.
- **After generating:** the run is marked `best_feasible` and the slot appears in `unfilled` with its shortfall. The draft analysis shows:
  - a *critical* "working day with processes nobody is covering";
  - an *understaffed* insight that counts person-days lost to leave or weekly off;
  - a recommendation, in this order: map a named, trained or brand-familiar person who is free on those days; enable cross-pod support if someone in another pod is mapped; otherwise cross-train, move weekly offs or lower the minimum.
- **If the cause is a leave request:** the approval dialog shows this impact *before* approval, marking the days this leave causes.
- **If leave is approved after publishing:** the published shift becomes a blocking conflict, with the hint "Remove the shift or give it to an available colleague". Regenerating removes it with a reason and re-staffs the slot where possible.

The decision about how to close the gap stays with the manager.

### 5. How does your system handle conflicting requirements or insufficient staffing?

- **Hard rules always win over coverage.** When the two conflict, the roster stays short and the shortfall is reported. Rules are never relaxed silently. Minimums are treated as a target that is met as far as the people allow, not as a rule that makes generation fail.
- **The generator finds the best possible result.** Scarcity ordering serves the slots with the fewest options first. Process priority (critical → low) breaks ties. Augmenting paths then guarantee each day's filled count is the maximum achievable.
- **Over-staffing only happens on purpose.** A slot never gets more people than it needs, except for the brand-minimum pass and the opt-in buffer pass, which are counted separately.
- **Explanations at three levels:**
  - pre-flight: impossible settings are errors, and partly possible ones (for example "Only N person-days for M required slots") are warnings;
  - generation stats: required, filled, shortfall, removed entries with reasons, and augmentations;
  - draft insights: every issue with a cause, a recommendation and the affected days, so you can jump to each one.
- **Rule breaks in existing data** are removed with a reason during generation. When found in a saved roster, they block publishing until someone fixes them.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?

**Automated:** the work that is mechanical and has to be right every time:
- working out availability and demand;
- building the roster and maximising coverage;
- checking every rule, both live during edits and before publishing;
- removing invalid entries during regeneration;
- coverage maths;
- predicting the impact of a leave request;
- explaining shortages with specific suggestions;
- repairing corrupted saved data.

**Left to a person:** the decisions that are business trade-offs, or that change someone's work:
- **Who is mapped to which brand and process.** The generator will never put someone on work they aren't set up for. It only suggests names.
- **Approving or rejecting leave.** ROSTRIX shows the impact, but a person decides.
- **Publishing.** A generated roster is always a draft. A manager reviews it, edits any cell (with live validation) and publishes. Errors block publishing, but nothing publishes on its own.
- **Policy choices:** cross-pod support, buffer staffing, keeping manual edits, minimum staffing, calendars and shift timings.

The reason for this split is that a roster affects people and client service levels. Automation should remove the arithmetic and the rule-checking, and make every trade-off visible. It should not make trade-offs on the manager's behalf.

### 7. If the company doubled its team and brand count, what would you change about your solution?

The algorithm is not the bottleneck. The test suite schedules 500 employees across 60 brands in under 5 seconds, and the main dataset is about 15× smaller than that. What I would change is the platform around it:

- **Move to central data.** The schema, row-level security and sync engine already exist and are tested. What's missing is a sign-in screen and starting sync at app launch, so several pod leads can work from one source of truth instead of separate browsers.
- **Save changes per record.** `rostrix_replace_data` replaces the organisation's whole dataset under a revision check. With more editors, that would cause frequent conflicts, so I would save changed records (or one month's roster) individually.
- **Run generation off the main thread.** Generation currently runs in the browser's UI thread. I would move it to a Web Worker or a server function, and generate pods in parallel.
- **Delegate by pod.** I would add pod-level roles, so leads generate and publish their own pod's scope. Scoped generation already supports this. The roles do not exist yet.
- **Keep the UI fast.** I would virtualise the roster grid for hundreds of rows, and store the roster in `localStorage` per month instead of as one large document.

### 8. If you had one additional week to work on this, what would you improve first?

The central multi-user setup: a sign-in screen, organisation selection, and `cloudSync.start()` at app launch. The database, row-level security, revision checks and sync engine are already built and tested against real Postgres, so this is the change with the most value for the least risk. It is also what an operations team would need first.

After that, I would make one modelling improvement: let one person cover **several processes of the same brand in one day**. Single-resource brands such as Mirelle Haircare currently show one process as permanently short, even though in practice the same person handles both CS and ACC. That needs a capacity per person per day instead of "one assignment per day", plus matching changes in the validation and coverage maths.
