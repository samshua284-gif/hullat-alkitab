/* اختبار 1.73: تنزيل كتاب من «نص نظيف» علّق التطبيق عند Hilal
   (بحث «الخنساء») — التجميع والتنضيد والحفظ وفتح الكتاب كانت كتلة
   متزامنة واحدة. الآن ورقة تقدم بزر «إخفاء» يعمل في الخلفية،
   ودفعات متنازلة، وإضافة لمكتبتي بإشعار، وإلغاء يعمل */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require(process.env.HOME + '/workspace/hullat-alkitab-app/deps/node_modules/jsdom');
const WWW = process.env.HOME + '/workspace/hullat-alkitab/app/assets/www';
let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ROOT = 'أعين ألا فابكي لصخر بدرة';
const PAGES = { [ROOT]: '== الفهرس ==\n' +
  Array.from({length: 120}, (_, i) => '* [[' + ROOT + '/قصيدة ' + (i + 1) + ']]').join('\n') };
for (let i = 1; i <= 120; i++)
  PAGES[ROOT + '/قصيدة ' + i] = '{{أبيات|بيت القصيدة رقم ' + i + ' هنا * وشطره الثاني يليه|' +
    'بيت ثان من القصيدة ' + i + ' * تتمته هنا}} متن نثري طويل يشرح القصيدة شرحًا وافيًا. '.repeat(4);

function boot(mem) {
  const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'file:///android_asset/www/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.scrollTo = function () {};
  w.Android = {
    storeGet: k => mem[k] || null,
    storeSet: (k, v) => { mem[k] = v; },
    readAsset: p => fs.readFileSync(path.join(WWW, p), 'utf8'),
    ttsStop: () => {}, setImmersive: () => {},
    fetchUrl: (url, cb) => {
      const q = new URL(url).searchParams;
      let data;
      if (q.get('list') === 'search')
        data = { query: { search: [{ title: ROOT, wordcount: 9000 }] } };
      else if (q.get('list') === 'allpages') {
        const prefix = q.get('apprefix');
        data = { query: { allpages: Object.keys(PAGES)
          .filter(t => t.indexOf(prefix) === 0).map(t => ({ title: t })) } };
      } else {
        const titles = (q.get('titles') || '').split('|');
        data = { query: { pages: titles.map(t => PAGES[t] != null
          ? { title: t, revisions: [{ slots: { main: { content: PAGES[t] } } }] }
          : { title: t, missing: true }) } };
      }
      setTimeout(() => w.HullatCallback(cb, true, JSON.stringify(data)), 15);
    }
  };
  for (const f of ['js/engine.js', 'js/epub.js', 'js/app.js', 'js/writer.js'])
    w.eval(fs.readFileSync(path.join(WWW, f), 'utf8'));
  return w;
}

(async () => {
  const mem = {};
  const w = boot(mem), d = w.document;
  d.querySelector('[data-view="search"]').click();
  d.getElementById('wsQuery').value = 'الخنساء';
  d.getElementById('wsGo').click();
  await sleep(60);
  const card = d.querySelector('#wsResults .result');
  ok(!!card, 'نتيجة بحث «الخنساء» ظهرت');
  card.click();
  await sleep(30);
  ok(d.getElementById('sheet').classList.contains('on') &&
     d.getElementById('dlHide') && d.getElementById('dlCancel'),
     'ورقة تنزيل فيها «إخفاء» و«إلغاء التنزيل»');
  d.getElementById('dlHide').click();
  await sleep(10);
  ok(d.getElementById('dlBgBar').style.display === 'flex' &&
     d.getElementById('dlBgLabel').textContent.includes('في الخلفية'),
     'أُخفيت الورقة وشريط التنزيل في الخلفية ظاهر بتقدمه');
  /* استعمال التطبيق أثناء التنزيل: تبويبات تفتح */
  d.querySelector('[data-view="settings"]').click();
  await sleep(10);
  ok(d.getElementById('view-settings').classList.contains('on') ||
     d.querySelector('[data-view="settings"]').classList.contains('on'),
     'استعمل الإعدادات أثناء التنزيل بلا تعليق');
  d.querySelector('[data-view="home"]').click();
  /* إخفاء الشريط نفسه ثم إعادته */
  d.getElementById('dlBgHide').click();
  ok(d.getElementById('dlBgBar').style.display === 'none' &&
     d.getElementById('dlBgMini').style.display === 'block',
     'شريط الخلفية يُخفى وزر «تنزيل جارٍ» باقٍ');
  d.getElementById('dlBgMini').click();
  ok(d.getElementById('dlBgBar').style.display === 'flex',
     'نقرة «تنزيل جارٍ» أعادت الشريط');
  /* انتظر الاكتمال */
  let book = null;
  for (let i = 0; i < 200 && !book; i++) {
    await sleep(50);
    const books = JSON.parse(mem['hullat.books'] || '[]');
    book = books.find(b => b.title === ROOT);
  }
  ok(!!book && book.html.includes('بيت القصيدة رقم 1 ') &&
     book.html.includes('بيت القصيدة رقم 120'),
     'اكتمل في الخلفية وأُضيف لمكتبتي كاملًا بصفحاته ١٢٠');
  ok(d.getElementById('dlBgLabel').textContent.includes('أُضيف') &&
     d.getElementById('dlBgShow').textContent === 'مكتبتي',
     'إشعار اكتمال واضح بزر «مكتبتي»');
  d.getElementById('dlBgShow').click();
  await sleep(20);
  ok(d.body.textContent.includes(ROOT), 'الكتاب ظاهر في مكتبتي');

  /* إلغاء تنزيل ثانٍ من الشريط */
  d.querySelector('[data-view="search"]').click();
  d.getElementById('wsQuery').value = 'الخنساء';
  d.getElementById('wsGo').click();
  await sleep(60);
  d.querySelector('#wsResults .result').click();
  await sleep(30);
  d.getElementById('dlHide').click();
  await sleep(10);
  d.getElementById('dlBgCancel').click();
  await sleep(300);
  const books2 = JSON.parse(mem['hullat.books'] || '[]')
    .filter(b => b.title === ROOT);
  ok(books2.length === 1, 'إلغاء التنزيل من الشريط لم يُضف نسخة ثانية');

  console.log(fail ? ('FAILURES ' + fail) : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
