# Goal-Driven Task Manager, Reminder & Time Planner

> **Specification Version:** BRD v1.1 — Finalized Specification  
> **Interface Architecture:** Full-Featured Interactive React + TypeScript Application with Tailwind CSS & Lucide Icons  
> **Source Document:** `Goal-Driven Task Manager, Reminder & Time Planner — BRD & UI Design.pdf`

---

## 🌟 Executive Overview & System Architecture

The **Goal-Driven Task Manager, Reminder & Time Planner** bridges macro long-term goal budgeting with minute-by-minute daily execution. Unlike passive calendar apps or isolated to-do lists, this system treats time as a finite monthly budget—deducting fixed baseline commitments (sleep, routines, core work, buffers) to reveal true discretionary hours, allocating those hours across structured goals, and driving prioritized work through a distraction-free daily focus execution queue.

---

## 🚀 Quick Start Guide

### 1. One-Click Startup (Recommended)
Simply double-click **`start.bat`** (or run `.\start.ps1` in PowerShell).  
The script automatically:
1. Verifies Node.js is installed.
2. Automatically runs `npm install` if `node_modules` is missing.
3. Launches the dev server and automatically opens the application in your default web browser at `http://localhost:3000`.

### 2. Manual Startup
Alternatively, you can run from your terminal:
```bash
# Install dependencies
npm install

# Start the dev server (opens automatically in browser)
npm start
# or
npm run dev
```

### 3. Production Build & Preview
```bash
npm run build
npm run preview
```
Open [http://localhost:4173](http://localhost:4173) to preview the production build.

---

## 📋 Comprehensive Feature Implementation (BRD v1.1)

### 1. FR-1: Daily Execution Dashboard (Main Focus View)
- **Top Quick-Action Bar (FR-1.1):** Persistent quick-action triggers for `[+ Add Task]`, `[+ Add Goal]`, `[+ Add Routine]`, and `[+ Add Event]`, alongside a view-switcher dropdown and quick tab navigation (`[Exec]`, `[Goals]`, `[Week]`, `[Month]`, `[Budget]`, `[Cal]`).
- **Left Pane — Completed Tasks Log (FR-1.2):** Real-time numbered list (`1, 2, 3...`) displaying completed tasks with logged duration and timestamps.
- **Center Pane — Active Focus Stack (FR-1.3):**
  - **Previous Task Banner:** Contextual banner displaying the immediately preceding completed or skipped task.
  - **Current Task Focus Card:** Prominently highlights active task with priority badge, parent goal tag, inline `[✓ Complete]`, `[Edit]`, `[Delete]`, and an interactive stopwatch timer for recording actual elapsed time.
  - **Task Metadata & Next Preview:** Reminder status, Up Next preview, scheduled Date, Time, Duration, and Description.
  - **Master Repository Shortcuts:** Quick-launch buttons directly at the base of the center column for `Task Master`, `Goal Master`, and `Routine Master`.
- **Right Pane — Next in Queue (FR-1.4):** Ordered pipeline of upcoming tasks with promotion controls.
- **Bottom Bar — Day Events Strip (FR-1.5):** Dedicated footer panel summarizing appointments for the day alongside the active day-type label (`Day: [Workday]`, `[Holiday]`, `[Partial Day]`).

### 2. FR-2: Structured Task Creation & Configuration (Add Task Form)
- **Field 1 (Goal):** Dropdown linked to Goal Master with inline `[+ Add Goal]` shortcut.
- **Field 2 (Time):** Duration in minutes with parenthetical rule *(Set 0 for no end-of-day rollover)*.
- **Field 3 (Schedule):** Start Date/Time (SDT), End Date/Time (EDT), and Number of Tasks quantity.
- **Field 4 (Reminder):** Binary toggle `(•) Yes ( ) No *(Reminders never roll over)*` dynamically expanding Frequency (`Once`, `Daily`, `Weekly`), Date, Time, and Duration.
- **Field 5 (Title):** Required display name.
- **Field 6 (Description):** Detailed instructions and notes.
- **Field 7 (Push to Calendar):** Binary toggle `(•) Yes ( ) No *(Enables 2-Way Google Cal Sync)*`.
- **Field 8 (For Day Type):** Single-select pills for schedule eligibility: `Workday`, `Holiday`, or `Both`.

### 3. FR-3: Goal Management & Heterogeneous Progress Rollup (Goals View)
- **Goal Summary Table (FR-3.1):** Columns for `#`, `Goal Name`, `Classification (Regular vs. Routine)`, `Effort / % Completion`, `Tasks #`, and `Actions`.
- **Flexible Progress Metric Formulas (FR-3.2):**
  - **Unit/Point Ratio (Regular Goals):** Tracks completed units against target total (e.g. `56 / 100 (56%)`).
  - **Dual Effort & Task Count (Routine / Hybrid Goals):** Tracks both cumulative hours logged and tasks completed (e.g. `50 Hours / 20 Tasks (62.5%)`).
  - **Cadence & Percentage (Routine Goals):** Tracks recurring weekly execution against target frequency (e.g. `6 / week (50%)`).
- **Automatic Completion Time Logging (FR-3.3):** Completing a task prompts or accepts actual elapsed time and automatically rolls up effort and task count into linked Goal metrics in real time.
- **Data Integrity Protection:** Deleting a goal requires reassigning linked tasks or archiving them, preventing orphaned records.

### 4. FR-4: Multi-Horizon Rollup Views (Week, Month & Year)
- **Week View (W1 – W5 Matrix) (FR-4.1):**
  - Divides selected month into date-bounded columns: `W1 (1-3)`, `W2 (4-10)`, `W3 (11-17)`, `W4 (18-24)`, `W5 (25-31)`.
  - Rows grouped by Goal showing distinct scheduled tasks.
  - **Club Small Tasks (<30m):** Aggregation row bundling low-duration items (e.g. `[2 tasks bundled]`) with an interactive drilldown modal to view individual small tasks.
- **Month View (Operational Rollup) (FR-4.2):**
  - **Clubbed Common Tasks:** Groups repetitive or identical tasks into summary line items with frequency counters (e.g. `[Weekly Code Review (x4)]`, `[Inbox Zero (x12)]`).
  - **Daily Routine Tasks:** Aggregates recurring habits with execution counts (e.g. `[Morning Workout (22)]`, `[Reading 30m (26)]`).
- **Year View (Strategic Overview) (FR-4.3):** 12-month strategic overview aggregating goal milestones, allocated vs. logged hours, and annual attainment percentages.

### 5. FR-5: Future Month Capacity & Time Budgeting (Month View #2)
- **Baseline Capacity Calculation (FR-5.1):** Computes total monthly hours ($24 \times \text{days in month} = 720\text{h}$ or $744\text{h}$) and deducts fixed commitments (Sleep: 240h, Routine: 100h, Work: 90h, Personal: 20h, plus custom categories) to reveal **Available Discretionary Time** (270h).
- **Goal-Level Time Allocation (FR-5.2):** Numeric hour inputs for goals (`Goal 1: 100h`, `Goal 2: 0h`, `Goal 3: 20h`) with an inline `[+ Add New Goal to Fund]` row.
- **FREE Unallocated Hours Buffer (FR-5.3):** Continuously calculates buffer time ($\text{Available} - \sum \text{Goal Allocations}$).
- **Capacity Guardrails (Section 4.2 #2):** If FREE hours drop below 0, a prominent **Capacity Deficit Alert** triggers, highlighting the deficit in hours and prompting rebalancing.

### 6. FR-6: Calendar Build & Day-Type Labeling (Month View - Build)
- **Multi-Date Selector Grid (FR-6.1):** Interactive 7-day monthly calendar grid supporting multi-selection of dates with `[Confirm & Save]`.
- **Classification Types (FR-6.2):** Labels days as `Workday`, `Holiday`, or `Partial Day`.
- **Display-Only & Eligibility Rule (FR-6.3):** Day types exist strictly for visual calendar badges and task schedule filtering (`For: Workday / Holiday / Both`). As signed off in policy v1.1, day types do **not** trigger automatic hour deductions or capacity adjustments in Month View #2.

### 7. FR-7: Visual Calendar View & Bi-Directional (Two-Way) Sync Engine
- **Google Calendar-Style Grid (FR-7.1):** 5-day / weekly columns displaying time blocks, day-type badges (`[W]`, `[P]`, `[H]`), sync indicators (`⇄`), and reminder bells (`⏰`).
- **Two-Way Synchronization Engine (FR-7.3):**
  - **Outbound Sync:** Creating, modifying, completing, or deleting tasks flagged with `Push to Calendar = Y` updates external calendar events in $< 2$ seconds.
  - **Inbound Sync Simulator:** Live interactive console allowing simulation of external calendar edits (rescheduling events by +1h, deleting external events, pushing external appointments into the planner).
  - **Conflict Resolution:** Last-write-wins timestamp resolution with a real-time **Sync Audit Log**.

### 8. Section 4.1: End-of-Day Incomplete Item Rollover Matrix
Accessible via the persistent `[Simulate 00:00 Rollover]` button in the top navigation:
| Item Classification | Estimated Duration | Rolls Over? | System Behavior |
| :--- | :--- | :---: | :--- |
| **Standalone Reminder** | Any duration ($0\text{m}$ or $>0\text{m}$) | **No** | Remains anchored to scheduled date as missed alert. |
| **Regular / Routine Task** | $0\text{ minutes}$ | **No** | Closes as zero-duration checkpoint/milestone at day's end. |
| **Regular / Routine Task** | Greater than $0\text{ minutes}$ | **Yes** | Automatically rolls forward to next calendar date matching its `For` tag (`Workday`, `Holiday`, or `Both`), updating SDT/EDT and syncing via two-way sync. |

---

## 🛠 Project Structure

```
task manager/
├── public/
├── src/
│   ├── components/
│   │   ├── modals/
│   │   │   ├── AddEventModal.tsx          # Appointment & calendar event modal
│   │   │   ├── AddGoalModal.tsx           # Goal master creation with metric formulas
│   │   │   ├── AddRoutineModal.tsx        # Routine creation modal
│   │   │   ├── AddTaskModal.tsx           # FR-2 Structured Task Modal (8 fields)
│   │   │   ├── GoalDeletePromptModal.tsx  # Data integrity task reassignment guard
│   │   │   ├── MasterRepositoriesModal.tsx# Task, Goal, and Routine Master tables
│   │   │   ├── RolloverResultModal.tsx    # Section 4.1 rollover matrix audit
│   │   │   └── TaskCompleteModal.tsx      # Time logging & goal rollup confirmation
│   │   ├── views/
│   │   │   ├── CalendarBuildView.tsx      # FR-6 Month View (Build) Day-Type grid
│   │   │   ├── DailyExecutionDashboard.tsx# FR-1 3-column daily focus dashboard
│   │   │   ├── FutureMonthBudgetView.tsx  # FR-5 Month View #2 capacity planner
│   │   │   ├── GoalsView.tsx              # FR-3 Goals summary & progress rollup
│   │   │   ├── MonthViewContainer.tsx     # Container toggling Rollup & Build
│   │   │   ├── MultiHorizonView.tsx       # FR-4 Week Matrix & Year overview
│   │   │   └── VisualCalendarView.tsx     # FR-7 Google Cal style & 2-way sync
│   │   └── Navbar.tsx                     # Top bar, view dropdown, tabs, actions
│   ├── context/
│   │   └── PlannerContext.tsx             # State store, 2-way sync engine, rollover engine
│   ├── data/
│   │   └── initialData.ts                 # Authentic seed data matching BRD wireframes
│   ├── types/
│   │   └── index.ts                       # TypeScript interfaces for entities & rules
│   ├── utils/
│   │   └── dateUtils.ts                   # Date math, week matrix, next matching date
│   ├── App.tsx                            # Root application component
│   ├── index.css                          # Tailwind CSS styling
│   └── main.tsx                           # Application entry point
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

---

## 🧪 Verification & Acceptance Testing

1. **Daily Execution Flow:** Open dashboard, click `[✓ Complete]` on `Build Auth Middleware` &rarr; verify task moves to Left Completed pane, duration logs, linked Goal ABC progress increases.
2. **00:00 Rollover Simulation:** Click `[Simulate 00:00 Rollover]` &rarr; verify tasks with $>0\text{m}$ roll to next matching day-type, zero-duration checkpoint closes, and reminder remains anchored.
3. **Capacity Budget Guardrail:** Navigate to `[Budget]` tab, set Goal allocation to exceed discretionary capacity &rarr; verify Capacity Deficit Alert displays highlighted deficit hours.
4. **Week Matrix & Small Task Clubbing:** Navigate to `[Week]` tab &rarr; verify W1–W5 columns grouped by Goal and inspect `[2 tasks bundled]` drilldown.
5. **Month View Build:** Navigate to `[Month]` &rarr; `[Build]` sub-tab, multi-select dates &rarr; assign Holiday `[H]` or Workday `[W]` tags and save.
6. **Two-Way Sync:** Navigate to `[Cal]` tab, click `Reschedule (+1h)` in External Google Calendar feed &rarr; verify calendar block updates instantly and sync audit log records inbound update.
