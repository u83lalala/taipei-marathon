// 台北半馬進度表：行前清單和 Google 試算表同步
// 貼到試算表的「擴充功能 → Apps Script」，部署成網頁應用程式（執行身分：我；存取權：所有人）。
// 試算表需要兩個分頁：
//   項目列表：分類 | 項目順序 | 內容 | 勾選
//   分類列表：分類順序 | 分類

const ITEMS = '項目列表';
const CATS = '分類列表';

// App 讀取清單
function doGet() {
  return out(read());
}

// App 上傳整份清單（覆蓋「項目列表」，不動「分類列表」）
function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(ITEMS);
    const rows = (body.items || []).map(x => [String(x.cat), Number(x.order) || 0, String(x.text), !!x.done]);
    const last = sh.getLastRow();
    if (last > 1) {
      sh.getRange(2, 1, last - 1, 4).clearContent();
      sh.getRange(2, 4, last - 1, 1).removeCheckboxes();
    }
    if (rows.length) {
      sh.getRange(2, 1, rows.length, 4).setValues(rows);
      sh.getRange(2, 4, rows.length, 1).insertCheckboxes();
    }
    stamp();
  } finally {
    lock.releaseLock();
  }
  return out(read());
}

// 直接在試算表裡修改時，記下修改時間，App 下次打開就會更新
function onEdit() {
  stamp();
}

function stamp() {
  PropertiesService.getScriptProperties().setProperty('rev', String(Date.now()));
}

function read() {
  const ss = SpreadsheetApp.getActive();
  const cats = ss.getSheetByName(CATS).getDataRange().getValues().slice(1)
    .filter(r => String(r[1]).trim() !== '')
    .sort((a, b) => (Number(a[0]) || 0) - (Number(b[0]) || 0))
    .map(r => String(r[1]).trim());
  const items = ss.getSheetByName(ITEMS).getDataRange().getValues().slice(1)
    .filter(r => String(r[2]).trim() !== '')
    .map(r => ({cat: String(r[0]).trim(), order: Number(r[1]) || 0, text: String(r[2]).trim(), done: r[3] === true}));
  const rev = Number(PropertiesService.getScriptProperties().getProperty('rev') || 0);
  return {rev, cats, items};
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
