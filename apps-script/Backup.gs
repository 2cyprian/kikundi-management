function dailyBackup() {
  const id = prop('SPREADSHEET_ID');
  const file = DriveApp.getFileById(id);
  const name = 'Kikundi Backups';
  const it = DriveApp.getFoldersByName(name);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(name);
  folder.addFile(file.makeCopy('Kikundi-' + new Date().toISOString()));
}