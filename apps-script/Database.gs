function ss() {
  return SpreadsheetApp.openById(prop('SPREADSHEET_ID'));
}
function sheet(name) { return ss().getSheetByName(name); }

function rows(name) {
  const sh = sheet(name);
  const v = sh.getDataRange().getValues();
  if (!v.length) return [];
  const head = v.shift();
  return v.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

function findRecord(name, idField, idValue) {
  return rows(name).find(r => String(r[idField]) === String(idValue)) || null;
}

function isActiveLedgerEntry(record) {
  return !['void', 'reversed', 'cancelled'].includes(String(record.status || '').toLowerCase());
}

function append(name, obj) {
  const sh = sheet(name);
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(head.map(h => obj[h] !== undefined ? obj[h] : ''));
}

function updateRow(name, idField, idValue, patch) {
  const sh = sheet(name);
  const data = sh.getDataRange().getValues();
  const head = data[0];
  const idCol = head.indexOf(idField);
  for (let r = 1; r < data.length; r++) {
    if (String(data[r][idCol]) === String(idValue)) {
      Object.entries(patch).forEach(([k, v]) => {
        const c = head.indexOf(k);
        if (c >= 0) sh.getRange(r + 1, c + 1).setValue(v);
      });
      return true;
    }
  }
  return false;
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); }
  finally { lock.releaseLock(); }
}

function uuid(prefix) { return (prefix || '') + Utilities.getUuid(); }

function initDatabase() {
  const book = ss();
  Object.entries(CFG.SHEETS).forEach(([name, headers]) => {
    let sh = book.getSheetByName(name) || book.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length)
      .setValues([headers]).setFontWeight('bold').setBackground('#e8eeea');
    sh.setFrozenRows(1);
  });
}

function seedDemo() {
  const secret = prop('SESSION_SECRET');
  // Admin user
  append('Users', {
    user_id: 'u-admin', email: 'admin@kikundi.tz',
    password_hash: hashPassword('change-me', secret),
    role: 'super_admin', group_id: 'g1', status: 'active',
    created_at: new Date().toISOString()
  });
  // Group
  append('Groups', {
    group_id: 'g1', group_name: 'Umoja Family',
    created_at: new Date().toISOString(), status: 'active', settings_json: '{}'
  });
  // Default rules
  const defaults = [
    { fund_type: 'emergency',  contributor_category: 'family', frequency: 'weekly',  amount: 1250 },
    { fund_type: 'operations', contributor_category: 'family', frequency: 'weekly',  amount: 250  },
    { fund_type: 'emergency',  contributor_category: 'other',  frequency: 'monthly', amount: 5000 }
  ];
  defaults.forEach(r => append('Fund_Rules', {
    rule_id: uuid('RULE-'), group_id: 'g1',
    fund_type: r.fund_type, contributor_category: r.contributor_category,
    frequency: r.frequency, amount: r.amount,
    effective_from: new Date().toISOString().slice(0,10),
    effective_to: '', status: 'active'
  }));
}