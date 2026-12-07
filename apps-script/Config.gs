const CFG = {
  SHEETS: {
    Groups: ['group_id','group_name','created_at','status','settings_json'],
    Users: ['user_id','email','password_hash','role','group_id','status','created_at'],
    Members: ['member_id','group_id','full_name','phone','registration_date','status','notes'],
    Fund_Membership: ['membership_id','group_id','member_id','fund_type','contributor_category','contribution_frequency','contribution_amount','start_date','end_date','status'],
    Fund_Rules: ['rule_id','group_id','fund_type','contributor_category','frequency','amount','effective_from','effective_to','status'],
    Share_Transactions: ['txn_id','group_id','member_id','shares','amount','date','reference','recorded_by','status'],
    Weekly_Contributions: ['contribution_id','group_id','member_id','membership_id','contribution_period','expected_amount','paid_amount','payment_date','payment_method','reference','status','recorded_by','created_at'],
    Monthly_Contributions: ['contribution_id','group_id','member_id','membership_id','contribution_period','expected_amount','paid_amount','payment_date','payment_method','reference','status','recorded_by','created_at'],
    Loans: ['loan_id','group_id','member_id','principal','interest_rate','total_due','loan_date','repayment_period','due_date','status','approved_by'],
    Loan_Repayments: ['repayment_id','loan_id','group_id','member_id','payment_date','principal_paid','interest_paid','payment_method','reference','recorded_by','status'],
    Expenses: ['expense_id','group_id','fund_category','date','amount','description','approval','recorded_by','reference','status'],
    Audit_Logs: ['log_id','timestamp','user_id','group_id','action','details']
  },
  SHARE_PRICE: 5000,
  TOKEN_TTL_MS: 8 * 60 * 60 * 1000
};

function prop(k) {
  return PropertiesService.getScriptProperties().getProperty(k);
}