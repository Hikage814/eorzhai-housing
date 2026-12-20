/**
 * 修改資料時，自動把該列的「編輯時間」填成今天
 * 和 sheet-publish.gs 放在同一個 Apps Script 專案（網站資料試算表）
 * 部署步驟見 scripts/sheet-setup.md
 *
 * onEdit 是 Apps Script 的內建觸發條件，存檔就生效，不用另外設定。
 * 只有手動編輯（打字、貼上、下拉選單）會觸發，程式寫入的不會。
 */

const EDIT_TIME_HEADER = '編輯時間';
const EDIT_TIME_TABS = ['主題', '房間', '作品'];

function onEdit(e) {
  const range = e.range;
  const sheet = range.getSheet();
  if (EDIT_TIME_TABS.indexOf(sheet.getName()) < 0) return;

  const width = sheet.getLastColumn();
  if (width < 1) return;
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0];
  const column = headers.map(function (h) { return String(h).trim(); }).indexOf(EDIT_TIME_HEADER) + 1;
  if (!column) return;

  // 只改「編輯時間」本身時不覆蓋，才能手動指定日期
  if (range.getColumn() === column && range.getNumColumns() === 1) return;

  const first = Math.max(range.getRow(), 2); // 第 1 列是欄位名稱
  const count = range.getLastRow() - first + 1;
  if (count < 1) return;

  const timeZone = e.source.getSpreadsheetTimeZone();
  const todayText = Utilities.formatDate(new Date(), timeZone, 'yyyy-MM-dd');
  const today = Utilities.parseDate(todayText, timeZone, 'yyyy-MM-dd'); // 只留日期，不含時分

  const stamps = sheet.getRange(first, 1, count, width).getValues().map(function (row) {
    const hasData = row.some(function (v, i) { return i !== column - 1 && v !== ''; });
    return [hasData ? today : '']; // 整列清空時，日期一起清掉
  });
  sheet.getRange(first, column, count, 1).setValues(stamps);
}
