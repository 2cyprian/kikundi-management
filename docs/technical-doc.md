# KIKUNDI MANAGEMENT SYSTEM
## Technical Documentation & Implementation Specification

**Version:** 1.1  
**Date:** December 2026  
**Currency:** Tanzanian Shillings (TZS)

---

## 1. Project Overview

Develop a lightweight, responsive web application for managing multiple savings, family and investment groups.

The system replaces manual spreadsheets with centralized management of:

- Groups and members.
- Independent fund memberships.
- Share ownership.
- Weekly family contributions.
- Monthly external emergency contributions.
- Emergency and operations funds.
- Loans and repayments.
- Expenses.
- Financial reports.

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Hosting | GitHub Pages |
| Backend | Google Apps Script |
| Database | Google Sheets |
| Authentication | Secure administrator sessions |
| Reports | CSV, PDF, printable HTML |
| Automation | Apps Script triggers |
| Version control | GitHub |
| Deployment | GitHub Pages + clasp |

## 3. Application Architecture

The application supports multiple independent groups.

Each group has its own members, financial rules, fund memberships, transactions and reports.

The system must not assume that a member registered in one fund automatically belongs to another.

### Core modules

1. Dashboard
2. Group management
3. Member management
4. Fund membership
5. Share management
6. Weekly contributions
7. Emergency fund
8. Operations fund
9. Loan management
10. Loan repayments
11. Expenses
12. Reports
13. User management
14. Audit logs
15. Settings

---

## 4. Membership Architecture

A member can belong to one or multiple funds independently.

Supported membership arrangements:

- Shares only.
- Emergency Fund only.
- Shares and Emergency Fund.
- Other approved fund combinations.

Emergency Fund contributors can also be people outside the family membership.

Each member has a unique member ID.

Member information includes:

- Full name.
- Phone number.
- Registration date.
- Status.
- Notes.

### Fund membership records

Each fund membership must have its own record.

Required fields:

- membership_id
- group_id
- member_id
- fund_type
- contributor_category
- contribution_frequency
- contribution_amount
- start_date
- end_date
- status

This allows one person to have different contribution arrangements in different funds.

---

## 5. Family Group Financial Rules

### 5.1 Share Management

- One share costs TSh 5,000.
- Members can purchase multiple shares.
- Each purchase is recorded separately.
- Share ownership is calculated from transaction history.
- Members must have individual share statements.

Calculations:

Share count = Total share purchase value / 5,000

Share value = Total valid share purchases.

### 5.2 Weekly Family Contributions

Every participating family member contributes TSh 1,500 weekly.

The amount is divided into:

| Fund | Weekly amount |
|---|---:|
| Emergency Fund | TSh 1,250 |
| Operations Fund | TSh 250 |
| Total | TSh 1,500 |

These two contributions must be recorded as separate financial transactions.

Family membership in the relevant funds must be active before contributions are expected.

### 5.3 Other Emergency Fund Contributors

The Emergency Fund also accepts contributions from other people who are not necessarily members of the family group or share ownership system.

Their contribution arrangement is:

| Item | Rule |
|---|---|
| Fund | Emergency Fund |
| Contribution | TSh 5,000 |
| Frequency | Monthly |
| Share ownership | Not required |
| Family membership | Not required |
| Operations contribution | Not automatically required |

These contributors must have independent Emergency Fund membership records.

They must not automatically appear in the share register or family operations collection schedule.

### 5.4 Contribution Categories

The system must support at least these two Emergency Fund contribution plans:

| Contributor category | Frequency | Amount |
|---|---|---:|
| Family contributor | Weekly | TSh 1,250 |
| Other contributor | Monthly | TSh 5,000 |

Contribution amounts and schedules must be configurable through group settings.

Do not hardcode contribution rules in the frontend.

### 5.5 Contribution Tracking

The system must support:

- Weekly payment recording.
- Monthly payment recording.
- Individual payment history.
- Bulk payment entry.
- Partial payments.
- Unpaid contributions.
- Advance payments.
- Late payments.
- Payment references.

The system must distinguish between expected contributions and actual collected money.

Generating a contribution schedule must never automatically mark a member as paid.

---

## 6. Loan Management

Shares are used as the basis for determining loan eligibility.

The system must maintain:

- Total share value.
- Outstanding loan principal.
- Available share collateral.

Formula:

Available share collateral = Total share value - Outstanding loan principal.

When a member borrows, available collateral decreases.

When principal is repaid, available collateral increases.

Interest repayment does not restore share collateral.

Actual share ownership must never be deleted or reduced simply because a member borrows.

Loan limits and interest calculation methods must be configurable.

### Loan records

- loan_id
- group_id
- member_id
- principal
- interest_rate
- total_due
- loan_date
- repayment_period
- due_date
- status
- approved_by

### Repayment records

- repayment_id
- loan_id
- member_id
- payment_date
- principal_paid
- interest_paid
- payment_method
- reference
- recorded_by

Every repayment must be connected to an existing loan.

---

## 7. Expense Management

Expenses must be categorized by fund.

Supported categories:

- Emergency.
- Operations.
- Loan fund.
- Other approved categories.

Every expense requires:

- Expense ID.
- Group ID.
- Fund category.
- Date.
- Amount.
- Description.
- Approval information.
- Recorded by.
- Supporting reference.

Expenses must affect only their respective fund balances.

---

## 8. Database Structure — Google Sheets

One Google Spreadsheet will contain the following tabs:

| Sheet | Purpose |
|---|---|
| Groups | Group records |
| Users | System administrators |
| Members | Member information |
| Fund_Membership | Independent fund memberships |
| Fund_Rules | Financial rules and contribution plans |
| Share_Transactions | Share purchases and reversals |
| Weekly_Contributions | Weekly family contributions |
| Monthly_Contributions | Monthly emergency contributions |
| Loans | Loan records |
| Loan_Repayments | Repayment records and reversals |
| Expenses | Financial expenses and voids |
| Audit_Logs | Activity history |

All financial records must have unique IDs and group IDs.

The database must retain transaction history rather than storing only the latest balance.

Share transactions, loan repayments, and expenses include a status field. Existing spreadsheets must be migrated by running `initDatabase()` after deploying the updated Apps Script; blank status values on older rows are treated as active.

### Contribution record fields

Both weekly and monthly contribution records must support:

- contribution_id
- group_id
- member_id
- membership_id
- contribution_period
- expected_amount
- paid_amount
- payment_date
- payment_method
- reference
- status
- recorded_by
- created_at

A unified contribution ledger can be used internally, provided it preserves the distinction between weekly and monthly contribution schedules.

---

## 9. Financial Calculation Engine

### Emergency Fund

Emergency balance = Total collected emergency contributions - Approved emergency expenses.

Both weekly family contributions and monthly other contributions are included.

### Operations Fund

Operations balance = Family operations contributions - Approved operations expenses.

Other monthly Emergency Fund contributors are not automatically charged operations contributions.

### Shares

Share value = Sum of valid share purchase transactions.

### Loans

Outstanding principal = Loan principal - Principal repayments.

### Collection reporting

The application must distinguish:

- Expected contributions.
- Actual payments.
- Outstanding contributions.
- Advance payments.
- Partial payments.

Unpaid amounts must not be included in actual fund balances.

---

## 10. Application Pages

| Page | Functionality |
|---|---|
| Login | Administrator authentication |
| Dashboard | Read-only financial overview |
| Groups | Create and rename groups; archive groups without erasing their records |
| Members | Create and edit member profiles; deactivate members and end active fund memberships |
| Member Profile | Individual financial statement |
| Fund Membership | Create memberships, edit end dates, and end or reactivate memberships |
| Shares | Purchase shares; reverse transactions while retaining their history |
| Weekly Contributions | Generate schedules, record payments, edit or void unpaid schedules, and reverse recorded payments |
| Monthly Contributions | Manage other Emergency Fund collections with the same schedule and payment controls |
| Emergency Fund | Read-only balance and expense summary; manage expenses in the Expenses page |
| Operations | Read-only balance and expense summary; manage expenses in the Expenses page |
| Loans | Issue loans; edit terms before repayment; cancel loans with no active repayments |
| Repayments | Record and reverse repayments; original repayment records remain in history |
| Expenses | Create expenses, edit descriptive and approval details, and void expenses |
| Reports | Generate and export read-only financial reports |
| Settings | Create, edit, and archive contribution rules |
| Audit Logs | Read-only, append-only transaction history |

Dashboard totals, generated reports, and audit records are intentionally read-only. Financial transaction amounts and classifications are not silently overwritten: correct them with the relevant reversal or void operation, then enter a replacement transaction. Create forms open in accessible dialogs from Add buttons so long lists remain visible; API requests show a loading indicator only when they take noticeable time. The dashboard explains each total and links to the setup steps.

---

## 11. Backend Architecture

Google Apps Script handles all database operations.

Responsibilities:

1. Authentication.
2. Authorization.
3. Input validation.
4. Database reads and writes.
5. Financial calculations.
6. Duplicate transaction prevention.
7. Report generation.
8. Audit logging.
9. Scheduled backups.

Use LockService for financial write operations.

Use unique transaction IDs and idempotency checks to prevent duplicate payments.

The frontend must never access private Google Sheets directly.

Every create, update, archive, void, and reversal operation must be authorized and validated by the Apps Script backend, scoped to the user's group, performed under a lock where it can affect balances, and written to the audit log. Physical deletion is not available for financial or audit records.

Because the frontend is served as static files, it cannot read `.env` or `process.env` at runtime. Run `npm run build:config` before serving or deploying to generate `assets/js/config.js` from `GOOGLE_SCRIPT_URL` and `DEPLOYMENT_ID`. Only those public endpoint settings are included; backend secrets must never be placed in frontend files.

---

## 12. User Roles

### Super Admin
- Manage groups.
- Manage administrators.
- Configure system settings.

### Group Admin
- Manage members.
- Manage fund memberships.
- Manage group transactions.
- Access reports.

### Treasurer
- Record share purchases.
- Record weekly contributions.
- Record monthly emergency contributions.
- Manage loans and repayments.
- Record expenses.

### Viewer
- View authorized financial reports and member statements.

All permissions must be validated by the backend.

---

## 13. Reports and Exports

The system must generate:

### Member reports
- Complete member register.
- Share ownership statements.
- Individual transaction statements.
- Emergency contribution statements.
- Weekly payment history.
- Monthly payment history.
- Outstanding contribution reports.

### Financial reports
- Share capital report.
- Weekly collection report.
- Monthly emergency collection report.
- Emergency Fund statement.
- Operations Fund statement.
- Loan outstanding report.
- Loan repayment report.
- Expense report.
- Monthly financial statement.
- Annual financial statement.

All reports must support date filtering and group filtering.

The Emergency Fund statement combines paid weekly family Emergency Fund contributions, paid monthly Emergency Fund contributions, and Emergency Fund expenses. It must exclude Operations Fund contributions. The annual financial statement summarizes Emergency Fund and Operations Fund income and expenses, share capital, loan disbursements, and repayments; it defaults to the current calendar year when no date range is supplied.

Exports:
- CSV.
- PDF.
- Printable HTML.

---

## 14. Design System

Official color palette:

```css
:root {
  --bg: #f5f6f1;
  --text: #0f1a22;
  --muted: #465b67;
  --blue: #365b78;
  --cream: #514c29;
  --accent: #146a56;
  --tone: #e8eeea;
  --line: #b2c1c5;
  --header: rgba(245, 246, 241, .94);
  --input: #fff;
  --focus: #146a56;
}
```

Design requirements:

- Minimalist financial dashboard.
- Responsive desktop and mobile interface.
- Clean tables; create forms open in scrollable modal dialogs from Add buttons.
- Show an accessible loading indicator for delayed backend requests.
- Explain dashboard totals and provide direct links to common setup tasks.
- Clear transaction confirmations.
- Accessible buttons and inputs.
- Consistent colors and typography.
- No unnecessary gradients or animations.

---

## 15. Security and Data Integrity

Security requirements:

- Secure administrator authentication.
- Backend permission validation.
- Group-level data isolation.
- Duplicate payment protection.
- Transaction audit logs.
- Reversal instead of deletion.
- Role- and group-scoped CRUD operations.
- Append-only audit records for edits, archives, voids, and reversals.
- Preserve paid financial history; only unpaid contribution schedules may be edited or voided.
- Preserve share and repayment history through reversal status rather than deletion.
- Scheduled backups.
- No exposed credentials.
- Controlled access to Google Sheets.

The integration between GitHub Pages and Apps Script must undergo an early CORS and authentication proof of concept.

---

## 16. Project Structure

```text
kikundi-management/
├── index.html
├── assets/
│   ├── css/
│   ├── js/
│   └── images/
├── modules/
│   ├── dashboard/
│   ├── groups/
│   ├── members/
│   ├── membership/
│   ├── shares/
│   ├── contributions/
│   ├── emergency/
│   ├── operations/
│   ├── loans/
│   ├── repayments/
│   ├── expenses/
│   ├── reports/
│   └── settings/
├── apps-script/
│   ├── Code.gs
│   ├── Config.gs
│   ├── Auth.gs
│   ├── Database.gs
│   ├── Members.gs
│   ├── Shares.gs
│   ├── Contributions.gs
│   ├── Loans.gs
│   ├── Repayments.gs
│   ├── Expenses.gs
│   ├── Reports.gs
│   └── Audit.gs
└── README.md
```

---

## 17. Implementation Sequence

**Phase 1: Foundation**
- GitHub repository.
- Frontend structure.
- Google Sheets database.
- Apps Script backend.
- API connection and authentication proof of concept.

**Phase 2: Groups and Members**
- Group management.
- Member registration.
- Independent fund memberships.
- Contribution plans.

**Phase 3: Financial Management**
- Share purchases.
- Weekly family contributions.
- Monthly emergency contributions.
- Emergency and operations funds.
- Expenses.

**Phase 4: Loans**
- Loan applications.
- Approval and disbursement.
- Share collateral calculations.
- Repayments.

**Phase 5: Reports**
- Dashboard.
- Member statements.
- Weekly and monthly reports.
- Financial summaries.
- CSV and PDF exports.

**Phase 6: Security and Deployment**
- Role permissions.
- Audit logs.
- Backups.
- Testing.
- Production deployment.

---

## 18. Acceptance Criteria

The first release must support:

1. Multiple independent groups.
2. Members registered in different funds independently.
3. Share ownership and purchase history.
4. Family weekly emergency contributions of TSh 1,250.
5. Family weekly operations contributions of TSh 250.
6. Other Emergency Fund contributors paying TSh 5,000 monthly.
7. Separate weekly and monthly collection reports.
8. No automatic operations contribution for other monthly emergency contributors.
9. Loan collateral calculations based on share ownership.
10. Principal repayment restoring available collateral.
11. Interest tracked separately.
12. Expenses assigned to the correct fund.
13. Individual member statements.
14. Group financial reports.
15. Administrator access control.
16. Auditable financial transactions.
17. Management pages support authorized create, read, update, and safe archive/reversal operations.
18. Emergency Fund statements include both weekly and monthly Emergency Fund contributions, but exclude Operations Fund contributions.
19. Annual financial statements can be generated for a selected date range and default to the current calendar year.

## 19. Future Scalability

Keep the financial calculation engine and business logic independent of Google Sheets.

This allows future migration to PostgreSQL without redesigning the entire frontend or financial rules.

**Final architecture decision:** HTML, CSS and JavaScript frontend, Google Apps Script backend and Google Sheets database for the initial production version.