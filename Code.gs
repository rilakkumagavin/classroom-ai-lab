// 僅供本人使用的教學副本，請勿放入個資。
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = book.getSheetByName('練習') || book.insertSheet('練習');
  if (!sheet.getLastRow()) sheet.getRange(1,1,5,3).setValues([
    ['座號','出席','國語'],[1,'到校',false],[2,'未到',false],[3,'請假',false],[4,'到校',false]
  ]);
  PropertiesService.getScriptProperties().setProperty('book',book.getId());
}
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index').setTitle('我的點名練習');
}
function range_() {
  const id = PropertiesService.getScriptProperties().getProperty('book');
  if (!id) throw new Error('請先執行 setup');
  return SpreadsheetApp.openById(id).getSheetByName('練習').getRange('B2:C5');
}
function loadClass() {
  return range_().getValues();
}
function saveClass(rows) {
  if (!Array.isArray(rows) || rows.length !== 4 || !rows.every(r =>
    Array.isArray(r) && r.length === 2 && ['到校','未到','請假'].includes(r[0]) && typeof r[1] === 'boolean'
  )) throw new Error('請檢查四筆出席與作業格式');
  range_().setValues(rows);
  return '已儲存，請重新整理核對。';
}
