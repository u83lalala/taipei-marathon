// 台北半馬進度表：位置分享
// 到 script.google.com 新增一個專案，貼上這整段，部署成網頁應用程式（執行身分：我；存取權：所有人）。
// 第一支連上的手機會綁定這支腳本，之後只有那支手機能上傳。
// 要換手機或清掉紀錄：在編輯器上方選 reset，按「執行」。
// 存的只有賽道上的公里數和時間，沒有經緯度。

function doGet() {
  const d = PropertiesService.getScriptProperties().getProperty('data');
  return out(d ? JSON.parse(d) : {});
}

function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const owner = props.getProperty('owner');
    if (!body.key) return out({ok: false, err: 'key'});
    if (owner && owner !== body.key) return out({ok: false, err: 'owner'});
    if (!owner) props.setProperty('owner', body.key);
    delete body.key;
    body.at = Date.now();
    props.setProperty('data', JSON.stringify(body));
  } finally {
    lock.releaseLock();
  }
  return out({ok: true});
}

function reset() {
  PropertiesService.getScriptProperties().deleteAllProperties();
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
