// 台北半馬進度表：位置分享（第 3 版，Siri 回報過點和抱怨）
// 到 script.google.com 新增一個專案，貼上這整段，部署成網頁應用程式（執行身分：我；存取權：所有人）。
// 更新程式：貼上後按「部署 → 管理部署作業 → 鉛筆（編輯）→ 版本選「新版本」→ 部署」，網址不會變。不要選「新增部署作業」。
// 第一支連上的手機會綁定這支腳本，之後只有那支手機能上傳。
// 要換手機或清掉紀錄：在編輯器上方選 reset，按「執行」。
// 存的只有賽道上的公里數和時間，沒有經緯度。

const GUN = Date.parse('2026-12-20T07:00:00+08:00');
const OPEN = Date.parse('2026-12-20T05:00:00+08:00');
const CLOSE = GUN + 4.5 * 3600000;
const TOTAL = 21.0975;
const FASTEST = 360; // 每公里最快秒數：比這還快就當作 Siri 聽錯
const CUTS = {'7.1': '08:15', '11.1': '08:49', '17.9': '09:47'};

// 不帶參數：朋友的畫面來讀進度。帶 k 和 km：Siri 捷徑回報過點。帶 k 和 say：傳一句話給朋友。後兩種都回一句話給 Siri 唸。
function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.km !== undefined) return say(siri(q));
  if (q.say !== undefined) return say(talk(q));
  const props = PropertiesService.getScriptProperties(), o = merged(props);
  o.v = 2;
  o.says = says(props);
  return out(o);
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
    if (body.del) { // 刪掉一句話，不動進度
      props.deleteProperty('say' + Number(body.del));
      return out({ok: true, says: says(props)});
    }
    delete body.key;
    body.at = Date.now();
    props.setProperty('data', JSON.stringify(body));
    return out({ok: true, v: 2, siri: list(props), says: says(props)});
  } finally {
    lock.releaseLock();
  }
}

function list(props) {
  return JSON.parse(props.getProperty('siri') || '[]');
}

// 抱怨一句存一格（指令碼屬性一格最多 9KB），和進度完全分開：[[時間, 文字], ...]
function says(props) {
  const all = props.getProperties();
  return Object.keys(all).filter(function (k) { return /^say\d+$/.test(k); })
    .map(function (k) { return [Number(k.slice(3)), all[k]]; })
    .sort(function (a, b) { return a[0] - b[0]; });
}

function talk(q) {
  const now = Date.now(), props = PropertiesService.getScriptProperties();
  const text = Array.from(String(q.say).replace(/\s+/g, ' ').trim()).slice(0, 100).join('');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const owner = props.getProperty('owner');
    if (!owner) return '手機還沒連線，沒有傳出';
    if (q.k !== token(owner)) return '網址不對，請重新複製';
    if (!text) return '沒聽到內容，沒有傳出';
    if (now < OPEN) return '測試成功，' + text + '。比賽當天五點起才會傳給朋友';
    if (now > CLOSE) return '比賽已經結束，沒有傳出';
    if (says(props).length >= 100) return '已經抱怨一百次了，沒有傳出';
    props.setProperty('say' + now, text);
    return '收到，' + text;
  } finally {
    lock.releaseLock();
  }
}

// 手機上傳的進度，加上手機還沒抓回去的 Siri 回報（手機抓過的會列在 seen，之後以手機為準）
function merged(props) {
  const d = JSON.parse(props.getProperty('data') || '{}');
  const seen = d.seen || [];
  const add = list(props).filter(function (p) { return seen.indexOf(p[1]) < 0; });
  delete d.seen;
  if (!add.length) return d;
  if (!d.ts) { d.start = 900; d.marked = false; d.pts = []; d.ts = Date.now(); delete d.test; }
  d.pts = d.pts || [];
  add.forEach(function (p) {
    if (p[0] > 0) d.pts.push([p[0], p[1], 'c']);
    else if (!d.marked || p[1] > d.start) { d.start = p[1]; d.marked = true; }
    d.at = Math.max(d.at || 0, GUN + p[1] * 1000);
  });
  return d;
}

function siri(q) {
  const now = Date.now(), km = Number(q.km), props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const owner = props.getProperty('owner');
    if (!owner) return '手機還沒連線，沒有記錄';
    if (q.k !== token(owner)) return '網址不對，請重新複製';
    if (q.km === '' || !(km >= 0 && km <= 21.1)) return '公里數不對，沒有記錄';
    const name = km === 0 ? '起跑' : km > 21 ? '完賽' : km + '公里';
    if (now < OPEN) return '測試成功，' + name + '。比賽當天五點起才會記錄';
    if (now > CLOSE) return '比賽已經結束，沒有記錄';
    if (now < GUN) return '還沒鳴槍，沒有記錄';

    const d = merged(props), s = Math.round((now - GUN) / 1000);
    const start = d.marked ? d.start : 900;
    const done = (d.pts || []).filter(function (p) { return p[2] === 'c' && p[1] >= (d.marked ? d.start : 0); })
      .reduce(function (m, p) { return Math.max(m, p[0]); }, 0);
    if (km === 0 && done > 0) return '已經起跑了，沒有更改';
    if (km > 0 && Math.abs(km - done) < 0.02) return name + '已經記過了';
    if (km > 0 && km < done) return '已經過' + done + '公里了，' + name + '沒有記錄';
    if (km > 0 && s - start < km * FASTEST) return '現在到' + name + '太快了，沒有記錄，請再說一次';

    const l = list(props);
    l.push([km, s]);
    props.setProperty('siri', JSON.stringify(l));
    if (km > 21) return '收到，完賽，恭喜';
    const cut = CUTS[String(km)];
    if (!cut) return '收到，' + name;
    const left = Math.floor((Date.parse('2026-12-20T' + cut + ':00+08:00') - now) / 60000);
    return '收到，' + name + (left >= 0 ? '，比關門早' + left + '分鐘' : '，已經超過關門時間');
  } finally {
    lock.releaseLock();
  }
}

// Siri 捷徑用的密碼，由手機的金鑰算出來，只能回報過點和傳話
function token(owner) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, owner + ':siri')
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 24);
}

function reset() {
  PropertiesService.getScriptProperties().deleteAllProperties();
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function say(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT);
}
