function getSheet(name) {
  return SpreadsheetApp.openById(
    PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')
  ).getSheetByName(name);
}
function rowsToObjects(sheet) {
  const v = sheet.getDataRange().getValues();
  const headers = v.shift();
  return v.map(r => Object.fromEntries(headers.map((h,i)=>[h,r[i]])));
}
function appendRow(sheetName, obj) {
  const sheet = getSheet(sheetName);
  const headers = sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0];
  const row = headers.map(h => obj[h] !== undefined ? obj[h] : '');
  sheet.appendRow(row);
}
function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function uuid() { return Utilities.getUuid(); }