# KIKUNDI MANAGEMENT SYSTEM
## Technical Documentation — Version 1.2

**Status:** Updated Business Rules and Technical Specification  
**Architecture:** HTML, CSS, JavaScript + Google Apps Script + Google Sheets  
**Hosting:** GitHub Pages  
**Currency:** Tanzanian Shilling (TZS)

---

# 1. Project Overview

Kikundi Management System is a web-based application for managing group members, share ownership, contributions, emergency funds, office expenses, loans and financial reports.

The system will support multiple groups, with independent member records, financial transactions, configurable rules and reports.

The initial implementation will use Google Apps Script as the backend and Google Sheets as the database. The architecture should allow future migration to PostgreSQL without rewriting the entire business logic.

# 2. Core Business Structure

The system will manage two main membership categories:

1. Share Members — members who purchase shares and qualify for loans.
2. Emergency-only Members — members who contribute to the Emergency Fund without purchasing shares.

Membership in the Emergency Fund and ownership of shares must be managed independently.

A member may belong to both categories, but being an Emergency-only member does not automatically grant share ownership or loan eligibility.

# 3. Share Management

## 3.1 Share Rules

- Price per share: configurable in group settings (initial value TSh 5,000).
- Members can purchase one or more shares.
- Share purchases must be recorded as individual transactions.
- Each member must have a complete share purchase history.

## 3.2 Share Records

The system must track:

- Member
- Number of shares purchased
- Price per share
- Total purchase amount
- Transaction date
- Payment reference
- Recorded by
- Transaction status

**Calculations:**

- Purchase amount = shares purchased × configured share price.
- Member share value = sum of active recorded share transaction amounts.

The configured price applies to new purchases. Historical transactions retain
their recorded amounts.

Shares represent member ownership and form the basis for loan eligibility.

# 4. Contribution Management

The system has two contribution arrangements.

## 4.1 Share Members — Weekly Community Contribution

Every share member contributes one configurable weekly amount. The initial
total is TSh 1,500.

The contribution is automatically allocated as follows:

| Fund | Weekly Amount | Four-week Equivalent |
|---|---:|---:|
| Emergency Fund | TSh 1,250 | TSh 5,000 |
| Office Operations | TSh 250 | TSh 1,000 |
| **Total** | **TSh 1,500** | **TSh 6,000** |

The weekly payment is one schedule and one or more receipts, allocated
proportionally into two separate financial accounts. The default split for a
TSh 1,500 payment is TSh 1,250 Emergency and TSh 250 Operations. The total and
Emergency share are group settings; Operations receives the remainder.

The Emergency and Operations allocations are stored on each receipt, so later
settings changes do not rewrite historical allocations.

## 4.2 Emergency-only Members

Emergency-only members (members without shares) contribute:

- TSh 5,000 per month by default; the monthly amount is configurable through
  contribution rules.
- The full amount goes into the Emergency Fund.
- They do not automatically purchase shares.
- They do not automatically contribute to Office Operations.
- They are not eligible for shareholder loans.

## 4.3 Contribution Tracking

The system must track:

- Expected contribution
- Actual amount paid
- Outstanding amount
- Payment date
- Contribution period
- Payment method
- Reference number
- Member and membership category

The system must support partial payments, late payments and advance payments.

Expected contributions must never be treated as actual cash received.
Each payment receipt records its fund allocations and can be individually
reversed without deleting its history.

# 5. Emergency Fund Management

The Emergency Fund supports members when challenges or emergencies occur.

## 5.1 Sources of Emergency Funds

The fund receives money from:

1. Share members: TSh 1,250 weekly.
2. Emergency-only members: TSh 5,000 monthly.

## 5.2 Emergency Disbursement

When a challenge or emergency occurs, money may be released from the Emergency Fund according to the group's approval rules.

Each disbursement must record:

- Beneficiary or affected member
- Reason for assistance
- Amount released
- Date
- Approving authority
- Person recording the transaction
- Supporting reference or document
- Transaction status

Emergency disbursements must be recorded as Emergency Fund expenses or assistance, not as loans.
The system must not automatically create a repayment obligation for an emergency beneficiary.

Assistance requests begin as pending. Only configured approvers may approve or
reject them; approval checks the current Emergency balance and makes the
disbursement effective. Rejected and pending requests do not reduce the
balance. Approved assistance can be reversed with an audit record.

## 5.3 Emergency Fund Balance

Emergency Balance = Actual Emergency Contributions Received − Approved Emergency Expenses − Approved Assistance

Pending or rejected disbursements must not reduce the available balance.

# 6. Office Operations Fund

The Office Operations Fund receives the remainder of each share member's
weekly payment (TSh 250 by default).

It is used for approved group administration and office expenses.

The system must track:

- Contributions received
- Expenses
- Expense categories
- Approvals
- Supporting documents
- Current balance

Office Operations funds must not be mixed with Emergency Fund or share capital.

# 7. Loan Management

## 7.1 Loan Eligibility

Loans are available to Share Members only.

Emergency-only members are not eligible for loans.

## 7.2 Loan Conditions

Loan eligibility is based on the member's share ownership and the group's approved lending rules.

The maximum loan-to-share ratio is configurable (initial value 100%).

Loan requests remain pending until an authorized approver approves them.
Approval checks both available share collateral and available Loan Fund cash.
The initial Loan Fund opening balance is TSh 0; capital must be recorded as a
separate Loan Fund transaction before it can support disbursements.

The configurable interest rate initially defaults to 5% flat per term.
Supported methods are flat per term and simple annual. The rate and method are
captured on each loan request; repayments cannot exceed remaining principal or
interest due.

Flat per term interest is principal × rate. Simple annual interest is
principal × annual rate × term months ÷ 12.

The system must track:

- Member
- Total share value
- Loan principal
- Interest rate
- Interest calculation method
- Total amount due
- Loan date
- Due date
- Repayment schedule
- Approval status
- Outstanding balance

## 7.3 Share Collateral

The system must preserve the member's actual share ownership when a loan is issued.

Maximum Eligible Loan = Total Recorded Share Value × Configured Loan-to-Share Ratio

Remaining Collateral Capacity = Maximum Eligible Loan − Outstanding Loan Principal

Principal repayments restore available collateral. Interest payments do not.

The system must prevent a member from receiving a loan above the approved eligibility limit.

## 7.4 Loan Repayments

Every repayment must be linked to a specific loan.

The system must separately record:

- Principal paid
- Interest paid
- Payment date
- Payment method
- Reference
- Recorded by

The system must calculate the remaining principal and interest balances and prevent accidental over-repayment.

# 8. Financial Separation

The system must maintain separate financial accounts.

| Account | Main Source | Main Purpose |
|---|---|---|
| Share Capital | Share purchases | Member ownership |
| Emergency Fund | Weekly and monthly contributions | Emergency assistance |
| Office Operations | Weekly TSh 250 contributions | Administration |
| Loan Fund | Allocated lending capital and loan recoveries | Lending activities |

Loan principal repayments, interest income and lending capital must be recorded separately in the financial ledger. Only approved Loan Fund expenses reduce Loan Fund cash.

Share capital must not automatically be treated as cash available for emergency expenses or lending.

# 9. Expense Management

All expenses must have:

- Transaction date
- Fund or account
- Category
- Amount
- Description
- Recorded by
- Approved by
- Supporting reference
- Status

Expenses must affect only the account to which they belong. New expenses are
pending until approved by an authorized role; only approved expenses reduce
balances. Rejected, pending and reversed expenses do not reduce balances.

# 10. Database Structure

Initial Google Sheets database: **Kikundi DB**

The implementation will use the following sheets:

1. Groups
2. Users
3. Members
4. Fund_Membership
5. Fund_Rules
6. Share_Transactions
7. Weekly_Contributions
8. Monthly_Contributions
9. Contribution_Payments
10. Loans
11. Loan_Repayments
12. Loan_Fund_Transactions
13. Emergency_Assistance
14. Expenses
15. Audit_Logs

## 10.1 Important Database Rules

- Fund_Membership must independently identify Emergency and Operations membership.
- Share ownership must be calculated from Share_Transactions.
- Emergency-only members must be identifiable without share ownership.
- Share member weekly payments must be allocated between Emergency and Operations.
- Emergency-only monthly payments must go entirely to Emergency.
- Loan records must only reference eligible share members.
- Emergency disbursements must be distinguishable from loans.
- Every transaction must belong to the correct group.
- Transaction records must not be silently deleted.
- One payment may allocate to multiple funds; actual allocations are stored
  in Contribution_Payments.
- Loan Fund capital and emergency assistance use dedicated ledgers.

## 10.2 Schema rollout and legacy data

Back up the spreadsheet before deploying schema changes. Deploy the Apps Script
and run `initDatabase()` to append the new headers and create the new sheets.
Existing groups without saved financial settings use the initial defaults
until an administrator saves group settings.

Existing share purchases retain their recorded amounts when the share price is
changed. Existing contribution schedules remain valid legacy records and are
classified by their Fund_Membership. New receipts record explicit allocations.
Older expense rows without an approval status remain treated as approved for
balance continuity. Existing active loans remain recorded as disbursed; groups
must reconcile Loan Fund capital against actual cash before approving further
loans.

# 11. Application Modules

The application will include:

1. Dashboard
2. Group Management
3. User and Role Management
4. Member Management
5. Share Management
6. Emergency Membership
7. Weekly Contributions
8. Monthly Contributions
9. Emergency Fund Management and assistance approvals
10. Office Operations
11. Loan Management and Loan Fund capital
12. Loan Repayments
13. Expense Management and approvals
14. Financial Reports
15. Audit Logs
16. System Settings

# 12. User Roles and Permissions

Initial roles:

- Super Admin
- Group Admin
- Treasurer
- Viewer

Permissions must be checked on the backend, not only hidden in the frontend.

Financial approvals, loan approvals, reversals and sensitive configuration
changes must be restricted to authorized users. Default loan approvers are
Super Admin, Group Admin and Treasurer. Default Emergency assistance approvers
are Group Admin and Treasurer. Groups may configure these role lists.

# 13. Reports

The system must provide:

- Member register
- Share ownership report
- Share purchase history
- Weekly contribution report
- Monthly Emergency contribution report
- Emergency Fund balance report
- Emergency assistance/disbursement report
- Office Operations report
- Annual financial statement
- Loan eligibility report
- Loan outstanding report
- Loan repayment report
- Expense report
- Overall financial summary

Reports must support date filters and export to CSV, PDF and printable HTML.

# 14. Technology Stack

| Component | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Hosting | GitHub Pages |
| Backend | Google Apps Script |
| Database | Google Sheets |
| Version Control | Git and GitHub |
| Apps Script Deployment | clasp |
| Reports | CSV, PDF, Printable HTML |

Business rules must be implemented in reusable backend services rather than scattered across frontend code or spreadsheet formulas.

# 15. Security and Data Integrity

The system must implement:

- Authentication and session management
- Backend role and permission checks
- Group-level data isolation
- Input validation
- Audit logging
- Duplicate payment prevention
- Transaction references
- Reversal instead of silent deletion
- Protection against concurrent financial updates
- Secure handling of user credentials

Passwords must never be stored as plain text.

The application must not trust user IDs, group IDs or roles submitted directly by the browser without validating the authenticated session.

# 16. Implementation Phases

**Phase 1 — Foundation**
- Create GitHub repository.
- Set up Google Sheets database.
- Configure Google Apps Script.
- Test backend connectivity.
- Establish authentication and group isolation.

**Phase 2 — Members and Shares**
- Group management.
- Member registration.
- Share purchases.
- Share ownership calculations.

**Phase 3 — Contributions and Funds**
- Emergency membership.
- Weekly share member contributions.
- Monthly Emergency-only contributions.
- Automatic fund allocation.
- Fund balance calculations.

**Phase 4 — Loans and Emergency Assistance**
- Loan eligibility.
- Loan applications and approvals.
- Loan disbursement and repayments.
- Emergency assistance approvals and disbursements.

**Phase 5 — Expenses and Reports**
- Office expenses.
- Emergency expenses.
- Financial reports.
- CSV and PDF exports.

**Phase 6 — Testing and Deployment**
- Permission testing.
- Financial calculation testing.
- Duplicate transaction testing.
- Multi-group isolation testing.
- Production deployment.

# 17. Confirmed Initial Policies

The initial settings use these confirmed values:

- Share price: TSh 5,000.
- Weekly payment: TSh 1,500; Emergency allocation TSh 1,250; Operations receives
  the remainder.
- Maximum loan-to-share ratio: 100%.
- Loan interest: configurable; initial rate 5% flat per term.
- Loan approvers: Super Admin, Group Admin and Treasurer.
- Emergency assistance approvers: Group Admin and Treasurer.
- Emergency assistance limit: none (0 means unlimited).
- Emergency-only waiting period: 0 months.
- Contribution weeks start Monday; monthly contributions are due at month-end.
- Initial Loan Fund capital: TSh 0, with subsequent capital recorded in the
  capital ledger.

Loan repayment duration is selected per request. These defaults are group
settings rather than hardcoded financial calculations.

---

**Document Version:** 1.2  
**Main Update:** Separate Emergency-only membership, shareholder contributions, fund allocation, shareholder-only loans and emergency assistance.