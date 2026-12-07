const CFG = {
  SHEETS: {
    Groups: ['group_id','group_name','created_at','status','settings_json'],
    Users: ['user_id','email','password_hash','role','group_id','status','created_at'],
    Members: ['member_id','group_id','full_name','phone','registration_date','status','notes'],
    Fund_Membership: ['membership_id','group_id','member_id','fund_type','contributor_category','contribution_frequency','contribution_amount','start_date','end_date','status'],
    Fund_Rules: ['rule_id','group_id','fund_type','contributor_category','frequency','amount','effective_from','effective_to','status'],
    Share_Transactions: ['txn_id','group_id','member_id','shares','amount','date','reference','recorded_by','status'],
    Weekly_Contributions: ['contribution_id','group_id','member_id','membership_id','contribution_period','expected_amount','paid_amount','payment_date','payment_method','reference','status','recorded_by','created_at','due_date','allocation_mode','allocation_emergency_amount','allocation_total_amount'],
    Monthly_Contributions: ['contribution_id','group_id','member_id','membership_id','contribution_period','expected_amount','paid_amount','payment_date','payment_method','reference','status','recorded_by','created_at','due_date','allocation_mode','allocation_emergency_amount','allocation_total_amount'],
    Contribution_Payments: ['payment_id','group_id','contribution_id','member_id','amount_paid','emergency_amount','operations_amount','payment_date','payment_method','reference','status','recorded_by','created_at'],
    Loans: ['loan_id','group_id','member_id','principal','interest_rate','total_due','loan_date','repayment_period','due_date','status','approved_by','interest_method','requested_at','disbursed_at','rejected_by','rejection_reason','reference'],
    Loan_Repayments: ['repayment_id','loan_id','group_id','member_id','payment_date','principal_paid','interest_paid','payment_method','reference','recorded_by','status'],
    Loan_Fund_Transactions: ['transaction_id','group_id','type','amount','date','source','reference','recorded_by','status','created_at'],
    Emergency_Assistance: ['assistance_id','group_id','beneficiary_member_id','reason','amount','requested_date','approval_status','approved_by','approved_at','rejection_reason','reference','recorded_by','status'],
    Expenses: ['expense_id','group_id','fund_category','date','amount','description','approval','recorded_by','reference','status','approval_status','approved_by','approved_at','rejection_reason'],
    Audit_Logs: ['log_id','timestamp','user_id','group_id','action','details']
  },
  SHARE_PRICE: 5000,
  TOKEN_TTL_MS: 8 * 60 * 60 * 1000
};

const DEFAULT_GROUP_FINANCIAL_SETTINGS = {
  share_price: 5000,
  weekly_total: 1500,
  weekly_emergency_amount: 1250,
  loan_to_share_percent: 100,
  loan_interest_rate: 5,
  loan_interest_method: 'flat_per_term',
  loan_approvers: ['super_admin', 'group_admin', 'treasurer'],
  emergency_approvers: ['group_admin', 'treasurer'],
  emergency_assistance_limit: 0,
  emergency_waiting_period_months: 0,
  loan_fund_opening_balance: 0,
  loan_fund_opening_source: '',
  weekly_start_day: 1,
  monthly_due_day: 31
};

function prop(k) {
  return PropertiesService.getScriptProperties().getProperty(k);
}