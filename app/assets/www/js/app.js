/* حُلّة الكتاب — منطق التطبيق (المكتبة، القارئ، البحث، الصناعة، التصحيح، الصوت، OCR) */
(function () {
  'use strict';
  var E = window.HullatEngine, EP = window.HullatEpub;
  var $ = function (id) { return document.getElementById(id); };
  /* 1.59: النصوص الكبيرة (HTML الكتب والتصحيحات ومسودات الكاتب
     بصورها) ملفات مستقلة في ذاكرة التطبيق، لا في سجل التفضيلات
     الواحد: كان السجل يحمل مكتبته كلها (التاريخ الكبير وصيد الخاطر
     والمنضّد من التحويل…) فيُقرأ ويُفكّ عند كل بدء ويُكتب كله عند
     كل حفظ تقدّم/إعداد، فعلّقت المكتبة ولم تفتح الكتب. التفضيلات
     الآن فهارس صغيرة فقط، وHTML الكتاب يُقرأ وحده عند فتحه. */
  function blobOK() {
    return !!(window.Android && Android.blobPut && Android.blobGet);
  }
  function blobPut(name, text) {
    try { return blobOK() && Android.blobPut(name, text); }
    catch (e) { return false; }
  }
  function blobGet(name) {
    try { return blobOK() ? Android.blobGet(name) : null; }
    catch (e) { return null; }
  }
  function blobDelete(name) {
    try { if (window.Android && Android.blobDelete) Android.blobDelete(name); }
    catch (e) {}
  }
  var store = {
    get: function (k, d) {
      try {
        if (k === 'drafts' && blobOK()) {
          var bv = blobGet('drafts');
          if (bv) return JSON.parse(bv);
          var old = Android.storeGet('hullat.drafts');
          if (old) { /* ترحيل المسودات لملفها مؤجل لنبضة خلفية (1.60):
                        كتابة ملفها بصورها لا تجمّد فتح «اكتب كتابك» */
            setTimeout(function () {
              if (store._draftsSaved) return;
              if (blobPut('drafts', old) && Android.storeRemove)
                Android.storeRemove('hullat.drafts');
            }, 250);
            return JSON.parse(old);
          }
          return d;
        }
        if (window.Android && Android.storeGet) {
          var v = Android.storeGet('hullat.' + k);
          return v ? JSON.parse(v) : d;
        }
        var v2 = localStorage.getItem('hullat.' + k);
        return v2 ? JSON.parse(v2) : d;
      } catch (e) { return d; }
    },
    set: function (k, v) {
      try {
        var s = JSON.stringify(v);
        if (k === 'drafts' && blobOK()) {
          store._draftsSaved = true;
          if (blobPut('drafts', s)) return;
        }
        if (window.Android && Android.storeSet) { Android.storeSet('hullat.' + k, s); return; }
        localStorage.setItem('hullat.' + k, s);
      } catch (e) { toast('ذاكرة التطبيق ممتلئة؛ احذف كتابًا من مكتبتك'); }
    }
  };
  var FONT_BASE = 20, FONT_MIN = 14, FONT_MAX = 44; /* 70%–220% من الأساس */
  var settings = store.get('settings', { theme: 'desert', font: FONT_BASE });
  /* فصل تام: theme سمة التطبيق (المكتبة والتبويبات والإعدادات) وreadTheme سمة
     صفحة القراءة فقط؛ ليلي/أبيض وأسود في القارئين لا يغيّران بقية التطبيق */
  if (!settings.readTheme) {
    if (settings.theme === 'night' && settings.prevTheme) {
      /* ترحيل من 1.5: الليلي جاء من زر القارئ، فيعود التطبيق لسمته */
      settings.readTheme = 'night';
      settings.prevReadTheme = settings.prevTheme;
      settings.theme = settings.prevTheme;
    } else settings.readTheme = settings.theme || 'desert';
  }
  delete settings.prevTheme;
  delete settings.widenText; /* «توسيع النص» حُذف كليًا بأمر Hilal (1.37) */
  settings.font = Math.min(FONT_MAX, Math.max(FONT_MIN, +settings.font || FONT_BASE));
  var userBooks = store.get('books', []);       // [{id,title,author,html,book}]
  var progress = store.get('progress', {});     // id -> {ratio, chapter, ts}
  var bookmarks = store.get('bookmarks', []);   // [{bookId,chapter,label,ratio}]
  var overrides = store.get('overrides', {});   // id -> html مصحّح
  var customTitles = store.get('customTitles', {}); // id -> اسم اختاره في مكتبته (1.21)
  /* ترحيل 1.59 مرة واحدة: HTML كل كتاب وتصحيحه لملفه، ويبقى في
     التفضيلات فهرس صغير (العنوان والمؤلف) وعلَم التصحيح وحده.
     إن فشلت كتابة ملف بقي النص في مكانه فلا يضيع كتاب. */
  function bookBlob(id) { return 'book-' + id; }
  function overrideBlob(id) { return 'ov-' + id; }
  function persistBooks() {
    store.set('books', userBooks.map(function (b) {
      /* لا يُسقط HTML من السجل إلا إن كُتب ملفه فعلًا (_blobbed)؛
         إسقاطه قبلها أو عند فشل كتابته فقدٌ للكتاب (1.60) */
      if (!blobOK() || !b.html || !b._blobbed) {
        if (!b._blobbed) return b;
        var keep = {};
        Object.keys(b).forEach(function (k) {
          if (k !== '_blobbed') keep[k] = b[k];
        });
        return keep;
      }
      var copy = {};
      Object.keys(b).forEach(function (k) {
        if (k !== 'html' && k !== '_blobbed') copy[k] = b[k];
      });
      return copy;
    }));
  }
  function persistOverrides() {
    if (!blobOK()) { store.set('overrides', overrides); return; }
    var idx = {};
    Object.keys(overrides).forEach(function (id) {
      /* تصحيح لم يُرحَّل بعد يبقى نصه في السجل، لا علَمًا وحده */
      idx[id] = typeof overrides[id] === 'string' ? overrides[id] : true;
    });
    store.set('overrides', idx);
  }
  function setBookHtml(entry, html) {
    if (blobOK() && blobPut(bookBlob(entry.id), html)) {
      delete entry.html; entry._blobbed = true;
    } else { entry.html = html; delete entry._blobbed; }
  }
  function clearOverride(id) {
    delete overrides[id]; blobDelete(overrideBlob(id)); persistOverrides();
  }
  /* 1.60: الترحيل لا يجمّد البدء أبدًا. في 1.59 كان متزامنًا كله
     قبل أول رسم: كتابة ملف كل كتاب وتصحيح ومسودة دفعة واحدة ثم
     كتابة سجل التفضيلات الضخم، فتجمّد التطبيق تمامًا على هاتف
     Hilal الضعيف بمكتبته الكبيرة. الآن: التطبيق يفتح ويرسم مكتبته
     أولًا، والترحيل دفعات صغيرة بخلفية الواجهة (كتاب واحد في كل
     نبضة) تتنازل للمس والرسم بينها. الكتاب قبل ترحيله يُفتح من
     نصه في الذاكرة كما هو، وإن أُغلق التطبيق أو فشلت كتابة ملف
     بقي النص في مكانه القديم سالمًا ويُستأنف الترحيل في البدء
     التالي — لا خطوة متزامنة ثقيلة عند البدء. */
  var migrationQueue = [], migrationChanged = false, migrationTimer = null;
  function queueMigration() {
    if (!blobOK()) return;
    userBooks.forEach(function (b) {
      if (b.html) migrationQueue.push({ book: b });
    });
    Object.keys(overrides).forEach(function (id) {
      if (typeof overrides[id] === 'string')
        migrationQueue.push({ override: id });
    });
    if (migrationQueue.length)
      migrationTimer = setTimeout(migrationStep, 250);
  }
  function migrationStep() {
    migrationTimer = null;
    var job = migrationQueue.shift();
    if (!job) {
      if (migrationChanged) {
        migrationChanged = false;
        persistBooks(); persistOverrides();
      }
      return;
    }
    try {
      if (job.book) {
        if (job.book.html && blobPut(bookBlob(job.book.id), job.book.html)) {
          delete job.book.html; job.book._blobbed = true;
          migrationChanged = true;
        }
      } else if (typeof overrides[job.override] === 'string' &&
          blobPut(overrideBlob(job.override), overrides[job.override])) {
        overrides[job.override] = true; migrationChanged = true;
      }
    } catch (e) { /* فشل ملف واحد لا يوقف الترحيل ولا يمسّ الكتاب */ }
    migrationTimer = setTimeout(migrationStep, 16);
  }
  queueMigration();

  var BUNDLED = [
    { id: 'maqamat', title: 'مقامات بديع الزمان الهمذاني', author: 'أبو الفضل الهمذاني', meta: '51 مقامة · 170 صفحة', asset: 'books/maqamat.html', cls: 'c1', cover: 'مقامات<br>الهمذاني' },
    { id: 'shamail', title: 'الشمائل المحمدية', author: 'الإمام الترمذي', meta: '57 بابًا · 168 صفحة', asset: 'books/shamail.html', cls: 'c2', cover: 'الشمائل<br>المحمدية' }
  ];

  /* ---------- جسر أندرويد / بدائل سطح المكتب للاختبار ---------- */
  var cbSeq = 0, callbacks = {};
  window.HullatCallback = function (id, ok, payload) {
    var cb = callbacks[id]; delete callbacks[id];
    if (cb) cb(ok, payload);
  };
  function bridgeCall(method, args, cb) {
    if (window.Android && Android[method]) {
      var id = 'cb' + (++cbSeq);
      if (cb) callbacks[id] = cb;
      Android[method].apply(Android, args.concat(cb ? [id] : []));
      return true;
    }
    return false;
  }
  function fetchText(url, cb) {
    if (bridgeCall('fetchUrl', [url], cb)) return;
    fetch(url).then(function (r) { return r.text(); })
      .then(function (t) { cb(true, t); })
      .catch(function (e) { cb(false, String(e)); });
  }
  function readAsset(path, cb) {
    if (window.Android && Android.readAsset) { cb(true, Android.readAsset(path)); return; }
    fetch(path).then(function (r) { return r.text(); })
      .then(function (t) { cb(true, t); }).catch(function (e) { cb(false, String(e)); });
  }
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.style.display = 'block';
    /* لا يحجب شريط التحويل في الخلفية ولا يحجبه (1.65) */
    var bgBar = $('ocrBgBar');
    t.style.bottom = (bgBar && bgBar.style.display !== 'none') ? '122px' : '68px';
    clearTimeout(t._h); t._h = setTimeout(function () { t.style.display = 'none'; }, 3400);
  }
  function saveFile(name, mime, base64, share) {
    if (bridgeCall(share ? 'shareFile' : 'saveToDownloads', [name, mime, base64], function (ok, msg) { toast(msg); })) return;
    var bin = atob(base64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: mime }));
    a.download = name; a.click();
    toast('حُفظ الملف: ' + name);
  }
  function textToBase64(text) { return EP.toBase64(EP.utf8(text)); }

  /* ---------- التنقل ---------- */
  var currentView = 'home';
  /* 1.18: أشرطة النظام تتبع أشرطة التطبيق في القارئين — نقرة
     الإخفاء تخفي شريطي النظام العلوي والسفلي معها (وضع غامر)،
     ونقرة الإظهار أو الخروج من القارئ تعيدهما. شريط تبويبات
     التطبيق مخفي في القارئ كله أصلًا في show(). */
  function syncSystemBars() {
    var hidden = (currentView === 'reader' &&
                    $('view-reader').classList.contains('immersive')) ||
                 (currentView === 'pdf' &&
                    $('view-pdf').classList.contains('immersive'));
    if (window.Android && Android.setImmersive) Android.setImmersive(!!hidden);
  }
  function toggleImmersive(id) {
    $(id).classList.toggle('immersive');
    syncSystemBars();
    /* ارتفاع صفحة كتاب الكاتب يتغير مع الأشرطة: إعادة ملاءمة (1.20) */
    if (id === 'view-reader' && typeof paged !== 'undefined' && paged) {
      fitPagedPages();
      setTimeout(fitPagedPages, 320);
    }
  }
  function show(view) {
    currentView = view;
    ['home', 'search', 'make', 'write', 'settings', 'reader', 'pdf'].forEach(function (v) {
      $('view-' + v).classList.toggle('on', v === view);
    });
    $('mainNav').style.display = (view === 'reader' || view === 'pdf') ? 'none' : 'flex';
    document.querySelectorAll('#mainNav button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.view === view);
    });
    window.scrollTo(0, 0);
    if (view === 'settings' && typeof refreshSaveFolder === 'function')
      refreshSaveFolder();
    if (view === 'write' && window.HullatWriterInit) HullatWriterInit();
    syncSystemBars();
  }
  document.querySelectorAll('#mainNav button').forEach(function (b) {
    b.onclick = function () { show(b.dataset.view); };
  });
  window.HullatBack = function () {
    if ($('sheet').classList.contains('on')) { closeSheet(); return true; }
    if (currentView === 'reader') { closeReader(); return true; }
    if (currentView === 'pdf') { closePdf(); return true; }
    if (currentView !== 'home') { show('home'); return true; }
    return false;
  };

  /* ---------- المكتبة ---------- */
  /* غلاف مربع المكتبة: العنوان كاملًا مهما طال (1.42: «الجمل في اللغه»
     كان يظهر «الجمل في» فقط لأن الغلاف أخذ أول كلمتين) — خطه يصغر
     تلقائيًا بطول العنوان ويلتف أسطرًا داخل المربع */
  function coverTitle(t, icon) {
    var len = String(t).length;
    var size = len <= 12 ? 13 : len <= 20 ? 11.5 : len <= 32 ? 10 :
      len <= 48 ? 9 : 8;
    if (icon) size = Math.max(8, size - 1);
    return (icon ? icon + '<br>' : '') +
      '<span style="font-size:' + size + 'px">' + E.esc(t) + '</span>';
  }
  function allBooks() {
    /* الاسم الذي اختاره في مكتبته (1.21) يظهر في البطاقة و«أكمل
       قراءتك» والقارئ، ولا يمسّ مسودة الكاتب ولا أصل الكتاب */
    var bundled = BUNDLED.map(function (b) {
      var t = customTitles[b.id] || b.title;
      return { id: b.id, title: t, author: b.author, meta: b.meta, asset: b.asset,
        cls: b.cls,
        cover: customTitles[b.id] ? coverTitle(t) : b.cover };
    });
    return bundled.concat(userBooks.map(function (b, i) {
      var t = customTitles[b.id] || b.title;
      if (b.kind === 'pdf') return {
        id: b.id, title: t, author: b.author || 'كتاب مستورد',
        meta: 'PDF · ' + E.toArabicDigits(b.pages || 0) + ' صفحة', cls: 'cpdf',
        cover: coverTitle(t, '📕'),
        user: true, kind: 'pdf', pages: b.pages
      };
      return { id: b.id, title: t, author: b.author || '', meta: 'من مكتبتي', cls: 'c' + (3 + (i % 4)), cover: coverTitle(t), user: true };
    }));
  }
  function renderLibrary(filter) {
    var grid = $('libGrid'); grid.innerHTML = '';
    allBooks().filter(function (b) {
      return !filter || (b.title + ' ' + b.author).indexOf(filter) >= 0;
    }).forEach(function (b) {
      var d = document.createElement('div'); d.className = 'book';
      d.innerHTML = '<div class="bookcover ' + b.cls + '">' + b.cover + '</div>' +
        '<div class="bt">' + E.esc(b.title) + '</div><div class="ba">' + E.esc(b.author) + '</div>' +
        (b.meta ? '<div class="ba">' + E.esc(b.meta) + '</div>' : '') +
        '<button class="menubtn" aria-label="خيارات الكتاب">⋮</button>';
      d.onclick = function () { openBook(b.id); };
      d.oncontextmenu = function (ev) { ev.preventDefault(); bookMenu(b); return false; };
      var mb = d.querySelector('.menubtn');
      if (mb) mb.onclick = function (ev) { ev.stopPropagation(); bookMenu(b); };
      grid.appendChild(d);
    });
    if (!grid.children.length) grid.innerHTML = '<p class="note">لا كتاب يطابق البحث.</p>';
    renderContinue();
  }
  function renderContinue() {
    var box = $('continueBox');
    var last = null;
    Object.keys(progress).forEach(function (id) {
      if (!last || progress[id].ts > progress[last].ts) last = id;
    });
    var book = last && allBooks().filter(function (b) { return b.id === last; })[0];
    if (!book || !progress[last] || progress[last].ratio < 0.01) { box.innerHTML = ''; return; }
    var pct = Math.round(progress[last].ratio * 100);
    box.innerHTML = '<h2 class="sec"><span class="orn">✦</span> أكمل قراءتك</h2>' +
      '<div class="feat"><div class="t">' + E.esc(book.title) + '</div>' +
      '<div class="a">' + E.esc(book.author) + (book.meta ? ' · ' + E.esc(book.meta) : '') + '</div>' +
      '<div class="prog"><i style="width:' + pct + '%"></i></div>' +
      '<div class="pl">قرأت ' + E.toArabicDigits(pct) + '٪ من الكتاب</div>' +
      '<button class="btn" id="continueBtn">أكمل القراءة</button></div>';
    $('continueBtn').onclick = function () { openBook(book.id); };
  }
  $('libSearch').addEventListener('input', function () { renderLibrary(this.value.trim()); });

  function bookMenu(b) {
    var items = '<h3>' + E.esc(b.title) + '</h3>' +
      '<div class="item" data-act="open">فتح الكتاب</div>' +
      '<div class="item" data-act="rename">✏️ تغيير الاسم</div>' +
      '<div class="item" data-act="savepdf">💾 حفظ الكتاب في الهاتف بصيغة PDF</div>' +
      '<div class="item" data-act="marks">🔖 علاماتي في هذا الكتاب (' +
        E.toArabicDigits(bookmarks.filter(function (m) { return m.bookId === b.id; }).length) + ')</div>' +
      (b.kind === 'pdf' ? '<div class="item" data-act="ocr">قراءة صفحاته وتحويلها كتابًا منضّدًا</div>' :
        '<div class="item" data-act="share">مشاركة نسخة HTML</div>') +
      (b.user ? '<div class="item" data-act="del">حذف من مكتبتي</div>' : '') +
      (overrides[b.id] ? '<div class="item" data-act="reset">إلغاء تصحيحاتي واستعادة الأصل</div>' : '');
    openSheet(items, function (sheet) {
      sheet.querySelectorAll('.item').forEach(function (it) {
        it.onclick = function () {
          if (it.dataset.act === 'rename') { renameBook(b); return; }
          closeSheet();
          if (it.dataset.act === 'open') openBook(b.id);
          if (it.dataset.act === 'savepdf') saveBookPdfToPhone(b);
          if (it.dataset.act === 'marks') openBookmarks(b, null);
          if (it.dataset.act === 'ocr') convertPdfToTypeset(b);
          if (it.dataset.act === 'share') withBookHtml(b.id, function (html) {
            /* HTML المحفوظ لكاتب يخرج بسكربت ملاءمة صفحاته كـPDF،
               فلا تُقصّ آخر أبياته عند فتحه خارج التطبيق (1.48) */
            saveFile(b.title + '.html', 'text/html',
              textToBase64(isWriterHtml(html) ? E.printFitHTML(html) : html), true);
          });
          if (it.dataset.act === 'del') confirmDeleteBook(b);
          if (it.dataset.act === 'reset') {
            clearOverride(b.id); toast('استُعيد النص الأصلي');
          }
        };
      });
    });
  }
  /* حفظ الكتاب في الهاتف بصيغة PDF من قائمة مكتبتي (1.26):
     المستورد PDF تُحفظ نسخته الأصلية ملفًا كما هي، وغيره (مكتوب
     الكاتب والمنضّد والمدمج) يُولَّد PDF من نسخته المنضّدة نفسها
     كالتنضيد صفحاتٍ بلا فراغات (printFitHTML لصفحات الكاتب 1.22،
     ونسخته المصحّحة إن وجدت)، باسم الكتاب في مكتبته. أول مرة
     يختار مجلد الحفظ فيُحفظ في التطبيق، وكل كتاب بعده يُحفظ
     تلقائيًا في المجلد نفسه دون سؤال مع إعلان الحفظ، وإن تعذّر
     الوصول للمجلد المحفوظ ظهر اختيار المجلد من جديد (1.26). */
  function saveBookPdfToPhone(b) {
    toast('جارٍ حفظ «' + b.title + '» بصيغة PDF…');
    if (b.kind === 'pdf') {
      if (!bridgeCall('saveImportedPdf', [b.id, b.title],
          function (ok, msg) { toast(msg); }))
        toast('حفظ PDF يعمل داخل التطبيق على الهاتف');
      return;
    }
    withBookHtml(b.id, function (html) {
      if (!html) { toast('تعذّر فتح الكتاب لحفظه'); return; }
      if (!bridgeCall('saveHtmlPdf', [E.printFitHTML(html), b.title],
          function (ok, msg) { toast(msg); })) {
        var w = window.open('', '_blank');
        w.document.write(E.printFitHTML(html)); w.document.close(); w.print();
      }
    });
  }
  /* تغيير اسم الكتاب في مكتبته (1.21): حقل فيه الاسم الحالي،
     والحفظ يثبّته فورًا ويبقى بعد إغلاق التطبيق وفتحه، ويظهر في
     البطاقة و«أكمل قراءتك» والقارئ. كتاب الكاتب: مسودته لا تُمسّ،
     واسم فارغ لا يُحفظ. */
  function renameBook(b) {
    openSheet('<h3>✏️ تغيير الاسم</h3>' +
      '<input type="text" id="renameInput" style="width:100%;margin:0;box-sizing:border-box" ' +
      'placeholder="اسم الكتاب في مكتبتك">' +
      '<div class="row" style="padding:12px 0 0"><button class="btn" id="renameSave">حفظ الاسم</button>' +
      '<button class="btn alt" id="renameCancel">إلغاء</button></div>',
      function (sheet) {
        var inp = sheet.querySelector('#renameInput');
        inp.value = b.title;
        try { inp.focus(); inp.select(); } catch (e) {}
        sheet.querySelector('#renameCancel').onclick = closeSheet;
        function save() {
          var name = inp.value.trim();
          if (!name) { toast('الاسم فارغ؛ اكتب اسمًا ثم احفظ'); inp.focus(); return; }
          customTitles[b.id] = name;
          store.set('customTitles', customTitles);
          var ub = userBooks.filter(function (x) { return x.id === b.id; })[0];
          if (ub) { ub.title = name; persistBooks(); }
          closeSheet();
          renderLibrary($('libSearch').value.trim());
          toast('حُفظ الاسم الجديد: ' + name);
        }
        sheet.querySelector('#renameSave').onclick = save;
        inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') save(); });
      });
  }
  function confirmDeleteBook(b) {
    openSheet('<h3>حذف «' + E.esc(b.title) + '»؟</h3>' +
      '<p class="note" style="padding:0">سيُحذف من مكتبتك' +
      (b.kind === 'pdf' ? ' مع نسخة ملفه داخل التطبيق' : '') + '، ولا يمكن التراجع.</p>' +
      '<div class="row" style="padding:0"><button class="btn" id="delYes">نعم، احذفه</button>' +
      '<button class="btn alt" id="delNo">إلغاء</button></div>',
      function (sheet) {
        sheet.querySelector('#delNo').onclick = closeSheet;
        sheet.querySelector('#delYes').onclick = function () {
          closeSheet();
          userBooks = userBooks.filter(function (x) { return x.id !== b.id; });
          persistBooks(); blobDelete(bookBlob(b.id));
          delete progress[b.id]; store.set('progress', progress);
          clearOverride(b.id);
          delete customTitles[b.id]; store.set('customTitles', customTitles);
          bookmarks = bookmarks.filter(function (m) { return m.bookId !== b.id; });
          store.set('bookmarks', bookmarks);
          if (b.kind === 'pdf') { blobDelete(pdfCorrBlob(b.id)); delete pdfCorrCache[b.id]; }
          if (b.kind === 'pdf' && window.Android && Android.pdfDelete) Android.pdfDelete(b.id);
          renderLibrary($('libSearch').value.trim());
          toast('حُذف الكتاب من مكتبتك');
        };
      });
  }

  /* ---------- استيراد كتاب من الهاتف ---------- */
  function classifyImport(name, mime) {
    var lower = (name || '').toLowerCase();
    if (mime === 'application/pdf' || /\.pdf$/.test(lower)) return 'pdf';
    if (mime === 'text/html' || /\.html?$/.test(lower)) return 'html';
    return 'text';
  }
  function titleFromFileName(name) {
    return (name || 'كتاب مستورد').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'كتاب مستورد';
  }
  function handleImported(data) {
    if (!data || !data.kind) { toast('تعذّر استيراد الكتاب'); return null; }
    var title = titleFromFileName(data.name);
    if (data.kind === 'pdf') {
      var entry = { id: data.id, kind: 'pdf', title: title, author: 'كتاب مستورد',
        pages: data.pages || 0, size: data.size || 0 };
      userBooks.unshift(entry);
      persistBooks();
      renderLibrary($('libSearch').value.trim());
      toast('أُضيف «' + title + '» إلى مكتبتك (' + E.toArabicDigits(entry.pages) + ' صفحة)');
      openBook(entry.id);
      return entry.id;
    }
    if (data.kind === 'html' && /<html[\s>]|<body[\s>]/i.test(data.text || '')) {
      /* كتاب HTML منضّد سلفًا: يُحفظ كما هو بعد نزع السكربتات */
      var doc = new DOMParser().parseFromString(data.text, 'text/html');
      doc.querySelectorAll('script,iframe,object,embed').forEach(function (el) { el.remove(); });
      /* HTML محفوظ بملاءمة طباعة (1.48): أغلفة .pfit وقياسها عرض
         حفظ فقط، تُفكّ عند الاستيراد فلا يصغّر الكتاب مرتين */
      doc.documentElement.classList.remove('printfit');
      doc.documentElement.classList.remove('screenfit');
      doc.querySelectorAll('.pfit').forEach(function (pf) {
        while (pf.firstChild) pf.parentNode.insertBefore(pf.firstChild, pf);
        pf.remove();
      });
      doc.querySelectorAll('[data-printfit]').forEach(function (el) {
        el.removeAttribute('data-printfit');
        /* هندسة طباعة مؤقتة inline من سكربت الحفظ (1.51) لا تبقى */
        el.style.removeProperty('height');
        el.style.removeProperty('overflow');
      });
      var t = (doc.title || '').trim() || title;
      var html = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
      var hid = 'u' + Date.now().toString(36);
      var hentry = { id: hid, title: t, author: 'كتاب مستورد' };
      setBookHtml(hentry, html);
      userBooks.unshift(hentry);
      persistBooks();
      renderLibrary($('libSearch').value.trim());
      toast('أُضيف «' + t + '» إلى مكتبتك');
      openBook(hid);
      return hid;
    }
    var text = data.text || '';
    if (data.kind === 'html') {
      var d2 = new DOMParser().parseFromString(text, 'text/html');
      text = d2.body ? d2.body.textContent : text;
    }
    if (!text.trim()) { toast('الملف فارغ؛ لا نص فيه'); return null; }
    var book = E.parseText(text, { title: title, author: 'كتاب مستورد' });
    var id = addBookToLibrary(book);
    toast('أُضيف «' + title + '» إلى مكتبتك منضّدًا');
    openBook(id);
    return id;
  }
  $('importBookBtn').onclick = function () {
    if (bridgeCall('pickBookFile', [], function (ok, payload) {
      if (!ok) { toast(payload); return; }
      var data; try { data = JSON.parse(payload); } catch (e) { data = null; }
      handleImported(data);
    })) { toast('اختر كتابًا من ملفات هاتفك: PDF أو نصي أو HTML'); return; }
    var inp = document.createElement('input'); inp.type = 'file';
    inp.accept = '.pdf,.txt,.md,.html,.htm,application/pdf,text/plain,text/html';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var kind = classifyImport(f.name, f.type);
      if (kind === 'pdf') { toast('استيراد PDF متاح في تطبيق الهاتف'); return; }
      f.text().then(function (t) { handleImported({ kind: kind, name: f.name, text: t }); });
    };
    inp.click();
  };

  /* ---------- قارئ PDF المستورد ---------- */
  var pdfCur = null; // {id,title,pages,page,scale,tx,ty}
  function openPdfBook(meta) {
    var p = progress[meta.id];
    pdfCur = { id: meta.id, title: meta.title, pages: meta.pages || 0,
      page: p && p.page ? Math.min(p.page, Math.max(0, (meta.pages || 1) - 1)) : 0,
      scale: 1, tx: 0, ty: 0 };
    $('pdfTitle').textContent = meta.title;
    if (pendingJump && pendingJump.bookId === meta.id) {
      pdfCur.page = Math.min(pendingJump.page || 0, Math.max(0, pdfCur.pages - 1));
      pendingJump = null;
    }
    $('view-pdf').classList.remove('immersive');
    syncPdfFilters();
    show('pdf');
    loadPdfPage(pdfCur.page);
  }
  /* ذاكرة الصفحات المجاورة (1.15): الصفحة التالية والسابقة تُرسمان
     مسبقًا قبل التقليب فتنزلقان مع الإصبع بلا فراغ أو وميض،
     والتقليب نفسه transform فقط بلا إعادة رسم ثقيلة على هاتف ضعيف */
  var pdfCache = {}, pdfCacheId = null, pdfAnimating = false, pdfNeighbor = null;
  var pdfSettleSeq = 0; /* 1.68 */
  function pdfPageWidth() {
    return Math.round(Math.min(2200, Math.max(720,
      (window.innerWidth || 400) * 2, (window.innerHeight || 700) * 1.4)));
  }
  function fetchPdfPage(page, cb) {
    if (!pdfCur || !pdfCur.pages) return;
    page = ((page % pdfCur.pages) + pdfCur.pages) % pdfCur.pages;
    if (pdfCacheId !== pdfCur.id) { pdfCache = {}; pdfCacheId = pdfCur.id; }
    if (pdfCache[page]) { if (cb) cb(pdfCache[page]); return; }
    var id = pdfCur.id;
    if (!bridgeCall('pdfPage', [id, page, pdfPageWidth()], function (ok, payload) {
      if (!ok || !pdfCur || pdfCur.id !== id) { if (cb) cb(null, payload); return; }
      var data; try { data = JSON.parse(payload); } catch (e) { data = null; }
      if (!data) { if (cb) cb(null, 'تعذّر عرض الصفحة'); return; }
      pdfCache[data.page] = data;
      /* إبقاء المجاورة فقط: الحالية ±2 حتى لا تثقل الذاكرة */
      Object.keys(pdfCache).forEach(function (k) {
        var d = Math.abs(+k - data.page);
        if (Math.min(d, pdfCur.pages - d) > 2) delete pdfCache[k];
      });
      if (cb) cb(data);
    })) { if (cb) cb(null, 'قراءة PDF متاحة في تطبيق الهاتف'); }
  }
  function prefetchPdfNeighbors() {
    if (!pdfCur || pdfCur.pages < 2) return;
    fetchPdfPage(pdfCur.page + 1);
    fetchPdfPage(pdfCur.page - 1);
  }
  function applyPdfData(data) {
    pdfCur.page = data.page; pdfCur.pages = data.pages;
    pdfCur.scale = 1; pdfCur.tx = 0; pdfCur.ty = 0;
    pdfCur.aspect = (data.w && data.h) ? data.w / data.h : 0;
    var img = $('pdfImg');
    img.style.transition = 'none';
    img.src = data.img;
    hidePdfNeighbor();
    layoutPdfImg(true);
    showPdfBadge();
    savePdfProgress();
    prefetchPdfNeighbors();
  }
  function loadPdfPage(page) {
    if (!pdfCur) return;
    if (!window.Android) { toast('قراءة PDF متاحة في تطبيق الهاتف'); return; }
    fetchPdfPage(page, function (data, err) {
      if (!data) { toast(err || 'تعذّر عرض الصفحة'); return; }
      applyPdfData(data);
    });
  }
  /* إظهار الصفحة المجاورة منزلقة تحت الحالية أثناء التمرير:
     يمينًا التالية تدخل من اليسار، ويسارًا السابقة تدخل من اليمين */
  function showPdfNeighbor(dir) {
    if (!pdfCur || pdfCur.pages < 2) return null;
    var page = ((pdfCur.page + dir) % pdfCur.pages + pdfCur.pages) % pdfCur.pages;
    if (pdfNeighbor && pdfNeighbor.page === page) return pdfNeighbor;
    pdfNeighbor = { dir: dir, page: page, data: pdfCache[page] || null };
    var img = $('pdfImgNext');
    img.style.transition = 'none';
    img.style.visibility = 'visible';
    if (pdfNeighbor.data) setPdfNeighborImg(pdfNeighbor.data);
    else fetchPdfPage(page, function (data) {
      if (data && pdfNeighbor && pdfNeighbor.page === page) {
        pdfNeighbor.data = data; setPdfNeighborImg(data);
      }
    });
    return pdfNeighbor;
  }
  function setPdfNeighborImg(data) {
    var img = $('pdfImgNext');
    img.src = data.img;
    layoutPdfNeighbor((data.w && data.h) ? data.w / data.h : pdfCur.aspect);
    syncPdfFilters();
  }
  function layoutPdfNeighbor(aspect) {
    if (!pdfCur) return;
    var img = $('pdfImgNext');
    var W = pdfCur.stageW || window.innerWidth || 400;
    var H = pdfCur.stageH || window.innerHeight || 700;
    var w = W, h = aspect > 0 ? Math.round(W / aspect) : H;
    if (h > H) { h = H; w = aspect > 0 ? Math.round(H * aspect) : W; }
    img.style.width = w + 'px'; img.style.height = h + 'px';
    img.style.left = Math.round((W - w) / 2) + 'px';
    img.style.top = Math.round((H - h) / 2) + 'px';
  }
  function hidePdfNeighbor() {
    pdfNeighbor = null;
    var img = $('pdfImgNext');
    if (img) { img.style.transition = 'none'; img.style.visibility = 'hidden';
      img.style.transform = ''; }
  }
  /* إزاحة حية أثناء التمرير: الحالية تتبع الإصبع لحظة بلحظة
     والمجاورة تنزلق معها من الطرف المقابل، transform فقط */
  function dragPdfPages(dx, dir) {
    var W = pdfCur.stageW || window.innerWidth || 400;
    $('pdfImg').style.transition = 'none';
    $('pdfImg').style.transform =
      'translate(' + dx + 'px,' + (pdfCur.ty || 0) + 'px) scale(' + pdfCur.scale + ')';
    var n = $('pdfImgNext');
    n.style.transition = 'none';
    n.style.transform = 'translate(' + (dx - dir * W) + 'px,0)';
  }
  /* إكمال التقليب أو الرجوع بحركة ناعمة بعد رفع الإصبع */
  function settlePdfDrag(dir, commit) {
    if (!pdfCur) return;
    var W = pdfCur.stageW || window.innerWidth || 400;
    var img = $('pdfImg'), n = $('pdfImgNext');
    var ease = 'transform .26s cubic-bezier(.22,.61,.36,1)';
    pdfAnimating = true;
    img.style.transition = ease; n.style.transition = ease;
    /* تثبيت الموضع الحالي أولًا حتى لا تقفز الحركة من نقطة خاطئة */
    void img.offsetWidth;
    img.style.transform = 'translate(' + (commit ? dir * W : 0) + 'px,' +
      (pdfCur.ty || 0) + 'px) scale(' + pdfCur.scale + ')';
    n.style.transform = 'translate(' + (commit ? 0 : -dir * W) + 'px,0)';
    var seq = ++pdfSettleSeq;
    var done = false;
    var finish = function () {
      if (done || seq !== pdfSettleSeq) return; done = true;
      pdfAnimating = false;
      img.style.transition = 'none'; n.style.transition = 'none';
      if (commit && pdfNeighbor && pdfNeighbor.data) {
        if (!settings.pdfHintSeen) { settings.pdfHintSeen = true; store.set('settings', settings); }
        var data = pdfNeighbor.data;
        pdfNeighbor = null;
        applyPdfData(data);
      } else if (commit) {
        if (!settings.pdfHintSeen) { settings.pdfHintSeen = true; store.set('settings', settings); }
        var target = pdfNeighbor ? pdfNeighbor.page
          : ((pdfCur.page + dir) % pdfCur.pages + pdfCur.pages) % pdfCur.pages;
        hidePdfNeighbor();
        loadPdfPage(target);
      } else {
        hidePdfNeighbor();
        applyPdfTransform();
      }
    };
    img.addEventListener('transitionend', function h() {
      img.removeEventListener('transitionend', h); finish();
    });
    setTimeout(finish, 320); /* احتياط إن لم يصل حدث الانتقال */
  }
  /* الصفحة كاملة العرض بلا إخفاء كتابة (أمر Hilal في 1.9 بعد أن أخفى
     ملء الارتفاع أطراف الأسطر): العرض كاملًا من أول السطر لآخره، وإن
     كانت الصفحة أطول نسبةً من الشاشة لُوئم ارتفاعها حتى تظهر كلها.
     قصّ الهوامش البيضاء في الجسر باقٍ فلا فراغ زائد حول المتن.
     التكبير والتصغير بالقرصة فوق هذا الحجم الطبيعي. */
  function layoutPdfImg(resetPan) {
    if (!pdfCur) return;
    var stage = $('pdfStage'), img = $('pdfImg');
    var W = stage.clientWidth || window.innerWidth || 400;
    var H = stage.clientHeight || window.innerHeight || 700;
    pdfCur.stageW = W; pdfCur.stageH = H;
    if (pdfCur.aspect > 0) {
      pdfCur.imgW = W;
      pdfCur.imgH = Math.round(W / pdfCur.aspect);
      if (pdfCur.imgH > H) { pdfCur.imgH = H; pdfCur.imgW = Math.round(H * pdfCur.aspect); }
    } else { pdfCur.imgW = W; pdfCur.imgH = H; }
    pdfCur.overflow = false; /* لا فائض مخفي في الحجم الطبيعي أبدًا */
    pdfCur.panX = Math.round((W - pdfCur.imgW) / 2);
    pdfCur.panY = Math.round((H - pdfCur.imgH) / 2);
    img.style.width = pdfCur.imgW + 'px';
    img.style.height = pdfCur.imgH + 'px';
    img.style.left = pdfCur.panX + 'px';
    img.style.top = pdfCur.panY + 'px';
    var hint = $('pdfHint');
    if (hint) hint.textContent =
      'مرّر يمينًا للصفحة التالية ويسارًا للسابقة، وقرّص بإصبعين للتكبير والتصغير';
    clampPdfPan();
    applyPdfTransform();
  }
  /* حدود سحب الصفحة وهي مكبّرة: لا تبتعد حتى يضيع المتن عن الشاشة */
  function clampPdfPan() {
    if (!pdfCur) return;
    var mx = Math.max(0, (pdfCur.imgW * pdfCur.scale - pdfCur.stageW) / 2);
    var my = Math.max(0, (pdfCur.imgH * pdfCur.scale - pdfCur.stageH) / 2);
    pdfCur.tx = Math.min(mx, Math.max(-mx, pdfCur.tx || 0));
    pdfCur.ty = Math.min(my, Math.max(-my, pdfCur.ty || 0));
  }
  function resetPdfZoom() {
    if (!pdfCur) return;
    pdfCur.scale = 1; pdfCur.tx = 0; pdfCur.ty = 0;
    applyPdfTransform();
  }
  window.addEventListener('resize', function () {
    if (pdfCur && currentView === 'pdf') layoutPdfImg(false);
  });
  var pdfBadgeTimer = null;
  function showPdfBadge() {
    if (!pdfCur) return;
    var badge = $('pdfBadge'); if (!badge) return;
    badge.textContent = 'صفحة ' + E.toArabicDigits(pdfCur.page + 1) +
      ' من ' + E.toArabicDigits(pdfCur.pages);
    badge.classList.add('on');
    var hint = $('pdfHint');
    if (hint) hint.style.display = settings.pdfHintSeen ? 'none' : 'block';
    clearTimeout(pdfBadgeTimer);
    pdfBadgeTimer = setTimeout(function () { badge.classList.remove('on'); }, 1400);
  }
  /* تقليب بالتمرير ويلفّ دورة كاملة: بعد الأخيرة الأولى وقبل الأولى الأخيرة */
  function turnPdfPage(dir) {
    if (!pdfCur || !pdfCur.pages || pdfAnimating) return;
    showPdfNeighbor(dir);
    dragPdfPages(0, dir);
    settlePdfDrag(dir, true);
  }
  function savePdfProgress() {
    if (!pdfCur || !pdfCur.pages) return;
    progress[pdfCur.id] = { ratio: (pdfCur.page + 1) / pdfCur.pages,
      page: pdfCur.page, chapter: '', ts: Date.now() };
    store.set('progress', progress);
  }
  function closePdf() {
    savePdfProgress(); pdfCur = null;
    pdfCache = {}; pdfCacheId = null; pdfAnimating = false; hidePdfNeighbor();
    show('home'); renderLibrary($('libSearch').value.trim());
  }
  $('pdfBack').onclick = closePdf;
  $('pdfOcrBtn').onclick = function () {
    if (pdfCur) convertPdfToTypeset(pdfCur);
  };
  /* خيارات قارئ PDF كخيارات القارئ المنضّد: ليلي، أبيض وأسود، علامة، تصدير.
     لا زر بحث: الكتاب المصوّر لا طبقة نص فيه فلا بحث وهمي. */
  function syncPdfFilters() {
    [$('pdfImg'), $('pdfImgNext')].forEach(function (img) {
      if (!img) return;
      img.classList.toggle('night', settings.readTheme === 'night');
      img.classList.toggle('bw', settings.colorMode === 'bw');
    });
    var night = settings.readTheme === 'night', bw = settings.colorMode === 'bw';
    $('pdfNight').classList.toggle('on', night);
    $('pdfNight').textContent = night ? '☀️ نهاري' : '🌙 ليلي';
    $('pdfBW').classList.toggle('on', bw);
    $('pdfBW').textContent = bw ? 'الأصلي' : 'أبيض وأسود';
  }
  $('pdfNight').onclick = function () { toggleReaderNight(); };
  $('pdfBW').onclick = function () { toggleReaderBW(); };
  $('pdfExport').onclick = function () {
    if (!pdfCur) return;
    if (!bridgeCall('sharePdf', [pdfCur.id, pdfCur.title], function (ok, msg) { toast(msg); }))
      toast('مشاركة ملف PDF متاحة في تطبيق الهاتف');
  };
  $('pdfMark').onclick = function () {
    if (!pdfCur) return;
    openBookmarks(pdfCur, {
      addLabel: '🔖 علامة عند الصفحة الحالية (' + E.toArabicDigits(pdfCur.page + 1) + ')',
      make: function () {
        return { bookId: pdfCur.id, page: pdfCur.page,
          label: 'صفحة ' + E.toArabicDigits(pdfCur.page + 1),
          ratio: pdfCur.pages ? (pdfCur.page + 1) / pdfCur.pages : 0 };
      },
      jump: function (b) { loadPdfPage(b.page || 0); }
    });
  };
  /* ---------- 1.63: فهرس الكتاب المستورد وتصحيح صفحاته ----------
     طلب Hilal: «لماذا لا نضيف خاصية الفهرس للكتب المستوردة من
     الهاتف وايضا اضافة خاصية التصحيح وهي التي ستحل مشكله نسخ النص
     والأخطاء اللغويه لانه من خلال التصحيح يمكن نسخ النص النضيف».
     وملاحظته: بعض الكتب المستوردة عبارة عن صور صفحات بلا طبقة
     نص، فالفهرس والتصحيح فيها بقراءة الصور OCR كما في النسخ
     والتحويل — لا نص خفي يُستخرج منها. الفهرس: عناوين فصول من
     فهرس PDF الداخلي إن حمله الملف، أو مما قُرئ من صور صفحاته
     (OCR) أو صحّحه Hilal بنفسه، وإلا فهرس صفحات يقفز لأي صفحة.
     التصحيح: نص الصفحة الحالية مقروءًا من صورتها قابلًا للتحرير،
     وحفظه يجعل «نسخ النص» ينسخ النص النظيف المصحح لا قراءة
     الآلة، ويبقى محفوظًا للصفحة ويُستخدم في التحويل منضّدًا،
     مع حذف التصحيح والعودة لقراءة الآلة متى شاء. */
  var pdfCorrCache = {};
  function pdfCorrBlob(id) { return 'pdfcorr-' + id; }
  function loadPdfCorr(id) {
    if (pdfCorrCache[id]) return pdfCorrCache[id];
    var map = {};
    try {
      var raw = blobOK() ? blobGet(pdfCorrBlob(id)) : null;
      if (raw) map = JSON.parse(raw) || {};
      else if (!blobOK()) map = store.get('pdfCorr-' + id, {}) || {};
    } catch (e) { map = {}; }
    pdfCorrCache[id] = map;
    return map;
  }
  function savePdfCorr(id) {
    var map = loadPdfCorr(id);
    if (!Object.keys(map).length) {
      blobDelete(pdfCorrBlob(id));
      if (!blobOK()) store.set('pdfCorr-' + id, {});
      return;
    }
    if (blobOK()) blobPut(pdfCorrBlob(id), JSON.stringify(map));
    else store.set('pdfCorr-' + id, map);
  }
  function getPdfCorrection(id, page) {
    var t = loadPdfCorr(id)[page];
    return (typeof t === 'string' && t.trim()) ? t : null;
  }
  function setPdfCorrection(id, page, text) {
    loadPdfCorr(id)[page] = text;
    savePdfCorr(id);
  }
  function deletePdfCorrection(id, page) {
    delete loadPdfCorr(id)[page];
    savePdfCorr(id);
  }
  function pdfCorrectionCount(id) {
    return Object.keys(loadPdfCorr(id)).length;
  }
  /* عنوان فصل من نص صفحة مقروء أو مصحّح: سطر ## أو باب/فصل ونحوهما */
  function pdfHeadingOf(text) {
    var lines = String(text || '').split('\n');
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].trim();
      if (!t) continue;
      if (/^##\s/.test(t)) return t.replace(/^##\s*/, '').trim();
      if (t.length <= 80 &&
          /^(باب|فصل|المقدمة|مقدمة|الخاتمة|خاتمة|مبحث|مطلب|مسألة|تنبيه|فائدة|المقامة|كتاب)\b/.test(t))
        return t.replace(/[:：]\s*$/, '');
      if (i > 4) break;
    }
    return null;
  }
  function correctedHeadings(id) {
    var map = loadPdfCorr(id), out = [];
    Object.keys(map).forEach(function (p) {
      var h = pdfHeadingOf(map[p]);
      if (h) out.push({ title: h, page: +p, src: 'تصحيحك' });
    });
    return out;
  }

  /* فهرس الكتاب المستورد: عناوين فصول إن وُجدت (فهرس PDF الداخلي
     أو قراءة صور صفحاته OCR أو تصحيحات Hilal) وفهرس صفحات دائمًا */
  function openPdfIndex() {
    if (!pdfCur) return;
    var meta = pdfCur, pages = pdfCur.pages || 0, curPage = pdfCur.page;
    var corr = loadPdfCorr(meta.id);
    var grid = '';
    for (var i = 0; i < pages; i++) {
      grid += '<button data-page="' + i + '" class="' +
        (i === curPage ? 'cur' : '') + (corr[i] ? ' fixed' : '') + '"' +
        (corr[i] ? ' title="صفحة صحّحتها بنفسك"' : '') + '>' +
        E.toArabicDigits(i + 1) + '</button>';
    }
    openSheet('<h3>فهرس «' + E.esc(meta.title) + '»</h3>' +
      '<p class="note" style="padding:0">بعض الكتب المستوردة صور صفحات بلا نص، ' +
      'فعناوين فصولها تظهر هنا مما قُرئ من صورها داخل هاتفك أو صحّحته بنفسك، ' +
      'وإن حمل ملف PDF فهرسًا داخليًا ظهرت عناوينه. ' +
      'ما لم يُقرأ بعد لا عنوان له، فاقفز إليه من فهرس الصفحات.</p>' +
      '<div id="pdfTocEntries"><p class="note" style="padding:0">جارٍ جمع عناوين الفصول…</p></div>' +
      '<h3>فهرس الصفحات (' + E.toArabicDigits(pages) + ' صفحة)</h3>' +
      '<div class="row" style="padding:0">' +
      '<input type="number" id="pdfGotoPage" min="1" max="' + pages +
      '" placeholder="رقم الصفحة" style="flex:1;margin:0">' +
      '<button class="btn alt" id="pdfGotoBtn">اذهب إلى الصفحة</button></div>' +
      '<div class="pagegrid" id="pdfPageGrid">' + grid + '</div>' +
      (pdfCorrectionCount(meta.id)
        ? '<p class="note" style="padding:0">الصفحات ذات الإطار المتقطع صحّحتها بنفسك (' +
          E.toArabicDigits(pdfCorrectionCount(meta.id)) + ').</p>' : ''),
      function (sheet) {
        var jump = function (p) {
          p = Math.max(0, Math.min(pages - 1, p));
          closeSheet(); loadPdfPage(p);
        };
        sheet.querySelector('#pdfGotoBtn').onclick = function () {
          var v = parseInt(sheet.querySelector('#pdfGotoPage').value, 10);
          if (!v || v < 1 || v > pages) {
            toast('اكتب رقم صفحة من ١ إلى ' + E.toArabicDigits(pages)); return;
          }
          jump(v - 1);
        };
        sheet.querySelectorAll('#pdfPageGrid button').forEach(function (b) {
          b.onclick = function () { jump(+b.dataset.page); };
        });
        var renderEntries = function (entries) {
          var box = sheet.querySelector('#pdfTocEntries');
          if (!box) return;
          var seen = {}, merged = [];
          entries.concat(correctedHeadings(meta.id)).forEach(function (e) {
            if (!e || !e.title || e.page == null) return;
            var key = e.page + '|' + e.title;
            if (seen[key]) return;
            seen[key] = 1; merged.push(e);
          });
          merged.sort(function (a, b) { return a.page - b.page; });
          if (!merged.length) {
            box.innerHTML = '<p class="note" style="padding:0">لا عناوين فصول مقروءة بعد في هذا الكتاب؛ ' +
              'اقرأ صفحاته بنسخ النص أو صحّحها أو حوّله منضّدًا فتظهر عناوينها هنا، ' +
              'والآن فهرس الصفحات أسفل يقفز بك لأي صفحة.</p>';
            return;
          }
          box.innerHTML = '<h3>عناوين الفصول</h3>' + merged.map(function (e) {
            return '<div class="item" data-jump="' + e.page + '">' + E.esc(e.title) +
              ' <span class="note">— صفحة ' + E.toArabicDigits(e.page + 1) +
              (e.src ? ' (' + E.esc(e.src) + ')' : '') + '</span></div>';
          }).join('');
          box.querySelectorAll('[data-jump]').forEach(function (it) {
            it.onclick = function () { jump(+it.dataset.jump); };
          });
        };
        if (!bridgeCall('pdfOutline', [meta.id], function (ok, payload) {
          var entries = [];
          if (ok) {
            try { entries = (JSON.parse(payload) || {}).entries || []; }
            catch (e) { entries = []; }
          }
          renderEntries(entries);
        })) renderEntries([]);
      });
  }
  $('pdfToc').onclick = openPdfIndex;

  /* نص صفحة كتاب مصوّر: تصحيح Hilal إن وُجد وإلا قراءة صورتها OCR */
  function fetchPdfPageText(meta, page, edit, cb) {
    var mine = getPdfCorrection(meta.id, page);
    /* نص Hilal المصحّح يُعرض ويُنسخ كما حفظه حرفيًا، بترتيبه
       وفقراته، فهو نص الصفحة الأصلي النظيف عنده */
    if (mine) { cb(mine, true, null); return; }
    if (!bridgeCall('pdfPageText', [meta.id, page], function (ok, payload) {
      if (!ok) { cb(null, false, payload); return; }
      var parsed = parseOcrPayload(payload);
      var corrected = correctOcrText(parsed.text, parsed.low);
      /* توضيح Hilal: التصحيح يُخرج النص الموجود في الصفحة كما
         هو — قراءة الصفحة كاملة بترتيبها وفقراتها كما هي في
         الصورة، يصححها هو، فيخرج النص مطابقًا للصفحة. ففي
         التصحيح لا وصل للأسطر ولا إعادة ترتيب: الأسطر والفقرات
         كما قرأتها الآلة من الصورة. أما نسخ قراءة الآلة قبل أي
         تصحيح فيبقى بجمل متصلة كما طلب في 1.11. */
      cb(edit ? cleanOcrText(corrected.text).trim()
              : reflowOcrText(cleanOcrText(corrected.text)).trim(),
         false, null);
    })) cb(null, false, 'قراءة نص الصفحة متاحة في تطبيق الهاتف');
  }
  function showPdfPageText(meta, page, edit) {
    openSheet('<h3>' + (edit ? 'تصحيح نص الصفحة ' : 'نص الصفحة ') +
      E.toArabicDigits(page + 1) + '</h3>' +
      '<p class="note" style="padding:0">جارٍ قراءة الصفحة داخل هاتفك دون اتصال…</p>');
    fetchPdfPageText(meta, page, edit, function (text, mine, err) {
      if (text === null) {
        openSheet('<h3>نص الصفحة</h3><p class="note" style="padding:0">' +
          E.esc(err || 'تعذّرت قراءة الصفحة') + '</p>');
        return;
      }
      if (!text && !edit) {
        openSheet('<h3>نص الصفحة ' + E.toArabicDigits(page + 1) + '</h3>' +
          '<p class="note" style="padding:0">لم تُقرأ كلمات عربية صالحة من صورة هذه الصفحة؛ ' +
          'ربما هي صورة أو خط قديم مشكّل تعذّرت قراءته. ' +
          'يمكنك كتابة نصها بنفسك في التصحيح فيُنسخ نظيفًا بعدها.</p>' +
          '<div class="row" style="padding:0">' +
          '<button class="btn" id="pdfWriteMine">تصحيح وكتابة النص بنفسي</button></div>',
          function (sheet) {
            sheet.querySelector('#pdfWriteMine').onclick = function () {
              showPdfPageText(meta, page, true);
            };
          });
        return;
      }
      var words = text.split(/\s+/).filter(Boolean).length;
      var note = mine
        ? 'هذا نصك المصحّح بنفسك لهذه الصفحة (' + E.toArabicDigits(words) +
          ' كلمة)؛ النسخ ينسخه نظيفًا كما حفظته، لا قراءة الآلة، ' +
          'ويدخل التحويل منضّدًا بنصك هذا.'
        : 'نص الصفحة كاملًا من أولها (' + E.toArabicDigits(words) + ' كلمة)، ' +
          'مقروءًا من صورة الصفحة داخل هاتفك دون اتصال' +
          (edit ? ' بترتيبه وفقراته كما هو في الصورة؛ صحّح ما أخطأت فيه القراءة ' +
                  'فيخرج النص مطابقًا للصفحة، والنسخ بعدها ينقل نصك الأصلي المصحّح كاملًا. '
                : '. ') +
          'تنبيه صادق: هذه قراءة آلية، وقد تخطئ في كلمات من الخط القديم المشكّل؛ ' +
          'صحّحها بزر «تصحيح» فيُحفظ نصك النظيف ويُنسخ بعدها كما صحّحته.';
      openSheet('<h3>' + (edit ? 'تصحيح نص الصفحة ' : 'نص الصفحة ') +
        E.toArabicDigits(page + 1) + ' — «' + E.esc(meta.title) + '»</h3>' +
        '<p class="note" style="padding:0">' + note + '</p>' +
        '<textarea class="copytext" id="copyPageText"' + (edit ? '' : ' readonly') +
        ' placeholder="اكتب نص الصفحة هنا…"></textarea>' +
        (edit
          ? '<div class="row" style="padding:0">' +
            '<button class="btn" id="pdfSaveCorr">حفظ التصحيح</button>' +
            '<button class="btn alt" id="pdfCancelCorr">إلغاء</button></div>' +
            (mine ? '<div class="row" style="padding:0">' +
              '<button class="btn alt" id="pdfDelCorr">حذف التصحيح والعودة لقراءة الآلة</button></div>' : '')
          : '<div class="row" style="padding:0">' +
            '<button class="btn" id="copyPageAll">نسخ النص كله</button>' +
            '<button class="btn alt" id="sharePageText">مشاركة النص</button></div>' +
            '<div class="row" style="padding:0">' +
            '<button class="btn alt" id="pdfEditPage">' +
            (mine ? 'تعديل تصحيحي' : 'تصحيح النص') + '</button>' +
            (mine ? '<button class="btn alt" id="pdfDelCorr">حذف التصحيح والعودة لقراءة الآلة</button>' : '') +
            '</div>'),
        function (sheet) {
          var ta = sheet.querySelector('#copyPageText');
          ta.value = text;
          /* العرض من أول النص لا من وسطه (عيب 1.7/1.11) */
          ta.scrollTop = 0;
          try { ta.setSelectionRange(0, 0); } catch (e) {}
          var del = sheet.querySelector('#pdfDelCorr');
          if (del) del.onclick = function () {
            deletePdfCorrection(meta.id, page);
            toast('حُذف تصحيحك؛ عادت الصفحة لقراءة الآلة من صورتها');
            showPdfPageText(meta, page, false);
          };
          if (edit) {
            sheet.querySelector('#pdfCancelCorr').onclick = closeSheet;
            sheet.querySelector('#pdfSaveCorr').onclick = function () {
              var v = ta.value.trim();
              if (!v) { toast('النص فارغ؛ اكتب تصحيحك ثم احفظ'); ta.focus(); return; }
              setPdfCorrection(meta.id, page, v);
              toast('حُفظ تصحيحك لصفحة ' + E.toArabicDigits(page + 1) +
                '؛ النسخ والتحويل يستخدمان نصك النظيف');
              showPdfPageText(meta, page, false);
            };
            return;
          }
          sheet.querySelector('#pdfEditPage').onclick = function () {
            showPdfPageText(meta, page, true);
          };
          sheet.querySelector('#copyPageAll').onclick = function () {
            var done = function () {
              toast(mine ? 'نُسخ نصك المصحّح النظيف؛ الصقه حيث تريد'
                         : 'نُسخ نص الصفحة؛ الصقه حيث تريد');
            };
            if (bridgeCall('copyText', [text], function (ok2) {
              if (ok2) done(); else { ta.focus(); ta.select(); toast('حدّد النص وانسخه يدويًا'); }
            })) return;
            ta.focus(); ta.select();
            try {
              if (document.execCommand('copy')) done();
              else toast('النص محدّد؛ انسخه من شريط النسخ');
            } catch (e) { toast('النص محدّد؛ انسخه من شريط النسخ'); }
          };
          sheet.querySelector('#sharePageText').onclick = function () {
            saveFile(meta.title + ' - صفحة ' + (page + 1) + '.txt',
              'text/plain', textToBase64(text), true);
          };
        });
    });
  }
  $('pdfCopyBtn').onclick = function () {
    if (pdfCur) showPdfPageText(pdfCur, pdfCur.page, false);
  };
  $('pdfEditBtn').onclick = function () {
    if (pdfCur) showPdfPageText(pdfCur, pdfCur.page, true);
  };
  /* تقليب صفحات PDF بالتمرير في كل الأحجام (شكوى Hilal في 1.10:
     «عند التكبير او التصغير يتوقف تمرير الصفحه»): مصغّرة أو طبيعية
     تمريرة يمينًا التالية ويسارًا السابقة ويلفّ بعد الأخيرة للأولى؛
     ومكبّرة السحب يحرّك الصفحة داخل حدودها، فإذا بلغت طرفها ومرّر
     أبعد في الاتجاه نفسه قلّبت (في معالج السحب أدناه). نقرة تخفي
     الأشرطة، ونقرة مزدوجة تبدّل بين الحجم الطبيعي وتكبير معتدل. */
  var pdfSwipe = null, pdfLastTap = null, pdfTapTimer = null;
  $('pdfStage').addEventListener('touchstart', function (ev) {
    pdfSwipe = (ev.touches.length === 1 && pdfCur && !pdfAnimating)
      ? { t: ev.timeStamp || Date.now(), x: ev.touches[0].clientX,
          y: ev.touches[0].clientY, scale: pdfCur.scale,
          dragging: false, dir: 0, dx: 0, pts: [{ x: ev.touches[0].clientX,
          t: ev.timeStamp || Date.now() }] }
      : null;
  }, { passive: true });
  $('pdfStage').addEventListener('touchmove', function (ev) {
    if (!pdfSwipe || !pdfCur || pdfSwipe.scale > 1 || ev.touches.length !== 1) return;
    var now = ev.timeStamp || Date.now();
    var dx = ev.touches[0].clientX - pdfSwipe.x;
    var dy = ev.touches[0].clientY - pdfSwipe.y;
    pdfSwipe.pts.push({ x: ev.touches[0].clientX, t: now });
    if (pdfSwipe.pts.length > 8) pdfSwipe.pts.shift();
    if (!pdfSwipe.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      pdfSwipe.dragging = true;
    }
    if (pdfSwipe.dragging) {
      if (ev.cancelable) ev.preventDefault();
      var dir = dx > 0 ? 1 : -1;
      if (dir !== pdfSwipe.dir) { pdfSwipe.dir = dir; showPdfNeighbor(dir); }
      pdfSwipe.dx = dx;
      /* الصفحة تتبع الإصبع لحظة بلحظة والمجاورة تنزلق معها */
      dragPdfPages(dx, dir);
    }
  }, { passive: false });
  $('pdfStage').addEventListener('touchend', function (ev) {
    if (!pdfSwipe || !pdfCur) { pdfSwipe = null; return; }
    var t = ev.changedTouches && ev.changedTouches[0];
    var now = ev.timeStamp || Date.now();
    var dt = now - pdfSwipe.t;
    var dx = t ? t.clientX - pdfSwipe.x : 0;
    var dy = t ? t.clientY - pdfSwipe.y : 0;
    var sw = pdfSwipe;
    pdfSwipe = null;
    if (sw.dragging && sw.scale <= 1) {
      var dir = dx > 0 ? 1 : -1;
      /* سرعة الإفلات من آخر نقاط اللمس: تمريرة سريعة قصيرة تقلّب أيضًا */
      var pts = sw.pts, vx = 0;
      if (pts.length > 1) {
        var a = pts[0], b = pts[pts.length - 1];
        if (b.t > a.t) vx = (b.x - a.x) / (b.t - a.t);
      }
      var W = pdfCur.stageW || window.innerWidth || 400;
      var threshold = Math.max(60, W * 0.18);
      var commit = Math.abs(dx) > Math.abs(dy) &&
        (Math.abs(dx) >= threshold ||
         (Math.abs(dx) >= 28 && Math.abs(vx) >= 0.45 && (vx > 0) === (dx > 0)));
      if (dir !== sw.dir) showPdfNeighbor(dir);
      dragPdfPages(dx, dir);
      settlePdfDrag(dir, commit);
    } else if (sw.scale <= 1 && Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      /* تمريرة سريعة فاتتها أحداث الحركة: تقليب منزلق لا قفزة */
      var fdir = dx > 0 ? 1 : -1;
      showPdfNeighbor(fdir);
      dragPdfPages(dx, fdir);
      settlePdfDrag(fdir, true);
    } else if (dt < 350 && Math.max(Math.abs(dx), Math.abs(dy)) < 12 && t) {
      /* نقرة: إن تلتها نقرة قريبة فهي مزدوجة للتكبير/التصغير، وإلا
         تخفي الأشرطة بعد مهلة قصيرة حتى لا تتعارض مع المزدوجة */
      if (pdfLastTap && now - pdfLastTap.t < 380 &&
          Math.hypot(t.clientX - pdfLastTap.x, t.clientY - pdfLastTap.y) < 60) {
        pdfLastTap = null;
        clearTimeout(pdfTapTimer);
        if (pdfCur.scale !== 1) resetPdfZoom();
        else {
          pdfCur.scale = 2;
          /* التكبير نحو موضع النقر: إزاحة تجعل المنقور قرب وسط الشاشة */
          pdfCur.tx = -2 * (t.clientX - pdfCur.stageW / 2);
          pdfCur.ty = -2 * (t.clientY - pdfCur.stageH / 2);
          clampPdfPan(); applyPdfTransform(true);
        }
      } else {
        pdfLastTap = { t: now, x: t.clientX, y: t.clientY };
        clearTimeout(pdfTapTimer);
        pdfTapTimer = setTimeout(function () {
          pdfLastTap = null;
          toggleImmersive('view-pdf');
        }, 380);
      }
    }
  });
  $('pdfStage').addEventListener('touchcancel', function () {
    if (pdfSwipe && pdfSwipe.dragging && pdfCur)
      settlePdfDrag(pdfSwipe.dir || 1, false);
    pdfSwipe = null;
  });
  /* تنظيف ناتج قراءة الصفحات المصوّرة: حذف أسطر الهراء (أرقام ورموز بلا عربية
     كافية) حتى لا تتحول عناوين وفصولًا مشوّهة في الكتاب المنضّد */
  var OCR_SHORT_OK = { 'و': 1, 'في': 1, 'من': 1, 'ما': 1, 'لا': 1, 'أن': 1, 'إن': 1, 'على': 1, 'إلى': 1, 'هو': 1, 'هي': 1, 'ذو': 1, 'كل': 1, 'بعد': 1 };
  function cleanOcrLine(line) {
      var t = line.trim();
      if (!t) return '';
      /* كلمات فيها أرقام مختلطة بحروف: هراء قراءة، تُحذف من السطر */
      var toks = t.split(/\s+/).filter(function (tok) {
        return !(/[0-9٠-٩]/.test(tok) && /[ء-يٮ-ۓA-Za-z]/.test(tok)) &&
               !/^[0-9٠-٩][0-9٠-٩.,:_-]*$/.test(tok);
      });
      t = toks.join(' ');
      var arabic = (t.match(/[ء-يٮ-ۓ]/g) || []).length;
      var letters = (t.match(/[ء-يٮ-ۓA-Za-z]/g) || []).length;
      if (arabic < 3) return null;
      if (letters && arabic / letters < 0.6) return null;
      var words = t.split(/\s+/).filter(function (w) { return /[ء-يٮ-ۓ]/.test(w); });
      /* كلمة واحدة حقيقية (عنوان أو آخر سطر: «بلغت») تبقى؛ قياس 1.7:
         حذفها كان يقطع أسطرًا صحيحة، والهراء الصرف تحذفه القواعد الأخرى */
      if (words.length < 2 &&
          !(words.length === 1 && (words[0].match(/[ء-يٮ-ۓ]/g) || []).length >= 3)) return null;
      /* سطر أغلب كلماته حرف أو حرفان ليست كلمات عربية قصيرة معروفة: هراء.
         العتبة 0.6 لا 0.4 (قياس 1.7: 0.4 حذفت أسطرًا حقيقية منخفضة الثقة) */
      var tiny = words.filter(function (w) {
        var bare = w.replace(/[ً-ٰٟ]/g, '').replace(/[^ء-يٮ-ۓ]/g, '');
        /* هراء: كلمة قصيرة مجهولة أو حرف واحد مكرر (ووو، ههه) */
        return (bare.length <= 2 && !OCR_SHORT_OK[bare]) || /^(.)\1+$/.test(bare);
      }).length;
      if (words.length >= 4 && tiny / words.length > 0.6) return null;
      return t.replace(/\s+/g, ' ');
  }
  function cleanOcrText(raw) {
    var kept = [];
    String(raw || '').split('\n').forEach(function (line) {
      var k = cleanOcrLine(line);
      if (k !== null) kept.push(k);
    });
    return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  /* 1.61: تنظيف مقسّم أسطرًا أسطرًا بنبضات متنازلة */
  function cleanOcrTextAsync(raw, isCancelled, onProgress, done) {
    var lines = String(raw || '').split('\n'), kept = [], i = 0;
    var tick = function () {
      if (isCancelled && isCancelled()) { done(null); return; }
      var end = Math.min(lines.length, i + 400);
      for (; i < end; i++) {
        var k = cleanOcrLine(lines[i]);
        if (k !== null) kept.push(k);
      }
      if (onProgress) onProgress(i, lines.length);
      if (i < lines.length) { setTimeout(tick, 0); return; }
      done(kept.join('\n').replace(/\n{3,}/g, '\n\n').trim());
    };
    setTimeout(tick, 0);
  }


  /* وصل أسطر الفقرة الواحدة في جمل متصلة كما في الأصل لنسخ النص:
     فواصل أسطر الصفحة المطبوعة ليست فواصل جمل، وبقاؤها يكسّر الجملة
     الواحدة أسطرًا قصيرة (شكوى Hilal: «لاتخرج الكلمات والجمل متطابقة
     مع النص الاصلي»). فواصل الفقرات والعناوين (##) تبقى كما هي. */
  function reflowOcrText(raw) {
    return String(raw || '').split(/\n{2,}/).map(function (para) {
      var out = [], lastWasHeading = true;
      para.split('\n').forEach(function (line) {
        var t = line.trim();
        if (!t) return;
        if (/^##\s/.test(t)) {
          out.push(t.replace(/^##\s*/, '')); lastWasHeading = true; return;
        }
        if (out.length && !lastWasHeading) out[out.length - 1] += ' ' + t;
        else out.push(t);
        lastWasHeading = false;
      });
      return out.join('\n');
    }).filter(Boolean).join('\n\n').trim();
  }

  /* ---------- مصحّح معجمي ومراجعة الكلمات منخفضة الثقة ----------
     القياس على صفحات قديمة حقيقية: تصحيح كلمة منخفضة الثقة (<70) غير موجودة
     في القاموس إن وُجدت مرشّحة واحدة بمسافة تحرير 1 وتكرار ≥3 وتشاركها
     أول حرف أو آخره — أصلح نحو 11-13 كلمة في الصفحة (عخسى←عيسى، الاس←الناس)
     دون إفساد كلمات صحيحة كـ«وكذلك» بفضل الحراس. */
  function bareWord(w) {
    /* توحيد صورة الحرف كما في القاموس (قياس 1.13) */
    return String(w || '').replace(/[ً-ٰٟـ]/g, '')
      .replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^ء-يٮ-ۓ]/g, '');
  }
  function lev1(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) {
      var diff = 0;
      for (var i = 0; i < a.length; i++) if (a[i] !== b[i] && ++diff > 1) return false;
      return diff === 1;
    }
    if (a.length > b.length) { var t = a; a = b; b = t; }
    var i2 = 0, j = 0, d = 0;
    while (i2 < a.length && j < b.length) {
      if (a[i2] === b[j]) { i2++; j++; }
      else { j++; if (++d > 1) return false; }
    }
    return true;
  }
  /* فهرس قاموس بصورة الحرف الموحّدة (قياس 1.13) مع إرجاع الصورة الأصلية */
  var dictNorm = null, dictBuckets = null;
  function buildDictNorm() {
    var dict = window.HULLAT_DICT || {};
    /* كلمات قرآنية ودينية شائعة غائبة عن قاموس الكتابين (لقطة Hilal:
       «متاكبها» و«الدنياء» في نسخ النص) حتى يجدها المصحّح مرشّحة */
    ('مناكبها فامشوا النشور إعمارها استخلفنا تحصين تقوى المحشر الحساب ' +
     'الجنة النار القبر البعث الدنيا الآخرة الصلاة الزكاة الصيام الحج ' +
     'المسجد القرآن الحديث السنة الإيمان الإسلام المسلمين المؤمنين ' +
     'الرزق البركة الهدى النور الظلمات الشيطان الملائكة الأنبياء الرسل ' +
     'القيامة الجنة جهنم الفردوس الكوثر الشفاعة التوبة الاستغفار الدعاء')
      .split(' ').forEach(function (w) { if (!dict[w]) dict[w] = 5; });
    /* كلمات عربية حديثة شائعة غائبة عن قاموس الكتابين التراثيين
       (قياس 1.64: صفحة حقوق نشر Hilal كانت كلماتها الصحيحة نفسها
       تُفسَد لجهل القاموس بها «الحقوق»←«الحلوق»، والمشوّهة لا تجد
       مرشّحة «محموظة» و«يورسعيد»؛ بهذه القائمة حُميت الصحيحة
       وصُحّحت المشوّهة، وعلى 8 صفحات معروفة النص لم تفسد صفحة) */
    ('محفوظة الحقوق الطبعة الناشر الإيداع الترقيم الدولي التوزيع مكتبة فاكس ميدان زينب بورسعيد ' +
     'القاهرة الإسكندرية الجيزة المنصورة طنطا أسيوط سوهاج المنيا بني سويف الفيوم الشرقية ' +
     'الغربية الدقهلية البحيرة كفر الشيخ دمياط الإسماعيلية السويس البحر الأحمر الوادي الجديد ' +
     'مطروح شمال سيناء جنوب عمان مسقط صلالة نزوى صحار عبري الرستاق صور خصب البريمي ظفار ' +
     'الداخلية الباطنة الظاهرة الوسطى مسندم السعودية الرياض جدة مكة المدينة الدمام الكويت ' +
     'الدوحة البحرين الإمارات دبي أبوظبي الشارقة قطر الأردن العراق بغداد سوريا دمشق لبنان ' +
     'بيروت فلسطين القدس اليمن صنعاء السودان الخرطوم ليبيا طرابلس تونس الجزائر المغرب الرباط ' +
     'موريتانيا مصر العربية الجمهورية المملكة السلطنة الدولة الحكومة الوزارة الوزير الرئيس ' +
     'الملك السلطان الأمير الأستاذ الدكتور المهندس المحامي القاضي الطبيب المعلم المدرسة ' +
     'الجامعة الكلية المعهد المكتبات الكتاب الكتب الصفحة الصفحات الفصل الباب الجزء المجلد ' +
     'النسخة الطبعات النشر المؤلف الكاتب الشاعر القارئ القراء القراءة الكتابة اللغة الأدب ' +
     'التاريخ الجغرافيا العلوم الرياضيات الفيزياء الكيمياء الأحياء الطب الهندسة القانون ' +
     'الاقتصاد السياسة المجتمع الثقافة الحضارة التراث الفن الموسيقى الشعر القصة الرواية المسرح ' +
     'السينما الصحافة الإعلام الجريدة المجلة الخبر الأخبار المقال التقرير البحث الدراسة ' +
     'التحليل النتيجة المقدمة الخاتمة الفهرس المصدر المرجع المراجع الهامش الحاشية التعليق ' +
     'الشرح التفسير الترجمة المترجم الأصل النص الكلمة الجملة الفقرة السطر الحرف الحروف المعنى ' +
     'الدلالة الأسلوب البلاغة النحو الصرف الإملاء الخط الورق الحبر القلم الدفتر المجلدات ' +
     'الأوراق الوثيقة الرسالة الخطاب البريد الهاتف الحاسوب الإنترنت البيت المنزل الغرفة ' +
     'النافذة الجدار السقف الأرض الشارع الطريق القرية الحي السوق المحل الدكان المطعم الفندق ' +
     'المستشفى الصيدلية المسجد الكنيسة الحديقة المزرعة الحقل البستان الشجرة النخلة الوردة ' +
     'الزهرة الثمرة الماء النهر الجبل الصحراء الرمل الحجر الشمس القمر النجم السماء السحاب ' +
     'المطر الريح الهواء النار النور الظلام الليل النهار الصباح المساء الظهر العصر العشاء ' +
     'الفجر اليوم غدا أمس الأسبوع الشهر السنة العام الساعة الدقيقة الوقت الزمن الماضي الحاضر ' +
     'المستقبل البداية النهاية الأول الثاني الثالث الرابع الخامس السادس السابع الثامن التاسع ' +
     'العاشر الأخير القديم الكبير الصغير الطويل القصير الجميل القبيح الحسن السيئ الخير الشر ' +
     'الحق الباطل الصدق الكذب العدل الظلم الحب الكره الفرح الحزن الخوف الأمل اليأس القوة الضعف ' +
     'الصحة المرض الحياة الموت الروح القلب العقل الجسم الرأس الوجه العين الأذن الأنف الفم اليد ' +
     'الرجل الدم العظم الجلد المرأة الولد البنت الطفل الشاب العجوز الأب الأم الأخ الأخت الابن ' +
     'الابنة الزوج الزوجة الصديق الجار الضيف العدو الناس الشعب الأمة القبيلة العائلة الأسرة ' +
     'الأهل العمل الوظيفة المهنة التجارة الصناعة الزراعة البناء النقل السفر الرحلة السيارة ' +
     'الطائرة القطار السفينة المركب الجسر الميناء المطار المحطة البنك المال السعر الثمن البيع ' +
     'الشراء الدين القرض الراتب الأجر الربح الخسارة السوقة البضاعة السلعة المنتج المصنع الشركة ' +
     'المؤسسة الإدارة المكتب الموظف المدير العامل الفلاح التاجر البائع المشتري الزبون العميل ' +
     'الشريك الطعام الخبز الأرز اللحم السمك الدجاج البيض الحليب الجبن السكر الملح الشاي القهوة ' +
     'العصير الفاكهة التفاح البرتقال الموز العنب التمر الزيتون الخضار البطاطس الطماطم البصل ' +
     'الثوم الفلفل الليمون البطيخ الخيار الجزر الباذنجان الكوسة الملوخية الفول العدس الحمص ' +
     'الملابس الثوب القميص البنطلون الفستان الحذاء القبعة العباءة العمامة الخمار الجلباب ' +
     'البدلة المعطف الذهب الفضة الحديد النحاس الخشب الزجاج البلاستيك القماش المعدن الرخام ' +
     'الأزرق الأخضر الأصفر الأبيض الأسود البني الرمادي البرتقالي الوردي البنفسجي الذهبي الفضي ' +
     'قال يقول قالت كان يكون أصبح صار ظل بات ليس عند لدى بين فوق تحت أمام خلف يمين داخل خارج ' +
     'قرب بعيد نحو حول ضد دون غير سوى كل بعض أي شيء أمر حال وقت مكان زمان يوم ليل ساعة مرة ' +
     'أخرى أيضا كذلك هكذا لذلك لكن بل ثم أو أم هل لم لن لا ما إن أن كأن ليت لعل حتى إذا لو ' +
     'لولا حيث حين عندما قبل بعد منذ عبر خلال أثناء تجاه إزاء حيال قبيل قريب سريع بطيء سهل صعب ' +
     'ممكن مستحيل ضروري مهم خطير عظيم كبير صغير كثير قليل أكثر أقل أفضل أحسن أجمل أطول أقصر ' +
     'أسرع أبطأ أقوى أضعف أغنى أفقر أعلى أدنى أول آخر نفس ذات عين وجه يد رأس قلب روح عقل فكر ' +
     'رأي نظر سمع بصر علم معرفة جهل حكمة فهم ذكاء غباء شجاعة جبن كرم بخل صبر جزع رضا غضب حلم ' +
     'عنف لطف قسوة رحمة عذاب نعمة بلاء محنة فرج ضيق سعة رزق فقر غنى جوع شبع عطش ري تعب راحة ' +
     'نوم يقظة رؤية خيال وهم حقيقة شك يقين ظن احتمال تأكيد نفي إثبات سؤال جواب كلام حديث خبر ' +
     'قصة حكاية مثل موعظة نصيحة وصية عهد وعد قسم شهادة بينة دليل برهان حجة منطق قياس استنتاج ' +
     'مقدمة نتيجة سبب علة غاية هدف قصد نية إرادة اختيار قرار حكم قضاء قانون نظام قاعدة مبدأ ' +
     'أصل فرع نوع جنس فصل باب جزء نصف ربع ثلث خمس سدس سبع ثمن تسع عشر مئة ألف مليون واحد اثنان ' +
     'ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة عشرة عشرون ثلاثون أربعون خمسون ستون سبعون ثمانون ' +
     'تسعون مائتان ثلاثمائة أربعمائة خمسمائة ستمائة سبعمائة ثمانمائة تسعمائة السبت الأحد ' +
     'الاثنين الثلاثاء الأربعاء الخميس الجمعة يناير فبراير مارس أبريل مايو يونيو يوليو أغسطس ' +
     'سبتمبر أكتوبر نوفمبر ديسمبر محرم صفر ربيع جمادى رجب شعبان رمضان شوال ذو القعدة الحجة عيد ' +
     'أضحى فطر مولد هجرة ميلاد وفاة زواج طلاق خطوبة عرس جنازة دفن قبر مقبرة مسجد مصلى محراب ' +
     'منبر مئذنة قباب قبة ضريح مقام ولي صالح نبي رسول صحابي تابع إمام فقيه عالم محدث مفسر قارئ ' +
     'حافظ مجتهد مفتي واعظ خطيب مؤذن خادم عامل حارس بواب سائق طباخ خباز جزار نجار حداد خياط ' +
     'حلاق بناء مهندس طبيب صيدلي ممرض جراح طبيبة معلمة طالبة تلميذ تلميذة أستاذة مديرة موظفة ' +
     'كاتبة شاعرة أديبة فنانة ممثلة مغنية راقصة رسامة مصورة صحفية مذيعة باحثة مترجمة سيدة سيد ' +
     'آنسة فتاة امرأة نساء رجال أطفال شباب شيوخ عجائز أمهات آباء إخوة أخوات أبناء بنات أحفاد ' +
     'جد حفيد حفيدة عم عمة خال خالة ابن ابنة زوجة أرملة مطلقة عزباء متزوجة حامل مرضعة والدة ' +
     'والدان أهل أقارب أنساب أصهار جيران أصدقاء أصحاب رفاق زملاء شركاء خصوم أعداء حلفاء أنصار ' +
     'أتباع قادة زعماء ملوك أمراء سلاطين خلفاء ولاة قضاة وزراء سفراء قناصل نواب شعب مجلس ' +
     'برلمان حكومة دولة جمهورية مملكة إمارة سلطنة خلافة إمبراطورية مقاطعة محافظة ولاية مدينة ' +
     'قرية بلدة ناحية حي شارع زقاق ساحة حديقة متنزه ملعب ناد متحف مسرح سينما مقهى مطعم فندق ' +
     'نزل خان سوق بازار دكان مخزن مستودع مصنع ورشة معمل مختبر مستشفى عيادة صيدلية مدرسة جامعة ' +
     'كلية معهد أكاديمية روضة حضانة دار أيتام ملجأ سجن محكمة مركز شرطة نقطة حدود جمرك ميناء ' +
     'مطار محطة موقف مرآب جسر نفق سد قناة ترعة بئر نبع شلال بحيرة بركة مستنقع واحة جزيرة شبه ' +
     'خليج مضيق محيط بحر نهر واد هضبة جبل قمة سفح منحدر كهف مغارة صحراء رمال كثبان سراب واحات ' +
     'نخيل بساتين حقول مزارع مراع غابات أشجار أزهار ورود أعشاب نباتات ثمار فواكه خضروات حبوب ' +
     'بقول توابل طبية عطور بخور مسك عنبر عود كافور زعفران قرفة هيل قرنفل زنجبيل كركم فلفل أسود ' +
     'أبيض ملح سكر عسل دبس خل زيت سمن زبدة قشطة لبن رايب زبادي قريش بيض لحم دجاج بط إوز حمام ' +
     'سمك جمبري سرطان محار رقم ناشر ترقيم إيداع توزيع طبعة حقوق محفوظ دولي مكتب عنوان هاتف ' +
     'بريد صندوق منطقة')
      .split(' ').forEach(function (w) { if (!dict[w]) dict[w] = 5; });
    dictNorm = {};
    Object.keys(dict).forEach(function (w) {
      var n = bareWord(w);
      if (!n) return;
      var e = dictNorm[n];
      if (!e) dictNorm[n] = { orig: w, freq: dict[w] };
      else { e.freq += dict[w]; if (dict[w] > (dict[e.orig] || 0)) e.orig = w; }
    });
    /* فهرس مرشحات بطول الكلمة وأول حرفها/آخره (1.58): مسح القاموس كله
       (١٢ ألف كلمة) لكل كلمة مشوّهة في كتاب ٦٣ صفحة جمّد الواجهة بعد
       آخر صفحة حتى بدا التحويل معلّقًا وزر الإلغاء ميتًا */
    dictBuckets = { first: {}, last: {} };
    Object.keys(dictNorm).forEach(function (n) {
      var kf = n.length + '|' + n[0], kl = n.length + '|' + n[n.length - 1];
      (dictBuckets.first[kf] || (dictBuckets.first[kf] = [])).push(n);
      (dictBuckets.last[kl] || (dictBuckets.last[kl] = [])).push(n);
    });
  }
  function dictHas(bare) {
    if (!dictNorm) buildDictNorm();
    if (dictNorm[bare]) return true;
    /* حارس السوابق الشائعة: «وكذلك» صحيحة وإن غابت عن قاموس الكتابين */
    var prefixes = ['وال', 'فال', 'بال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل', 'ك', 'س'];
    for (var i = 0; i < prefixes.length; i++) {
      var p = prefixes[i];
      if (bare.indexOf(p) === 0 && bare.length > p.length + 2 && dictNorm[bare.slice(p.length)])
        return true;
    }
    return false;
  }
  function dictCandidates(bare) {
    if (!dictNorm) buildDictNorm();
    var out = [], seen = {};
    for (var len = bare.length - 1; len <= bare.length + 1; len++) {
      var lists = [dictBuckets.first[len + '|' + bare[0]],
                   dictBuckets.last[len + '|' + bare[bare.length - 1]]];
      for (var li = 0; li < lists.length; li++) {
        var list = lists[li] || [];
        for (var i = 0; i < list.length; i++) {
          var n = list[i];
          if (seen[n]) continue;
          seen[n] = 1;
          var e = dictNorm[n];
          if (n !== bare && e.freq >= 1 && lev1(bare, n)) out.push(e);
        }
      }
    }
    return out.sort(function (a, b) { return b.freq - a.freq; })
      .map(function (e) { return e.orig; });
  }
  /* ناتج OCR من الجسر: JSON {text, low[]} أو نص عادي (توافق رجعي) */
  function parseOcrPayload(payload) {
    try {
      var o = JSON.parse(payload);
      if (o && typeof o.text === 'string') return { text: o.text, low: o.low || [] };
    } catch (e) {}
    return { text: String(payload || ''), low: [] };
  }
  /* تصحيح تلقائي صارم للكلمات منخفضة الثقة + جمع الباقي للمراجعة.
     1.58: خطة تصحيح ثم مرور واحد على النص؛ قبلها كان كل تصحيح
     تعبيرًا نمطيًا على نص الكتاب كله ومسحًا للقاموس كله لكل كلمة،
     فتجمّدت الواجهة بعد آخر صفحة (قياس مضيف: ١٥٫٥ ثانية لكتاب
     ٦٣ صفحة، وعلى هاتف ضعيف دقائق) وبدت الورقة معلّقة والإلغاء ميتًا */
  function ocrPlanWord(plan, w) {
    var bare = bareWord(w);
    if (bare.length < 3 || dictHas(bare) || plan.seen[bare]) return;
    plan.seen[bare] = 1;
    var cand = dictCandidates(bare);
    if (cand.length < 1 && bare.length >= 7) {
      /* كلمة ملتصقة من كلمتين في القراءة («ميدانالسيدة» في لقطة
         Hilal): تُفصل إن كان شطراها كلمتين في القاموس، قياس 1.64
         رفع الصحيحة بلا إفساد صفحة؛ منخفضة الثقة وحدها تصل هنا */
      var splitAt = -1;
      for (var si = 3; si <= bare.length - 3; si++) {
        if (dictNorm[bare.slice(0, si)] && dictHas(bare.slice(si))) splitAt = si;
      }
      if (splitAt > 0) {
        var partB = bare.slice(splitAt);
        plan.fix[w] = dictNorm[bare.slice(0, splitAt)].orig + ' ' +
          (dictNorm[partB] ? dictNorm[partB].orig : partB);
        plan.cands[w] = [plan.fix[w]];
        return;
      }
    }
    if (cand.length >= 1) {
      /* قياس 1.13: المرشّحة الأعلى تكرارًا مع قاموس أوسع.
         قياس 1.47 على 11 صفحة حقيقية: قبول مرشّحة التكرار 1
         (كلمة وردت مرة في الكتابين) مع قائمة ثقة <80 رفع F1
         من 47.8 إلى 50.2 بصفر إفساد؛ مسافة تحرير 2 خفضته
         إلى 50.4 على مجموعة 1.13 فلم تُعتمد */
      plan.fix[w] = cand[0];
      plan.cands[w] = cand;
    } else {
      plan.review[w] = [];
    }
  }
  function applyOcrPlan(text, plan) {
    var replaced = {};
    var out = String(text || '').split(/(\s+)/).map(function (tok) {
      var rep = plan.fix[tok];
      if (rep) { replaced[tok] = 1; return rep; }
      return tok;
    }).join('');
    Object.keys(plan.fix).forEach(function (w) {
      if (!replaced[w]) plan.review[w] = plan.cands[w].slice(0, 4);
    });
    return { text: out, fixed: Object.keys(replaced).length, review: plan.review };
  }
  function correctOcrText(text, lowWords) {
    var plan = { fix: {}, cands: {}, review: {}, seen: {} };
    (lowWords || []).forEach(function (w) { ocrPlanWord(plan, w); });
    return applyOcrPlan(text, plan);
  }
  /* نسخة مقسّمة لتحويل كتاب كامل: دفعات صغيرة بينها تنفّس للواجهة،
     فتبقى الورقة حيّة وزر الإلغاء يعمل أثناء التنضيد لا القراءة وحدها */
  function correctOcrTextAsync(text, lowWords, isCancelled, onProgress, done) {
    var plan = { fix: {}, cands: {}, review: {}, seen: {} };
    var list = lowWords || [], i = 0;
    var step = function () {
      if (isCancelled && isCancelled()) { done(null); return; }
      var end = Math.min(list.length, i + 250);
      for (; i < end; i++) ocrPlanWord(plan, list[i]);
      if (onProgress) onProgress(i, list.length);
      if (i < list.length) { setTimeout(step, 0); return; }
      /* 1.61: تجميع النص المصحّح نفسه مقسّم، لا كتلة أخيرة متزامنة
         بعد «رُوجعت ٩٧٣ من ٩٧٣» تجمّد الهاتف وتميت الإلغاء */
      applyOcrPlanAsync(text, plan, isCancelled,
        function () { if (onProgress) onProgress(list.length, list.length, 'apply'); },
        done);
    };
    setTimeout(step, 0);
  }
  function applyOcrPlanAsync(text, plan, isCancelled, onProgress, done) {
    var toks = String(text || '').split(/(\s+)/), out = [], replaced = {}, i = 0;
    var tick = function () {
      if (isCancelled && isCancelled()) { done(null); return; }
      var end = Math.min(toks.length, i + 4000);
      for (; i < end; i++) {
        var rep = plan.fix[toks[i]];
        if (rep) { replaced[toks[i]] = 1; out.push(rep); }
        else out.push(toks[i]);
      }
      if (onProgress) onProgress(i, toks.length);
      if (i < toks.length) { setTimeout(tick, 0); return; }
      Object.keys(plan.fix).forEach(function (w) {
        if (!replaced[w]) plan.review[w] = plan.cands[w].slice(0, 4);
      });
      done({ text: out.join(''), fixed: Object.keys(replaced).length, review: plan.review });
    };
    setTimeout(tick, 0);
  }
  /* مراجعة صادقة: كلمات مشكوك فيها مميزة، نقرة تعرض بدائل قريبة */
  function renderOcrReview(review) {
    var box = $('ocrReview');
    if (!box) return;
    var words = Object.keys(review || {});
    if (!words.length) { box.innerHTML = ''; return; }
    var shown = words.slice(0, 80);
    box.innerHTML = '<h2 class="sec"><span class="orn">✦</span> كلمات تحتاج مراجعتك (' +
      E.toArabicDigits(words.length) + ')</h2>' +
      '<p class="note">قراءتها غير مؤكدة وبقيت في النص كما هي؛ انقر كلمة لاختيار بديل قريب أو اتركها وصحّحها في النص.' +
      (words.length > shown.length ? ' تُعرض أول ' + E.toArabicDigits(shown.length) + ' منها.' : '') + '</p>' +
      '<div class="chips">' + shown.map(function (w, i) {
        return '<button class="chip" data-i="' + i + '">' + E.esc(w) + '</button>';
      }).join('') + '</div><div id="ocrAlts"></div>';
    box.querySelectorAll('.chip').forEach(function (chip) {
      chip.onclick = function () {
        var w = words[+chip.dataset.i], alts = review[w] || [];
        var altsBox = $('ocrAlts');
        if (!alts.length) {
          altsBox.innerHTML = '<p class="note">لا بديل قريب في القاموس لـ«' + E.esc(w) + '»؛ صحّحها يدويًا في النص.</p>';
          return;
        }
        altsBox.innerHTML = '<p class="note">بدائل «' + E.esc(w) + '»:</p><div class="chips">' +
          alts.map(function (a) { return '<button class="chip alt-chip">' + E.esc(a) + '</button>'; }).join('') + '</div>';
        altsBox.querySelectorAll('.alt-chip').forEach(function (b) {
          b.onclick = function () {
            var ta = $('mkText');
            ta.value = ta.value.split(w).join(b.textContent); updateMkCount();
            chip.remove(); altsBox.innerHTML = '';
            toast('صُحّحت إلى «' + b.textContent + '»');
          };
        });
      };
    });
  }

  /* تحويل كتاب PDF مصوّر إلى منضّد: تنبيه صادق، تقدم حقيقي، إلغاء واستئناف.
     1.65 بطلب Hilal: زر «إخفاء» يخفي ورقة التحويل ويتركه يعمل في
     الخلفية أثناء استعماله التطبيق، وشريط ظاهر فيه التقدم و«إلغاء
     التحويل» و«إظهار»، وعند الاكتمال يُضاف الكتاب المنضّد تلقائيًا
     إلى مكتبتي مع إشعار واضح، وإن أُغلق التطبيق استُؤنف التحويل
     عند فتحه من الصفحات المحفوظة (ocrPending). */
  var ocrConverting = null; // {id,title,pages,cancelled,background,sheetOpen,labelText,pct}
  function setConvLabel(conv, msg, pct) {
    conv.labelText = msg;
    if (typeof pct === 'number') conv.pct = pct;
    var label = $('ocrProgLabel'), bar = $('ocrProgBar');
    if (label && conv.sheetOpen) label.textContent = msg;
    if (bar && conv.sheetOpen && typeof conv.pct === 'number')
      bar.style.width = conv.pct + '%';
    var bg = $('ocrBgLabel');
    if (bg && conv.background && ocrConverting === conv)
      bg.textContent = 'تحويل «' + conv.title + '» في الخلفية — ' + msg;
    var mini = $('ocrBgMini');
    if (mini && conv.background && conv.barHidden && ocrConverting === conv)
      mini.textContent = 'تحويل جارٍ' + (typeof conv.pct === 'number' && conv.pct
        ? ' · ' + E.toArabicDigits(conv.pct) + '٪' : '');
  }
  function hideOcrBgBar() {
    $('ocrBgBar').style.display = 'none';
    var mini = $('ocrBgMini'); if (mini) mini.style.display = 'none';
  }
  /* 1.66 بملاحظة Hilal: شريط التحويل في الخلفية لا يختفي —
     زر «إخفاء» في الشريط نفسه يخفيه والتحويل يكمل، ويبقى زر
     صغير «تحويل جارٍ» لا يحجب الاستعمال يعيده بنقرة، وإشعار
     الاكتمال يظهر ولو كان الشريط مخفيًا */
  function hideOcrBgBarOnly(conv) {
    conv.barHidden = true;
    $('ocrBgBar').style.display = 'none';
    var mini = $('ocrBgMini');
    mini.textContent = 'تحويل جارٍ' + (typeof conv.pct === 'number' && conv.pct
      ? ' · ' + E.toArabicDigits(conv.pct) + '٪' : '');
    mini.onclick = function () { showOcrBgBar(conv); };
    mini.style.display = 'block';
    toast('أُخفي الشريط والتحويل يكمل؛ انقر «تحويل جارٍ» لإعادته');
  }
  function showOcrBgBar(conv) {
    conv.barHidden = false;
    var bar = $('ocrBgBar');
    $('ocrBgMini').style.display = 'none';
    $('ocrBgLabel').textContent = 'تحويل «' + conv.title +
      '» في الخلفية — ' + (conv.labelText || 'تبدأ القراءة…');
    var showBtn = $('ocrBgShow'), hideBtn = $('ocrBgHide'),
        cancelBtn = $('ocrBgCancel');
    showBtn.textContent = 'إظهار'; showBtn.style.display = '';
    hideBtn.textContent = 'إخفاء'; hideBtn.style.display = '';
    cancelBtn.textContent = 'إلغاء التحويل'; cancelBtn.style.display = '';
    showBtn.onclick = function () { showConvSheet(conv); };
    hideBtn.onclick = function () { hideOcrBgBarOnly(conv); };
    cancelBtn.onclick = function () { cancelConversion(conv); };
    bar.style.display = 'flex';
  }
  /* إشعار واضح باقٍ حتى يراه: نجاح الإضافة أو خطأ في الخلفية */
  function showOcrNotice(msg, goLibrary) {
    var bar = $('ocrBgBar');
    $('ocrBgMini').style.display = 'none';
    $('ocrBgHide').style.display = 'none';
    $('ocrBgLabel').textContent = msg;
    var showBtn = $('ocrBgShow'), cancelBtn = $('ocrBgCancel');
    if (goLibrary) {
      showBtn.textContent = 'مكتبتي'; showBtn.style.display = '';
      showBtn.onclick = function () {
        hideOcrBgBar(); renderLibrary(); show('home');
      };
    } else showBtn.style.display = 'none';
    cancelBtn.textContent = 'إغلاق'; cancelBtn.style.display = '';
    cancelBtn.onclick = hideOcrBgBar;
    bar.style.display = 'flex';
  }
  function cancelConversion(conv) {
    /* 1.58: الإلغاء يعمل في القراءة والتنضيد معًا؛ قبلها كان
       يُفحص قبل الصفحات غير المقروءة وحدها، فبعد آخر صفحة
       أو أثناء تنضيد الكتاب كله لا يحدث شيء ويعلّق التطبيق */
    conv.cancelled = true;
    if (window.Android && Android.pdfOcrCancel) Android.pdfOcrCancel();
    setConvLabel(conv, 'جارٍ إلغاء التحويل…');
    toast('يُوقف التحويل؛ ما قُرئ محفوظ للاستئناف');
  }
  function showConvSheet(conv) {
    conv.background = false; conv.sheetOpen = true;
    hideOcrBgBar();
    openSheet('<h3>جارٍ تحويل «' + E.esc(conv.title) + '»</h3>' +
      '<div class="ocrprog"><i id="ocrProgBar" style="width:' +
      (conv.pct || 0) + '%"></i></div>' +
      '<p class="note" id="ocrProgLabel" style="padding:0">' +
      E.esc(conv.labelText || 'تبدأ القراءة…') + '</p>' +
      '<p class="note" style="padding:0">«إخفاء» يخفي هذه الورقة ويترك ' +
      'التحويل يعمل في الخلفية أثناء استعمالك التطبيق، ويُضاف الكتاب ' +
      'المنضّد تلقائيًا إلى مكتبتك عند اكتماله. ويمكنك إلغاء التحويل ' +
      'أو إغلاق التطبيق؛ ما قُرئ محفوظ ويُستأنف من حيث توقف.</p>' +
      '<div class="row" style="padding:0">' +
      '<button class="btn" id="ocrHide">إخفاء</button>' +
      '<button class="btn alt" id="ocrCancel">إلغاء التحويل</button></div>',
      function (sheet) {
        sheet.querySelector('#ocrHide').onclick = function () {
          conv.background = true; conv.sheetOpen = false;
          closeSheet(); showOcrBgBar(conv);
          toast('يعمل التحويل في الخلفية؛ استعمل التطبيق كما تشاء');
        };
        sheet.querySelector('#ocrCancel').onclick = function () {
          cancelConversion(conv);
        };
      });
  }
  window.HullatOcrProgress = function (payload) {
    var data; try { data = JSON.parse(payload); } catch (e) { return; }
    if (!ocrConverting || data.id !== ocrConverting.id) return;
    setConvLabel(ocrConverting, (data.pages && data.done >= data.pages)
      ? 'قُرئت الصفحات كلها (' + E.toArabicDigits(data.pages) + ')، جارٍ التنضيد…'
      : 'قُرئت الصفحة ' + E.toArabicDigits(data.done) +
        ' من ' + E.toArabicDigits(data.pages) + ' — القراءة داخل هاتفك دون اتصال',
      data.pages ? Math.round(100 * data.done / data.pages) : undefined);
  };
  function convertPdfToTypeset(meta) {
    if (ocrConverting) { showConvSheet(ocrConverting); return; }
    var start = function (done, pages) {
      var resume = done > 0 && done < pages;
      openSheet('<h3>تحويل «' + E.esc(meta.title) + '» كتابًا منضّدًا</h3>' +
        '<p class="note" style="padding:0">تُقرأ صفحات الكتاب كلها (' + E.toArabicDigits(pages || meta.pages || 0) +
        ' صفحة) داخل هاتفك دون اتصال، وقد تأخذ وقتًا بحسب عددها.' +
        (resume ? ' قُرئ منها ' + E.toArabicDigits(done) + ' صفحة سلفًا، فيُستأنف من حيث توقف.' : '') + '</p>' +
        '<p class="note" style="padding:0">تنبيه صادق: قراءة الخطوط القديمة المشكّلة أخطاؤها كثيرة، ' +
        'فالناتج يحتاج مراجعتك وتصحيحك في الكتاب المنضّد، ولا يغني عن النص النظيف إن وُجد.</p>' +
        (pdfCorrectionCount(meta.id)
          ? '<p class="note" style="padding:0">الصفحات التي صحّحتها بنفسك (' +
            E.toArabicDigits(pdfCorrectionCount(meta.id)) +
            ') تدخل التحويل بنصك النظيف كما حفظته، لا بقراءة الآلة.</p>' : '') +
        '<div class="row" style="padding:0"><button class="btn" id="ocrStart">' +
        (resume ? 'استئناف التحويل' : 'بدء التحويل') + '</button>' +
        '<button class="btn alt" id="ocrLater">ليس الآن</button></div>',
        function (sheet) {
          sheet.querySelector('#ocrLater').onclick = closeSheet;
          sheet.querySelector('#ocrStart').onclick = function () { startPdfOcr(meta); };
        });
    };
    if (!bridgeCall('pdfOcrState', [meta.id], function (ok, payload) {
      var data = null;
      if (ok) { try { data = JSON.parse(payload); } catch (e) { data = null; } }
      start(data ? data.done : 0, data ? data.pages : (meta.pages || 0));
    })) toast('قراءة الصفحات متاحة في تطبيق الهاتف');
  }
  function startPdfOcr(meta, opts) {
    opts = opts || {};
    var conv = { id: meta.id, title: meta.title, pages: meta.pages || 0,
      cancelled: false, background: !!opts.background, sheetOpen: false,
      labelText: 'تبدأ القراءة…', pct: 0 };
    ocrConverting = conv;
    /* يبقى طلب التحويل محفوظًا حتى يكتمل أو يُلغى: إن أُغلق
       التطبيق أثناءه استُؤنف عند فتحه من الصفحات المقروءة */
    store.set('ocrPending', { id: meta.id, title: meta.title,
      pages: meta.pages || 0 });
    if (conv.background) {
      showOcrBgBar(conv);
      if (opts.resumed)
        toast('يستأنف تحويل «' + meta.title + '» في الخلفية من حيث توقف');
    } else showConvSheet(conv);
    var finishCancel = function () {
      var wasSheet = conv.sheetOpen;
      if (ocrConverting === conv) ocrConverting = null;
      conv.sheetOpen = false; conv.background = false;
      store.set('ocrPending', null);
      hideOcrBgBar();
      if (wasSheet) closeSheet();
      toast('أُلغي التحويل؛ ما قُرئ محفوظ، واضغط «تحويله كتابًا منضّدًا» للاستئناف من حيث توقف');
    };
    if (!bridgeCall('pdfOcr', [meta.id], function (ok, payload) {
      if (conv.cancelled) { finishCancel(); return; }
      if (!ok) {
        var wasBg = conv.background, wasSheet2 = conv.sheetOpen;
        if (ocrConverting === conv) ocrConverting = null;
        conv.sheetOpen = false; conv.background = false;
        store.set('ocrPending', null);
        if (wasSheet2) closeSheet();
        toast(payload);
        if (wasBg) showOcrNotice('توقف تحويل «' + meta.title + '»: ' + payload, false);
        else hideOcrBgBar();
        return;
      }
      /* التنضيد مقسّم نبضات متنازلة، في الورقة أو الخلفية،
         فلا تجميد ولا إلغاء ميت */
      setConvLabel(conv, 'قُرئت الصفحات كلها، جارٍ التنضيد…', 100);
      var parsed = parseOcrPayload(payload);
      correctOcrTextAsync(parsed.text, parsed.low,
        function () { return conv.cancelled; },
        function (doneWords, totalWords, phase) {
          setConvLabel(conv, phase === 'apply'
            ? 'اكتملت مراجعة الكلمات، جارٍ تجميع النص المصحّح…'
            : 'جارٍ التنضيد… رُوجعت ' + E.toArabicDigits(doneWords) +
              ' من ' + E.toArabicDigits(totalWords) + ' كلمة مشكوك فيها');
        },
        function (corrected) {
          if (!corrected || conv.cancelled) { finishCancel(); return; }
          /* 1.61: ما بعد اكتمال مراجعة الكلمات كان كتلة متزامنة
             واحدة — تنظيف النص كله وتحليله فصولًا وتجميع HTML
             وحفظ ملفه وفهرسه وفتح الكتاب مصفّحًا — فتجمّد هاتف
             Hilal عند «رُوجعت ٩٧٣ من ٩٧٣»، ومات إلغاء التحويل،
             واستحال الرجوع لمكتبتي. الآن كل خطوة نبضات متنازلة
             للواجهة بورقة حيّة تعلن مرحلتها، والإلغاء يعمل حتى
             لحظة الإضافة للمكتبة، والنهاية مكتبتي والكتاب فيها
             لا فتحه مصفّحًا كله دفعة واحدة. */
          var setLabel = function (msg) { setConvLabel(conv, msg); };
          var cancelled = function () { return conv.cancelled; };
          var entry = null;
          var abort = function () {
            if (entry) blobDelete(bookBlob(entry.id));
            finishCancel();
          };
          setLabel('اكتملت مراجعة الكلمات، جارٍ تنظيف النص…');
          cleanOcrTextAsync(corrected.text, cancelled, null, function (text) {
            if (text === null || conv.cancelled) { abort(); return; }
            if (!text) {
              var wasBg2 = conv.background, wasSheet3 = conv.sheetOpen;
              if (ocrConverting === conv) ocrConverting = null;
              conv.sheetOpen = false; conv.background = false;
              store.set('ocrPending', null);
              if (wasSheet3) closeSheet();
              toast('لم يخرج نص صالح للتنضيد من هذا الكتاب');
              if (wasBg2) showOcrNotice(
                'لم يخرج نص صالح للتنضيد من «' + meta.title + '»', false);
              else hideOcrBgBar();
              return;
            }
            setLabel('جارٍ بناء فصول الكتاب…');
            E.parseTextAsync(text, { title: meta.title, author: 'من كتاب مصوّر' },
              cancelled, null, function (book) {
              if (!book || conv.cancelled) { abort(); return; }
              setLabel('جارٍ تجميع صفحات الكتاب المنضّد…');
              E.renderBookHTMLAsync(book, settings.readTheme, cancelled, null,
                function (html) {
                if (!html || conv.cancelled) { abort(); return; }
                /* حفظ الفهرس لا يكتب سجل مكتبة ضخمًا: إن بقي ترحيل
                   1.60 جاريًا انتظرناه نبضات متنازلة قبل الإضافة */
                var waits = 0;
                var saveStep = function () {
                  if (conv.cancelled) { abort(); return; }
                  if (migrationQueue.length && waits++ < 600) {
                    setLabel('جارٍ حفظ الكتاب في مكتبتك…');
                    setTimeout(saveStep, 50);
                    return;
                  }
                  setLabel('جارٍ حفظ الكتاب في مكتبتك…');
                  setTimeout(function () {
                    if (conv.cancelled) { abort(); return; }
                    entry = { id: 'u' + Date.now().toString(36),
                      title: book.title, author: book.author };
                    setBookHtml(entry, html);
                    setTimeout(function () {
                      /* آخر لحظة للإلغاء: قبل دخول الكتاب مكتبته */
                      if (conv.cancelled) { abort(); return; }
                      userBooks.unshift(entry);
                      persistBooks();
                      setTimeout(function () {
                        if (window.Android && Android.pdfOcrDone)
                          Android.pdfOcrDone(meta.id);
                        var wasBg3 = conv.background, wasSheet4 = conv.sheetOpen;
                        if (ocrConverting === conv) ocrConverting = null;
                        conv.sheetOpen = false; conv.background = false;
                        store.set('ocrPending', null);
                        if (wasSheet4) closeSheet();
                        renderLibrary();
                        var doneMsg = 'صار «' + meta.title +
                          '» كتابًا منضّدًا كاملًا في مكتبتك' +
                          (corrected.fixed
                            ? '؛ صُحّحت ' + E.toArabicDigits(corrected.fixed) + ' كلمة معجميًا'
                            : '') + '؛ راجعه وصحّح ما أخطأت فيه القراءة';
                        if (wasBg3) {
                          /* لا نسحبه من ما يفعله: إشعار واضح باقٍ
                             والكتاب أُضيف تلقائيًا إلى مكتبتي */
                          showOcrNotice('أُضيف «' + meta.title +
                            '» كتابًا منضّدًا إلى مكتبتي', true);
                          toast(doneMsg);
                        } else {
                          hideOcrBgBar();
                          show('home');
                          toast(doneMsg);
                        }
                      }, 0);
                    }, 0);
                  }, 0);
                };
                saveStep();
              });
            });
          });
        });
    })) {
      var wasSheet5 = conv.sheetOpen;
      ocrConverting = null; conv.sheetOpen = false; conv.background = false;
      store.set('ocrPending', null);
      hideOcrBgBar();
      if (wasSheet5) closeSheet();
      toast('قراءة الصفحات متاحة في تطبيق الهاتف');
    }
  }
  /* شارة «الحجم الطبيعي · النسبة٪»: تظهر عند تغيّر الحجم تكبيرًا أو
     تصغيرًا ثم تختفي وحدها بعد ٢٫٥ ثانية إن لم تُنقر فلا تحجب الصفحة،
     وتعود عند تغيير الحجم من جديد؛ السحب وحده لا يعيدها، ونقرتها
     قبل اختفائها تعيد الحجم الطبيعي كما كان.
     1.75 بملاحظة Hilal: كانت تظهر مع كل تمرير/تقليب وهي مكبّرة
     (لقطته ١٢٨٪)؛ إكمال التقليب يعيد تطبيق التكبير نفسه على
     الصفحة الجديدة بعد تصفير وسيط فبدا حجمًا جديدًا يُعلَن. الآن
     الإعلان عند تغيير الحجم بفعل القارئ وحده (announce من القرصة
     والنقرة المزدوجة)، وإعادة تطبيق الحجم نفسه عند التقليب
     والسحب والملاءمة مزامنة صامتة لا تُظهر الشارة ولا تجدّد
     مؤقّتها أبدًا، في القارئين معًا */
  var zoomChipState = {};
  function showZoomChip(id, scale, announce) {
    var chip = $(id);
    if (!chip) return;
    var st = zoomChipState[id] || (zoomChipState[id] = { scale: null, timer: null });
    if (scale === 1) {
      clearTimeout(st.timer); st.timer = null; st.scale = null;
      chip.style.display = 'none';
      return;
    }
    chip.textContent = 'الحجم الطبيعي · ' +
      E.toArabicDigits(Math.round(scale * 100)) + '٪';
    if (announce && st.scale !== scale) {
      chip.style.display = 'block';
      clearTimeout(st.timer);
      st.timer = setTimeout(function () {
        chip.style.display = 'none'; st.timer = null;
      }, 2500);
    }
    st.scale = scale;
  }
  /* قرصة تكبير صفحة PDF وسحبها وهي مكبّرة */
  function applyPdfTransform(announce) {
    if (!pdfCur) return;
    $('pdfImg').style.transform = 'translate(' + pdfCur.tx + 'px,' + pdfCur.ty + 'px) scale(' + pdfCur.scale + ')';
    showZoomChip('pdfZoomReset', pdfCur.scale, announce);
  }
  $('pdfZoomReset').onclick = resetPdfZoom;
  var pdfTouch = null;
  $('pdfStage').addEventListener('touchstart', function (ev) {
    if (!pdfCur) return;
    if (ev.touches.length === 2) {
      /* 1.68: القرصة تلغي سحبة التقليب وإكماله فورًا وتبقى
         الصفحة نفسها تحت الإصبعين، لا تقلّب تحت قرصته */
      pdfSettleSeq++; pdfAnimating = false;
      pdfSwipe = null;
      hidePdfNeighbor();
      $('pdfImg').style.transition = 'none';
      applyPdfTransform();
      var mid0 = touchMid(ev.touches), rect0 = $('pdfStage').getBoundingClientRect();
      pdfTouch = { mode: 'pinch', dist: touchDist(ev.touches), scale: pdfCur.scale,
        tx: pdfCur.tx, ty: pdfCur.ty,
        mx: mid0.x - (rect0 ? rect0.left : 0), my: mid0.y - (rect0 ? rect0.top : 0) };
      if (ev.cancelable) ev.preventDefault();
    } else if (ev.touches.length === 1 && pdfCur.scale > 1) {
      pdfTouch = { mode: 'pan', x: ev.touches[0].clientX, y: ev.touches[0].clientY,
        tx: pdfCur.tx, ty: pdfCur.ty, dx: 0, dy: 0, overX: 0 };
    }
  }, { passive: false });
  $('pdfStage').addEventListener('touchmove', function (ev) {
    if (!pdfCur || !pdfTouch) return;
    if (pdfTouch.mode === 'pinch' && ev.touches.length === 2) {
      if (ev.cancelable) ev.preventDefault();
      var d = touchDist(ev.touches);
      if (pdfTouch.dist > 0 && d > 0) {
        pdfCur.scale = Math.min(4, Math.max(0.7, pdfTouch.scale * d / pdfTouch.dist));
        /* 1.68: التكبير حول منتصف الإصبعين فالكلمة بينهما تبقى */
        var mid = touchMid(ev.touches), rect = $('pdfStage').getBoundingClientRect();
        var mx = mid.x - (rect ? rect.left : 0), my = mid.y - (rect ? rect.top : 0);
        var ox = (pdfCur.panX || 0) + (pdfCur.imgW || pdfCur.stageW) / 2;
        var oy = (pdfCur.panY || 0) + (pdfCur.imgH || pdfCur.stageH) / 2;
        var r = pdfCur.scale / pdfTouch.scale;
        pdfCur.tx = mx - ox - r * (pdfTouch.mx - ox - pdfTouch.tx);
        pdfCur.ty = my - oy - r * (pdfTouch.my - oy - pdfTouch.ty);
      }
      clampPdfPan();
      applyPdfTransform(true);
    } else if (pdfTouch.mode === 'pan' && ev.touches.length === 1) {
      if (ev.cancelable) ev.preventDefault();
      pdfTouch.dx = ev.touches[0].clientX - pdfTouch.x;
      pdfTouch.dy = ev.touches[0].clientY - pdfTouch.y;
      var rawTx = pdfTouch.tx + pdfTouch.dx;
      pdfCur.tx = rawTx;
      pdfCur.ty = pdfTouch.ty + pdfTouch.dy;
      clampPdfPan();
      /* ما تجاوز طرف الصفحة: إن كبر عند رفع الإصبع قلّب الصفحة،
         فالسحب داخل الحدود يحرّك فقط ولا يضيع موضع القراءة */
      pdfTouch.overX = rawTx - pdfCur.tx;
      applyPdfTransform();
      /* عند الطرف تطلّ الصفحة المجاورة منزلقة مع التجاوز فلا قفزة عند التقليب */
      if (Math.abs(pdfTouch.overX) > 4) {
        var dir = pdfTouch.overX > 0 ? 1 : -1;
        showPdfNeighbor(dir);
        var W = pdfCur.stageW || window.innerWidth || 400;
        var n = $('pdfImgNext');
        n.style.transition = 'none';
        n.style.transform = 'translate(' + (pdfTouch.overX - dir * W) + 'px,0)';
      } else if (pdfNeighbor) hidePdfNeighbor();
    }
  }, { passive: false });
  function endPdfTouch(ev) {
    if (pdfTouch && pdfTouch.mode === 'pinch' && (!ev.touches || ev.touches.length < 2)) {
      if (pdfCur && pdfCur.scale > 0.95 && pdfCur.scale < 1.05) resetPdfZoom();
      /* 1.68: الإصبع الباقي يكمل سحبًا من موضعه */
      pdfTouch = (pdfCur && pdfCur.scale > 1 && ev.touches && ev.touches.length === 1)
        ? { mode: 'pan', x: ev.touches[0].clientX, y: ev.touches[0].clientY,
            tx: pdfCur.tx, ty: pdfCur.ty, dx: 0, dy: 0, overX: 0 }
        : null;
    } else if (!ev.touches || ev.touches.length === 0) {
      /* مكبّرة وبلغت طرفها ومرّر أبعد أفقيًا: يمينًا التالية ويسارًا السابقة */
      var pan = pdfTouch && pdfTouch.mode === 'pan' ? pdfTouch : null;
      pdfTouch = null;
      if (pan && pdfCur && Math.abs(pan.overX) >= 70 &&
          Math.abs(pan.dx) > Math.abs(pan.dy) * 1.5) {
        var dir = pan.overX > 0 ? 1 : -1;
        showPdfNeighbor(dir);
        settlePdfDrag(dir, true); /* إكمال انزلاق ناعم لا قفزة */
      } else if (pdfNeighbor && !pdfAnimating) hidePdfNeighbor();
    }
  }
  $('pdfStage').addEventListener('touchend', endPdfTouch);
  $('pdfStage').addEventListener('touchcancel', endPdfTouch);

  /* ---------- القارئ ---------- */
  var cur = null; // {id,title,html}
  var pendingJump = null; // علامة قفز من المكتبة تُستهلك عند فتح الكتاب
  function withBookHtml(id, cb) {
    if (overrides[id]) {
      cb(typeof overrides[id] === 'string' ? overrides[id]
        : blobGet(overrideBlob(id)));
      return;
    }
    var ub = userBooks.filter(function (b) { return b.id === id; })[0];
    if (ub) { cb(ub.html || blobGet(bookBlob(id))); return; }
    var bb = BUNDLED.filter(function (b) { return b.id === id; })[0];
    if (bb) readAsset(bb.asset, function (ok, html) { cb(ok ? html : '<p>تعذّر فتح الكتاب</p>'); });
  }
  function scopeCSS(css) {
    return css
      .replace(/@page[^{]*\{[^}]*(\{[^}]*\})?[^}]*\}/g, '')
      .replace(/(^|})\s*body\s*\{/g, '$1#bookBody{')
      .replace(/(^|})\s*(h1[^{,]*|h2[^{,]*|p[^{,]*|ul[^{,]*|ol[^{,]*|li[^{,]*|a[^{,]*|figure[^{,]*|figcaption[^{,]*|img[^{,]*|\.cover[^{,]*|\.frame|\.kicker|\.author|\.orn|\.note|\.verse[^{,]*|\.end|\.toc[^{,]*|\.num|\.isnad|mark)\s*\{/g,
        function (m, pre, sel) { return pre + '#bookBody ' + sel.trim() + '{'; });
  }
  function themeOverride() {
    var t = E.THEMES[settings.readTheme] || E.THEMES.desert;
    if (settings.colorMode === 'bw') {
      /* أبيض وأسود يتغلب على ألوان الكتاب والسمة؛ مع الليلي ينعكس أسود/أبيض */
      t = settings.readTheme === 'night'
        ? { page: '#000000', ink: '#ffffff', accent: '#ffffff', gold: '#ffffff', verse: '#ffffff', muted: '#dddddd', frame: '#ffffff' }
        : { page: '#ffffff', ink: '#000000', accent: '#000000', gold: '#000000', verse: '#000000', muted: '#333333', frame: '#000000' };
    }
    return '#bookBody{background:' + t.page + ' !important;color:' + t.ink + ' !important;' +
      'font-size:' + settings.font + 'px !important;padding:1.2rem 1.1rem 4rem}' +
      '#bookBody h2{color:' + t.accent + ' !important}' +
      '#bookBody .verse{color:' + t.verse + ' !important}' +
      '#bookBody .isnad{color:' + t.muted + ' !important}' +
      '#bookBody .frame{border-color:' + t.frame + ' !important;outline-color:' + t.gold + ' !important}' +
      '#bookBody .cover h1{color:' + t.accent + ' !important}' +
      '#bookBody a{color:' + t.ink + ' !important}' +
      /* غلاف مستقل بارتفاع الشاشة وفهرس مستقل بعده — لا تراكب على هاتف ضيق */
      '#bookBody .cover{height:auto !important;display:flex;flex-direction:column;justify-content:center;' +
      'min-height:calc(100vh - var(--rbarh,56px) - 5.5rem);padding:1rem 0 2rem;text-align:center}' +
      '#bookBody .frame{margin:0}' +
      '#bookBody .cover h1{font-size:2.1em !important;line-height:1.6}' +
      '#bookBody .cover .author{font-size:1.15em !important}' +
      '#bookBody h2{font-size:1.4em !important}' +
      '#bookBody .verse,#bookBody ul.toc,#bookBody .toc ol,#bookBody .toc li{font-size:1em !important}' +
      '#bookBody .isnad{font-size:.94em !important}' +
      '#bookBody .note{font-size:.9em !important}' +
      '#bookBody .cover .note{padding:0}' +
      '#bookBody h2.toc-title,#bookBody .toc h2{margin:2.5rem 0 1rem;padding-top:2rem;' +
      'border-top:1px solid ' + t.gold + '}' +
      '#bookBody ul.toc,#bookBody .toc ol{padding:0;margin:0 0 2rem}' +
      /* ترقيم فصول الفهرس (1.44): كل مدخل برقمه العربي قبله */
      '#bookBody .toc ol{counter-reset:tocch}' +
      '#bookBody .toc li{counter-increment:tocch}' +
      '#bookBody .toc li::before{content:counter(tocch,arabic-indic) " ـ ";color:' + t.gold + ';font-weight:bold}' +
      '#bookBody .orn,#bookBody .num,#bookBody .kicker,#bookBody .cover-label{color:' + t.gold + ' !important}' +
      '#bookBody img{max-width:100%}' +
      /* لا حرف أول مميز في أي كتاب (1.46 بأمر Hilal): كتبه الحالية
         المنزّلة والمدمجة فيها القاعدة مضمّنة فتُلغى في القارئ
         بقوة، وأول حرف كغيره لونًا وحجمًا في كل الصفحات */
      '#bookBody p.first::first-letter{font-size:inherit !important;' +
      'color:inherit !important;font-weight:inherit !important}' +
      writerOverride(t);
  }
  /* كتاب الكاتب في القارئ: لون صفحته وحجمها وخطها كما اختارها،
     لا يستبدلها قالب القراءة، ولا حرف أول مميز. الليلي والأبيض
     والأسود اختيار صريح منه فيبقيان قادرين على قلب الألوان */
  /* كشف كتاب الكاتب بنيوي فقط (1.44): كان يبحث عن عبارة «من تأليف
     الكاتب/الشاعر» في أي موضع من HTML، فكتاب تراثي منزّل من ويكي
     مصدر وردت العبارة في متنه دخل نمط صفحات الكاتب، وكل فقرة طويلة
     صارت صفحة تُصغَّر بملاءمة الشاشة فظهر عمودًا ضيقًا طويلًا بخط
     صغير في وسط الشاشة وبلا أرقام صفحات (لقطتا Hilal). العلامات
     البنيوية وحدها: body.writer أو قسم writer-chapter أو عبارة
     الغلاف في عنصرها أو كلمة «العنوان» على غلاف الكاتب */
  function isWriterHtml(html) {
    var h = String(html || '');
    return /<body[^>]*class="[^"]*\bwriter\b/.test(h) ||
      /<section class="writer-chapter"/.test(h) ||
      /<div class="kicker">من تأليف (الكاتب|الشاعر)<\/div>/.test(h) ||
      /class="cover-label"/.test(h);
  }
  function writerOverride(t) {
    if (!cur || !cur.html) return '';
    if (!isWriterHtml(cur.html)) return '';
    var css = '#bookBody p.first::first-letter{font-size:inherit !important;' +
      'color:inherit !important;font-weight:inherit !important}' +
      /* «العنوان» أكبر قليلًا بأمر Hilal (1.34) نهارًا وليلًا */
      '#bookBody .cover .cover-label{font-size:1.4rem !important}';
    if (settings.readTheme === 'night' || settings.colorMode === 'bw') {
      /* الصفحة الداخلية ليلًا (1.33): كانت لا يتغير فيها شيء كما
         في لقطة Hilal الثانية — خلفية الصفحة النهارية مضمّنة على
         غلاف الصفحة .wpage ولون متنها ثابت بمتغير صفحتها، فلا
         يمسّهما قالب القراءة. الآن خلفية داكنة ونص واضح مقروء
         ليلًا بقوة تتغلب على المضمّن، والنهاري وPDF بألوانه كما
         اختارها. الأبيض والأسود اختيار صريح فيأخذ لوحته هو */
      var nightCss = css +
        '#bookBody .wpage{background:' + t.page + ' !important}' +
        '#bookBody section.writer-chapter{background:transparent !important;' +
        'color:' + t.ink + ' !important}' +
        '#bookBody section.writer-chapter p,#bookBody section.writer-chapter .verse,' +
        '#bookBody section.writer-chapter figcaption,' +
        '#bookBody section.writer-chapter .isnad{color:' + t.ink + ' !important}' +
        '#bookBody section.writer-chapter h2.ch.ptitle{color:' + t.accent +
        ' !important;font-size:var(--pts) !important}' +
        '#bookBody section.writer-chapter h2.ch{color:' + t.accent + ' !important}' +
        '#bookBody section.writer-chapter .end,#bookBody section.writer-chapter .orn' +
        '{color:' + t.gold + ' !important}' +
        /* الرقم في دائرته البيضاء (1.51) يبقى داكنًا مقروءًا ليلًا */
        '#bookBody .wpage-num{color:#3d2a17 !important;background:#ffffff !important}' +
        '#bookBody .toc a.toc-ptitle{color:' + t.accent + ' !important}';
      /* الوضع الليلي على الغلاف (1.33 تصحيح فهم 1.32، و1.34):
         كلمة «العنوان» باللون الأبيض، واسم الكاتب وعنوان الكتاب
         وعنوان الصفحة لا تتغير ألوانهم عن الوضع النهاري فيبقون
         بألوانهم التي اختارها، و«من تأليف الكاتب» ذهبية ليلًا */
      if (settings.readTheme === 'night' && settings.colorMode !== 'bw')
        nightCss += '#bookBody .cover .cover-label{color:#ffffff !important}' +
          '#bookBody .cover .kicker{color:#e9c766 !important}' +
          '#bookBody .cover h1{color:var(--wtc,#8a5a2b) !important}' +
          '#bookBody .cover h1.wtitle{font-size:var(--wts) !important}' +
          '#bookBody .cover .author.wauthor{color:var(--wac) !important;' +
          'font-size:var(--was) !important}' +
          '#bookBody section.writer-chapter h2.ch{color:var(--ptc,var(--wpc)) !important}' +
          '#bookBody section.writer-chapter h2.ch.ptitle{color:var(--ptc) !important;' +
          'font-size:var(--pts) !important}' +
          '#bookBody .toc a.toc-ptitle{color:var(--ptc) !important;' +
          'font-size:var(--pts) !important}';
      else
        nightCss += '#bookBody .cover .cover-label,#bookBody .cover .author' +
          '{color:' + t.ink + ' !important}';
      return nightCss;
    }
    /* عنوان الكتاب واسم الكاتب وعنوان الصفحة كلٌّ بلونه وحجمه
       المستقلين كما اختارها الكاتب (1.17)، في الغلاف والفهرس والصفحات */
    return css +
      /* «العنوان» فوق عنوان الكتاب باللون الزيتوني (1.31) */
      '#bookBody .cover .cover-label{color:#6b7c2e !important}' +
      '#bookBody section.writer-chapter h2{color:inherit !important}' +
      /* متن الصفحة كله بلونها وخطها كما في المحرر تمامًا (1.30):
         فقرات وشعر وتعليق صورة وإسناد، بقوة تتغلب على لون قالب
         القراءة البني الذي ظهر في لقطة Hilal */
      '#bookBody section.writer-chapter p,#bookBody section.writer-chapter .verse,' +
      '#bookBody section.writer-chapter figcaption,' +
      '#bookBody section.writer-chapter .isnad{color:inherit !important;' +
      'font-family:inherit !important}' +
      '#bookBody section.writer-chapter .end{color:inherit !important}' +
      '#bookBody .cover h1.wtitle{color:var(--wtc) !important;font-size:var(--wts) !important}' +
      '#bookBody .cover .author.wauthor{color:var(--wac) !important;font-size:var(--was) !important}' +
      '#bookBody section.writer-chapter h2.ch.ptitle{color:var(--ptc) !important;font-size:var(--pts) !important}' +
      '#bookBody .toc a.toc-ptitle{color:var(--ptc) !important;font-size:var(--pts) !important}';
  }
  function refreshReaderStyle() {
    var st = $('bookBody').querySelector('style');
    if (!st || !cur) return;
    var doc = new DOMParser().parseFromString(cur.html, 'text/html');
    var style = doc.querySelector('style');
    st.textContent = scopeCSS(style ? style.textContent : '') + themeOverride();
  }
  function measureRbar() {
    var bar = $('rbar');
    if (bar) document.documentElement.style.setProperty('--rbarh', bar.offsetHeight + 'px');
  }

  /* حجم خط القراءة: القرصة والمنزلق مصدر واحد، يُحفظ ويُطبق على الكتب كلها */
  function fontPercent() { return Math.round(settings.font / FONT_BASE * 100); }
  function applyFontSize(px, save, noFit) {
    settings.font = Math.round(Math.min(FONT_MAX, Math.max(FONT_MIN, px)) * 10) / 10;
    var body = $('bookBody');
    if (body) body.style.setProperty('font-size', settings.font + 'px', 'important');
    var range = $('fontRange'); if (range) range.value = settings.font;
    var sample = $('fontSample'); if (sample) sample.style.fontSize = settings.font + 'px';
    var pct = $('fontPct');
    if (pct) pct.textContent = 'حجم الخط: ' + E.toArabicDigits(fontPercent()) + '٪';
    if (save) store.set('settings', settings);
    if (!noFit && typeof paged !== 'undefined' && paged) fitPagedPages();
    return settings.font;
  }
  var pinch = null, suppressClickUntil = 0, badgeTimer = null;
  function showPinchBadge(pct) {
    var badge = $('pinchBadge'); if (!badge) return;
    badge.textContent = E.toArabicDigits(pct != null ? pct : fontPercent()) + '٪';
    badge.classList.add('on');
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(function () { badge.classList.remove('on'); }, 900);
  }
  /* 1.71: قرصة المنضّد غير الكاتب لا تعيد التصفيح أبدًا؛ إعادة
     التصفيح في 1.70 أخرجت Hilal لصفحات أخرى بكلمات قليلة واختفت
     كلمات. الآن القرصة تكبّر خط الصفحة الحالية وحدها وكلماتها
     داخلها مالئة عرضها، وما فاض طولًا يُمرَّر عموديًا داخل
     الصفحة، فلا تتغير الصفحة ولا عدد الصفحات ولا موضعه،
     والتصغير يعيدها لحجمها الطبيعي فيعود التقليب الأفقي. خط
     الإعدادات العام لا يمسّه التكبير المحلي هذا. */
  /* أساس خط الصفحة: صفحة الكاتب بحجمها المختار المضمّن في
     قسمها، وغيرها بخط القراءة العام */
  function pageBaseFont(page) {
    var sec = page && page.querySelector('section.writer-chapter');
    var m = sec && sec.getAttribute('style') &&
      sec.getAttribute('style').match(/font-size:\s*([\d.]+)(rem|px)/);
    if (m) return parseFloat(m[1]) * (m[2] === 'rem' ? 16 : 1);
    return settings.font;
  }
  function applyPageFontZoom(factor, announce) {
    if (typeof paged === 'undefined' || !paged) return 1;
    factor = Math.min(3, Math.max(1, factor || 1));
    paged.fontZoom = Math.round(factor * 1000) / 1000;
    var page = paged.pages[paged.idx];
    var fit = page && page.querySelector('.wpage-fit');
    var scale = page && page.querySelector('.wpage-scale');
    if (paged.fontZoom <= 1) {
      paged.fontZoom = 1;
      if (scale) { scale.style.fontSize = ''; }
      if (fit) { fit.classList.remove('fontzoom'); fit.scrollTop = 0; }
      $('bookBody').classList.remove('fontzoom');
      paged.fontZoomPage = null;
      fitPagedPage(page); /* ملاءمة الحجم الطبيعي تعود كما كانت */
    } else {
      /* 1.72: تقليب وهي مكبّرة ينقل التكبير للصفحة الجديدة،
         فتُنظَّف الصفحة السابقة من خطها المكبّر */
      if (paged.fontZoomPage && paged.fontZoomPage !== page) {
        var pf = paged.fontZoomPage.querySelector('.wpage-fit');
        var ps = paged.fontZoomPage.querySelector('.wpage-scale');
        if (ps) ps.style.fontSize = '';
        if (pf) { pf.classList.remove('fontzoom'); pf.scrollTop = 0; }
      }
      paged.fontZoomPage = page;
      if (scale) {
        scale.style.transform = '';
        scale.style.fontSize =
          Math.round(pageBaseFont(page) * paged.fontZoom * 10) / 10 + 'px';
      }
      if (fit) { fit.style.transform = ''; fit.classList.add('fontzoom'); }
      $('bookBody').classList.add('fontzoom');
    }
    showZoomChip('pagedZoomReset', paged.fontZoom, announce);
    return paged.fontZoom;
  }
  function clearPageFontZoom() {
    if (typeof paged === 'undefined' || !paged) return;
    var page = paged.fontZoomPage;
    paged.fontZoom = 1; paged.fontZoomPage = null;
    if (page) {
      var fit = page.querySelector('.wpage-fit');
      var scale = page.querySelector('.wpage-scale');
      if (scale) scale.style.fontSize = '';
      if (fit) { fit.classList.remove('fontzoom'); fit.scrollTop = 0; }
      fitPagedPage(page);
    }
    $('bookBody').classList.remove('fontzoom');
  }
  function touchDist(t) {
    var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function touchMid(t) {
    return { x: (t[0].clientX + t[1].clientX) / 2,
             y: (t[0].clientY + t[1].clientY) / 2 };
  }
  var touchStart = null;
  $('bookBody').addEventListener('touchstart', function (ev) {
    if (currentView !== 'reader') return;
    if (ev.touches && ev.touches.length === 2) {
      /* 1.20: في وضع الصفحات القرصة تكبّر الصفحة نفسها وتصغّرها،
         لا حجم خط القارئ الذي لا يمسّ أنماط صفحة الكاتب الثابتة */
      /* 1.68: القرصة تلغي أي سحبة تقليب أو إكماله في كل كتاب،
         فلا تقلّب الصفحة عند رفع إصبع من قرصته */
      if (typeof paged !== 'undefined' && paged) {
        pagedSettleSeq++; paged.animating = false;
        pagedSwipe = null;
        layoutPaged();
      }
      /* 1.71: قرصة المنضّد غير الكاتب تكبّر كلمات الصفحة الحالية
         وحدها داخلها بلا إعادة تصفيح (انظر applyPageFontZoom).
         1.72 بسؤال Hilal: كتاب الكاتب أيضًا تكبّر كلمات صفحته
         مالئة فراغها، وأبياتها تبقى في صفحتها الواحدة (1.58)
         بلا تجزئة ولا إخلال بتوازنها، وما فاض يُمرَّر عموديًا */
      if (typeof paged !== 'undefined' && paged) {
        pinch = { dist: touchDist(ev.touches),
                  fontZoom: paged.fontZoom || 1, inpage: true };
        touchStart = null;
        if (ev.cancelable) ev.preventDefault();
        showPinchBadge(Math.round((paged.fontZoom || 1) * 100));
        return;
      }
      if (typeof paged !== 'undefined' && paged) {
        var mid0 = touchMid(ev.touches);
        var page0 = paged.pages[paged.idx];
        var fit0 = page0 && page0.querySelector('.wpage-fit');
        var pr0 = page0 && page0.getBoundingClientRect();
        pinch = { dist: touchDist(ev.touches), pagedZoom: paged.zoom,
          tx: paged.tx, ty: paged.ty,
          mx: mid0.x - (pr0 ? pr0.left : 0) - (fit0 ? fit0.offsetLeft || 0 : 0),
          my: mid0.y - (pr0 ? pr0.top : 0) - (fit0 ? fit0.offsetTop || 0 : 0) };
        touchStart = null;
        if (ev.cancelable) ev.preventDefault();
        showPagedZoomBadge();
        return;
      }
      pinch = { dist: touchDist(ev.touches), font: settings.font };
      touchStart = null;
      if (ev.cancelable) ev.preventDefault();
      showPinchBadge();
    } else if (ev.touches && ev.touches.length === 1) {
      touchStart = { t: ev.timeStamp || Date.now(), x: ev.touches[0].clientX, y: ev.touches[0].clientY };
    }
  }, { passive: false });
  $('bookBody').addEventListener('touchmove', function (ev) {
    if (!pinch || !ev.touches || ev.touches.length !== 2) return;
    if (ev.cancelable) ev.preventDefault();
    var d = touchDist(ev.touches);
    if (pinch.dist > 0 && d > 0) {
      if (pinch.pagedZoom != null && typeof paged !== 'undefined' && paged) {
        paged.zoom = Math.min(4, Math.max(0.7, pinch.pagedZoom * d / pinch.dist));
        /* 1.68: التكبير حول منتصف الإصبعين، أصل التحويل أعلى الوسط */
        var mid = touchMid(ev.touches);
        var pageEl = paged.pages[paged.idx];
        var fitEl = pageEl && pageEl.querySelector('.wpage-fit');
        var pr = pageEl && pageEl.getBoundingClientRect();
        var mx = mid.x - (pr ? pr.left : 0) - (fitEl ? fitEl.offsetLeft || 0 : 0);
        var my = mid.y - (pr ? pr.top : 0) - (fitEl ? fitEl.offsetTop || 0 : 0);
        var fitW = (fitEl && fitEl.clientWidth) || $('bookBody').clientWidth ||
          window.innerWidth || 400;
        var r = paged.zoom / pinch.pagedZoom;
        paged.tx = mx - fitW / 2 - r * (pinch.mx - fitW / 2 - pinch.tx);
        paged.ty = my - r * (pinch.my - pinch.ty);
        clampPagedPan();
        applyPagedZoom(true);
        showPagedZoomBadge();
      } else if (pinch.inpage) {
        /* 1.71: كلمات أكبر داخل الصفحة نفسها مالئة عرضها، وما
           فاض طولًا يُمرَّر عموديًا داخلها؛ لا تصفيح ولا صفحة
           أخرى ولا كلمة تختفي */
        var fz = applyPageFontZoom(pinch.fontZoom * d / pinch.dist, true);
        showPinchBadge(Math.round(fz * 100));
      } else {
        applyFontSize(pinch.font * d / pinch.dist, false, true);
        showPinchBadge();
      }
    }
  }, { passive: false });
  function endTouch(ev) {
    if (pinch && (!ev.touches || ev.touches.length < 2)) {
      var wasPaged = pinch.pagedZoom != null;
      var wasInpage = !!pinch.inpage;
      pinch = null;
      if (wasPaged && typeof paged !== 'undefined' && paged) {
        if (paged.zoom > 0.95 && paged.zoom < 1.05) resetPagedZoom();
        else { clampPagedPan(); applyPagedZoom(); }
        showPagedZoomBadge();
        /* 1.68: الإصبع الباقي يكمل سحب المكبّرة من موضعه */
        if (paged.zoom > 1 && ev.touches && ev.touches.length === 1)
          pagedSwipe = { t: ev.timeStamp || Date.now(), fromPinch: true,
            x: ev.touches[0].clientX, y: ev.touches[0].clientY,
            dragging: false, dir: 0, dx: 0, pan: true,
            tx: paged.tx, ty: paged.ty, overX: 0,
            pts: [{ x: ev.touches[0].clientX, t: ev.timeStamp || Date.now() }] };
      } else if (wasInpage) {
        /* 1.71: رفع الإصبع لا يعيد تصفيحًا أبدًا؛ قريب من الطبيعي
           يعود طبيعيًا فيعود التقليب الأفقي، والمكبّر يبقى في
           صفحته يُمرَّر عموديًا حتى يصغّره أو يضغط الحجم الطبيعي */
        if (typeof paged !== 'undefined' && paged &&
            (paged.fontZoom || 1) < 1.05) applyPageFontZoom(1);
        showPinchBadge(Math.round(
          ((typeof paged !== 'undefined' && paged && paged.fontZoom) || 1) * 100));
      } else {
        applyFontSize(settings.font, true);
        showPinchBadge();
      }
      suppressClickUntil = Date.now() + 400;
      return;
    }
    if (touchStart) {
      var dt = (ev.timeStamp || Date.now()) - touchStart.t;
      var t = ev.changedTouches && ev.changedTouches[0];
      var moved = t ? Math.max(Math.abs(t.clientX - touchStart.x), Math.abs(t.clientY - touchStart.y)) : 0;
      /* الضغط المطوّل للتحديد والنسخ؛ لا يبدّل إخفاء الشريط عند رفعه */
      if (dt > 450 || moved > 12) suppressClickUntil = Date.now() + 500;
      touchStart = null;
    }
  }
  $('bookBody').addEventListener('touchend', endTouch);
  $('bookBody').addEventListener('touchcancel', endTouch);
  /* عند التحديد ينسحب شريط القارئ فلا يزاحم شريط النسخ النظامي */
  document.addEventListener('selectionchange', function () {
    if (currentView !== 'reader') return;
    var sel = window.getSelection && window.getSelection();
    var active = !!(sel && !sel.isCollapsed && String(sel).trim());
    $('view-reader').classList.toggle('selecting', active);
  });
  /* ---------- كتاب الكاتب ككتاب حقيقي (1.17) ----------
     صفحاته تُقرأ صفحةً صفحة بتمرير الإصبع يمينًا/يسارًا بنفس سلاسة
     قارئ الكتاب المستورد: الصفحة تتبع الإصبع والمجاورة تنزلق معها
     وإكمال ناعم ولفّ بعد الأخيرة للأولى، لا تمرير عمودي طويل.
     كل صفحة كتبها صفحة كتاب واحدة، ورقمها تحتها بهدوء. */
  var paged = null; // {pages:[el], idx, animating, neighbor, zoom, tx, ty, writer}
  function isWriterBook() {
    return !!(cur && isWriterHtml(cur.html));
  }
  /* ---------- تصفيح كل كتاب منضّد (1.53) ----------
     ملاحظة Hilal: الكتب المنزّلة من ويكي مصدر والمنضّدة من الكتب
     المستوردة لا تعمل بالتمرير الأفقي كما الكتب المستوردة و«اكتب
     كتابك». السبب: نمط الصفحات المقلّبة كان مشروطًا بكتاب الكاتب
     وحده، وغيره تمرير عمودي. الآن كل كتاب منضّد في القارئ يُصفَّح
     صفحات شاشة تُقلَّب يمينًا/يسارًا بنفس سلاسة المستورد وكتاب
     الكاتب: الغلاف صفحة، والفهرس صفحاته، والمتن يُحزم في صفحات
     بقياس ارتفاع الشاشة وحجم الخط — لا تصغير يضيّق العمود كما
     عيب 1.44، فالفقرة الطويلة تُقسّم على صفحتين لا تُصغَّر.
     كتاب الكاتب يبقى صفحاته كما كتبها حرفيًا. */
  function pagedAvail() {
    var bar = $('rbar');
    var barH = (bar && bar.offsetHeight) ||
      parseFloat(getComputedStyle(document.documentElement)
        .getPropertyValue('--rbarh')) || 56;
    var vh = window.innerHeight || 700;
    var vw = window.innerWidth || 400;
    var font = settings.font || 20;
    /* حشوة الصفحة ١٫٢rem فوق و١rem تحت ورقمها في دائرته تحتها */
    var availH = Math.max(240, vh - barH - 2.2 * 16 - font * 2.3);
    var availW = Math.max(220, vw - 2.2 * 16);
    return { h: availH, w: availW, font: font,
             cpl: Math.max(16, Math.floor(availW / (font * 0.52))) };
  }
  function unitHeight(el, av) {
    /* 1.54: كتاب منزّل كبير («صيد الخاطر» مئات الفصول) كان يعلّق
       التطبيق عند الفتح: قياس كل فقرة بتخطيط فعلي (offsetHeight)
       متداخلًا مع حذف الحاويات من DOM يجبر المتصفح على إعادة
       تخطيط الكتاب كله آلاف المرات. الكتاب الكبير يُقدَّر ارتفاع
       وحداته من طول النص وحده بلا أي قراءة تخطيط، والارتفاع
       يُحفظ في ذاكرة التصفيح فلا يُقاس العنصر مرتين، وملاءمة
       الصفحة عند ظهورها تصغّر أي فائض فلا يُقصّ حرف. */
    if (av.cache && av.cache.has(el)) return av.cache.get(el);
    var h = 0;
    if (!av.estimateOnly) {
      try {
        var cs = getComputedStyle(el);
        if (el.offsetHeight > 4)
          h = el.offsetHeight +
            (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
      } catch (e) {}
    }
    if (h > 4) { if (av.cache) av.cache.set(el, h); return h; }
    /* بلا تخطيط (اختبار) أو قبل استقراره: تقدير من طول النص */
    var text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    var lines = Math.max(1, Math.ceil(text.length / av.cpl));
    if (el.classList && el.classList.contains('cover')) { if (av.cache) av.cache.set(el, av.h); return av.h; }
    if (el.tagName === 'H2') h = lines * av.font * 1.4 * 1.7 + av.font * 1.6;
    else if (el.classList && el.classList.contains('verse')) {
      var spans = el.querySelectorAll('span');
      var vl = 0;
      if (spans.length) spans.forEach(function (sp) {
        vl += Math.max(1, Math.ceil(sp.textContent.trim().length / av.cpl));
      }); else vl = lines;
      h = vl * av.font * 2.05 + av.font;
    }
    else if (el.tagName === 'FIGURE' || el.querySelector && el.querySelector('img'))
      h = av.h * 0.42 + lines * av.font * 1.7;
    else if (el.classList && el.classList.contains('end')) h = av.font * 2.2;
    else h = lines * av.font * 2.02 + av.font * 0.9;
    if (av.cache) av.cache.set(el, h);
    return h;
  }
  /* فقرة أطول من صفحة: تُقسّم عند حدود الجمل ثم الكلمات، وجزؤها
     الأول يحتفظ برقم الحديث وإسناده، والتكملة موسومة لتُدمج عند
     حفظ التصحيح فلا يتفتّت النص في نسخته */
  function splitLongPara(el, av) {
    if (el.querySelector('a,img,figure')) return [el];
    var num = el.querySelector('.num'), isnad = el.querySelector('.isnad');
    var head = '';
    if (num) head += '<span class="num">' + E.esc(num.textContent) + '</span> ';
    if (isnad) head += '<span class="isnad">' + E.esc(isnad.textContent) + '</span> ';
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    if (num) text = text.replace(num.textContent.replace(/\s+/g, ' ').trim(), '').trim();
    if (isnad) text = text.replace(isnad.textContent.replace(/\s+/g, ' ').trim(), '').trim();
    var maxChars = Math.max(120, Math.floor(av.cpl *
      ((av.h - av.font) / (av.font * 2.02))));
    var chunks = [], rest = text;
    while (rest.length > maxChars) {
      var cut = rest.lastIndexOf('. ', maxChars);
      if (cut < maxChars * 0.45) cut = rest.lastIndexOf('، ', maxChars);
      if (cut < maxChars * 0.45) cut = rest.lastIndexOf(' ', maxChars);
      if (cut < 40) cut = maxChars;
      chunks.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) chunks.push(rest);
    if (chunks.length < 2) return [el];
    return chunks.map(function (c, i) {
      var p = document.createElement('p');
      p.className = el.className;
      if (i === 0 && el.id) p.id = el.id;
      if (i > 0) p.dataset.cont = '1';
      p.innerHTML = (i === 0 ? head : '') + E.esc(c);
      return p;
    });
  }
  function splitLongVerse(el, av) {
    var spans = Array.prototype.slice.call(el.querySelectorAll('span'));
    if (spans.length < 2) return [el];
    var groups = [], curG = [], curH = 0;
    spans.forEach(function (sp) {
      var h = Math.max(1, Math.ceil(sp.textContent.trim().length / av.cpl)) *
        av.font * 2.05;
      if (curG.length && curH + h > av.h - av.font) {
        groups.push(curG); curG = []; curH = 0;
      }
      curG.push(sp); curH += h;
    });
    if (curG.length) groups.push(curG);
    if (groups.length < 2) return [el];
    return groups.map(function (g, i) {
      var v = document.createElement('div');
      v.className = el.className;
      if (i > 0) v.dataset.cont = '1';
      g.forEach(function (sp) { v.appendChild(sp); });
      return v;
    });
  }
  /* وحدات التصفيح: الغلاف والفهرس وحدهما، والحاويات العامة تُفكّ
     إلى أبنائها، والفهرس الطويل يُقسّم مداخله على صفحات */
  function collectUnits(body, av) {
    var units = [];
    function tocUnits(head, list) {
      var items = list ? Array.prototype.slice.call(list.children) : [];
      if (!items.length) { if (head) units.push({ el: head, own: true }); return; }
      var pageItems = [], used = head ? unitHeight(head, av) : 0;
      function flush() {
        if (!pageItems.length) return;
        var wrap = document.createElement('div');
        wrap.className = 'toc';
        if (head && !units.some(function (u) { return u.tocHead; })) {
          wrap.appendChild(head); wrap.dataset.tocHead = '1';
        }
        var ol = document.createElement(list.tagName.toLowerCase());
        ol.className = list.className;
        pageItems.forEach(function (li) { ol.appendChild(li); });
        wrap.appendChild(ol);
        units.push({ el: wrap, own: true, tocHead: !!head });
        pageItems = []; used = 0;
      }
      items.forEach(function (li) {
        var h = unitHeight(li, av) || av.font * 2;
        if (pageItems.length && used + h > av.h * 0.97) flush();
        pageItems.push(li); used += h;
      });
      flush();
    }
    function walk(el) {
      if (!el || el.tagName === 'STYLE') return;
      var cls = el.classList || { contains: function () { return false; } };
      if (cls.contains('cover')) { units.push({ el: el, own: true }); return; }
      if (cls.contains('toc') && el.tagName !== 'UL' && el.tagName !== 'OL') {
        tocUnits(el.querySelector('h2'), el.querySelector('ol,ul'));
        el.remove();
        return;
      }
      if (cls.contains('toc-title')) { walk._tocHead = el; return; }
      if ((el.tagName === 'UL' || el.tagName === 'OL') && cls.contains('toc')) {
        tocUnits(walk._tocHead || null, el); walk._tocHead = null;
        el.remove(); return;
      }
      if (el.tagName === 'P' && unitHeight(el, av) > av.h * 0.97) {
        splitLongPara(el, av).forEach(function (p) { units.push({ el: p }); });
        el.remove();
        return;
      }
      if (cls.contains('verse') && unitHeight(el, av) > av.h * 0.97) {
        splitLongVerse(el, av).forEach(function (v) { units.push({ el: v }); });
        el.remove();
        return;
      }
      if ((el.tagName === 'DIV' || el.tagName === 'SECTION' ||
           el.tagName === 'ARTICLE' || el.tagName === 'MAIN') &&
          !cls.contains('verse') && !cls.contains('end') &&
          el.children.length > 1) {
        var kids = Array.prototype.slice.call(el.children);
        if (el.id && kids[0] && !kids[0].id) kids[0].id = el.id;
        kids.forEach(walk);
        el.remove();
        return;
      }
      units.push({ el: el });
    }
    Array.prototype.slice.call(body.children).forEach(walk);
    if (walk._tocHead) units.unshift({ el: walk._tocHead, own: true });
    return units;
  }
  function packUnits(units, av) {
    var pages = [], curPage = [], used = 0;
    function flush() {
      if (curPage.length) pages.push(curPage);
      curPage = []; used = 0;
    }
    units.forEach(function (u, i) {
      var h = Math.min(unitHeight(u.el, av), av.h);
      var isHead = u.el.tagName === 'H2';
      if (u.own) { flush(); pages.push([u.el]); return; }
      /* عنوان فصل في صفحة ممتلئة أكثر من ثلثها يبدأ صفحة جديدة
         كالكتاب، وفي صفحة شبه فارغة يبقى فلا فراغ وحيد (1.44) */
      if (isHead && curPage.length && used > av.h * 0.34) flush();
      /* لا عنوان يتيمًا أسفل صفحة: ينتقل مع أول متنه */
      if (isHead && curPage.length && used + h + av.font * 4.2 > av.h * 0.97)
        flush();
      /* عنوان وحده مع أول متنه الكبير: يدخلان معًا وملاءمة الصفحة
         تصغّر قليلًا، فلا عنوان يتيمًا في صفحة فراغ (1.44) */
      var headAlone = curPage.length === 1 &&
        curPage[0].tagName === 'H2' && used + h <= av.h * 1.15;
      if (curPage.length && used + h > av.h * 0.97 && !headAlone &&
          !(u.el.classList && u.el.classList.contains('end'))) flush();
      curPage.push(u.el); used += h;
    });
    flush();
    return pages.length ? pages : [[]];
  }
  function buildPages(body, pageUnits, writer) {
    var chapterNo = 0;
    var frag = document.createDocumentFragment();
    var built = pageUnits.map(function (els, i) {
      var page = document.createElement('div');
      page.className = 'wpage';
      page.dataset.idx = i;
      var fit = document.createElement('div');
      fit.className = 'wpage-fit';
      var scaleWrap = document.createElement('div');
      scaleWrap.className = 'wpage-scale';
      els.forEach(function (el) { scaleWrap.appendChild(el); });
      fit.appendChild(scaleWrap);
      page.appendChild(fit);
      var isCover = els.length === 1 && els[0].classList &&
        els[0].classList.contains('cover');
      if (writer) {
        var sec = els[0];
        if (sec.classList && sec.classList.contains('writer-chapter')) {
          chapterNo++;
          if (sec.style.backgroundColor)
            page.style.background = sec.style.backgroundColor;
          var num = document.createElement('div');
          num.className = 'wpage-num';
          num.textContent = E.toArabicDigits(chapterNo);
          page.appendChild(num);
        }
      } else if (!isCover) {
        /* رقم الصفحة ظاهر تحتها في دائرته (1.51) لكل كتاب منضّد */
        var n = document.createElement('div');
        n.className = 'wpage-num';
        n.textContent = E.toArabicDigits(pageUnits.hasCover ? i : i + 1);
        page.appendChild(n);
      }
      /* 1.62: كتاب صفحاته كثيرة (محوّل ٦٣ صفحة صار ١٩١ صفحة شاشة)
         لا تُركَّب صفحاته كلها في DOM دفعة واحدة عند الفتح ثم
         تُفصل نافذتها، فتركيبها كلها تخطيط ورسم على هاتف ضعيف؛
         نافذة البداية وحدها تُركَّب وبقيتها عناصر في الذاكرة
         تُركَّب عند الاقتراب كما في attachPagedWindow */
      if (writer || pageUnits.length <= 60 ||
          i <= 2 || i === pageUnits.length - 1)
        frag.appendChild(page);
      return page;
    });
    body.appendChild(frag);
    return built;
  }
  /* 1.54: كتاب منزّل كبير (~٦٠٠ صفحة كالتاريخ الكبير) كان يعلّق
     من قبل 1.53: صفحاته كلها في DOM تُخطَّط وتُرسم ولو مخفية.
     الآن نافذة صغيرة حول الحالية وحدها في DOM وبقية الصفحات
     محفوظة عناصر في الذاكرة تُركَّب عند الاقتراب منها، والبحث
     والفهرس والتصحيح والتصدير تقرأها من قائمة الصفحات نفسها. */
  function attachPagedWindow() {
    if (!paged || !paged.virtual) return;
    var body = $('bookBody');
    paged.pages.forEach(function (page, i) {
      var near = Math.abs(i - paged.idx) <= 2 ||
        i === 0 || i === paged.pages.length - 1;
      if (near && !page.parentNode) body.appendChild(page);
      else if (!near && page.parentNode) page.remove();
    });
  }
  function reattachAllPages() {
    /* لا تُركَّب صفحات كتاب سابق في متن كتاب فُتح بعده */
    if (!paged || !paged.virtual || !cur || paged.bookId !== cur.id) return;
    var body = $('bookBody'), frag = document.createDocumentFragment();
    paged.pages.forEach(function (page) { frag.appendChild(page); });
    body.appendChild(frag);
  }
  function findPagedTarget(id) {
    var t = document.getElementById(id);
    if (t || !paged) return t;
    for (var i = 0; i < paged.pages.length; i++) {
      t = paged.pages[i].querySelector('[id="' + String(id).replace(/"/g, '') + '"]');
      if (t) return t;
    }
    return null;
  }
  /* صفحة كاتب طويلة في كتاب منضّد سابقًا (1.57): كانت تُصغَّر
     كلها لتدخل شاشة واحدة فتظهر عمودًا ضيقًا بخط صغير جدًا
     (لقطة Hilal صفحة ٣). عند الفتح تُوزَّع صفحات متتابعة
     بمقياس مقروء وبعرض الشاشة، وصفحات الشعر القصيرة تبقى
     واحدة. التوزيع ثابت بعد أول مرة فلا يتكرر عند إعادة التصفيح. */
  function splitLongWriterDom(body) {
    var changed = false;
    body.querySelectorAll('section.writer-chapter').forEach(function (sec) {
      var est = E.estimateWriterPage(sec.innerHTML, sec.outerHTML);
      if (est.scale >= 0.5) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = E.splitLongWriterSections(sec.outerHTML);
      if (tmp.querySelectorAll('section.writer-chapter').length < 2) return;
      while (tmp.firstChild) sec.parentNode.insertBefore(tmp.firstChild, sec);
      sec.remove();
      changed = true;
    });
    if (!changed) return;
    body.querySelectorAll('section.writer-chapter').forEach(function (sec, i) {
      var num = sec.querySelector('.pnum');
      if (!num) {
        num = document.createElement('div');
        num.className = 'pnum';
        sec.appendChild(num);
      }
      num.textContent = E.toArabicDigits(i + 1);
    });
  }
  function setupPagedReader(keepAnchor) {
    reattachAllPages(); /* إعادة تصفيح: كل الصفحات تعود أولًا */
    var anchorEl = null, anchorText = '', oldIdx = 0, oldCount = 0;
    if (keepAnchor && paged && paged.pages[paged.idx]) {
      var scale0 = paged.pages[paged.idx].querySelector('.wpage-scale');
      anchorEl = scale0 && scale0.firstElementChild;
      /* 1.68: مرساة بنص أول الصفحة؛ العنصر قد يُفكّ أو يُقسّم
         عند إعادة التصفيح فيقفز القارئ للغلاف، والنص يبقى */
      anchorText = (anchorEl ? anchorEl.textContent : '')
        .replace(/\s+/g, ' ').trim().slice(0, 40);
      oldIdx = paged.idx; oldCount = paged.pages.length;
    }
    paged = null;
    $('bookBody').classList.remove('paged');
    $('bookBody').classList.remove('fontzoom');
    $('view-reader').classList.remove('paged');
    applyPagedZoom();
    var body = $('bookBody');
    var writer = isWriterBook();
    if (writer) {
    /* كتبه المنضّدة قبل 1.17 فيها عنوان تلقائي «الصفحة ١» فوق
       المحتوى وفي الفهرس: يُحذف عند الفتح بلا إعادة تنضيد */
    body.querySelectorAll('section.writer-chapter > h2.ch').forEach(function (h) {
      if (/^الصفحة\s*[٠-٩0-9]+$/.test(h.textContent.replace(/✦/g, '').trim())) h.remove();
    });
    body.querySelectorAll('.toc li').forEach(function (li) {
      if (/^الصفحة\s*[٠-٩0-9]+$/.test(li.textContent.trim())) li.remove();
    });
    /* غلاف منضّد قبل 1.29 يتصلح عند الفتح: العنوان أولًا ثم
       «من تأليف الكاتب» وتحتها اسم الكاتب، و«نسخة منضدة» تُحذف */
    var frame = body.querySelector('.cover .frame');
    if (frame) {
      var note = frame.querySelector('.note');
      if (note) note.remove();
      var h1 = frame.querySelector('h1'), kicker = frame.querySelector('.kicker'),
        author = frame.querySelector('.author'), orns = frame.querySelectorAll('.orn');
      var label = frame.querySelector('.cover-label');
      if (h1 && !label) {
        label = document.createElement('div');
        label.className = 'cover-label';
        label.textContent = 'العنوان';
      }
      if (label) {
        label.style.cssText = 'color:#6b7c2e;font-size:1.05rem;margin-bottom:.2rem';
        frame.insertBefore(label, frame.firstChild);
      }
      if (h1 && label) label.after(h1);
      else if (h1) frame.insertBefore(h1, frame.firstChild);
      if (kicker && author) frame.insertBefore(kicker, author);
      if (orns.length && h1) h1.after(orns[0]);
    }
    }
    /* إعادة تصفيح: فكّ أغلفة الصفحات الحالية أولًا وبقاء الوحدات */
    body.querySelectorAll('.wpage-num').forEach(function (n) { n.remove(); });
    ['.wpage-scale', '.wpage-fit', '.wpage'].forEach(function (sel) {
      body.querySelectorAll(sel).forEach(function (p) {
        while (p.firstChild) p.parentNode.insertBefore(p.firstChild, p);
        p.remove();
      });
    });
    if (writer) splitLongWriterDom(body);
    var pageUnits, estimateOnly = false;
    if (writer) {
      pageUnits = Array.prototype.slice.call(body.children)
        .filter(function (el) { return el.tagName !== 'STYLE'; })
        .map(function (el) { return [el]; });
    } else {
      var av = pagedAvail();
      av.cache = new Map();
      /* كتاب كبير: تقدير بلا قراءات تخطيط (1.54). 1.62: الكتاب
         المحوّل من كتاب مصوّر (٦٣ صفحة، عناصره بضع مئات) كان تحت
         عتبة ٦٠٠ فقيست كل فقرة بتخطيط فعلي متداخلًا مع حذف
         الحاويات، فأعاد المتصفح تخطيط الكتاب كله مئات المرات
         وعلّق التطبيق عند الضغط عليه في مكتبتي (لقطة Hilal).
         التقدير من طول النص أثبت خفته في الكتب الكبيرة وملاءمة
         الصفحة عند ظهورها تصغّر أي فائض، فعتبته الآن ١٥٠ عنصرًا */
      estimateOnly = av.estimateOnly =
        body.querySelectorAll('*').length > 150;
      pageUnits = packUnits(collectUnits(body, av), av);
    }
    if (!pageUnits.length) return;
    pageUnits.hasCover = pageUnits[0].length === 1 && pageUnits[0][0].classList &&
      pageUnits[0][0].classList.contains('cover');
    var pages = buildPages(body, pageUnits, writer);
    body.classList.add('paged');
    $('view-reader').classList.add('paged');
    paged = { pages: pages, idx: 0, animating: false, neighbor: null,
              zoom: 1, tx: 0, ty: 0, writer: writer,
              fontZoom: 1, fontZoomPage: null,
              virtual: !writer && pages.length > 60,
              estimate: estimateOnly,
              bookId: cur ? cur.id : null };
    /* قياس الشاشة وقت التصفيح: به يميّز resize التدوير من أشرطة
       النظام (1.55)، ولا يطلق أول resize تصفيحًا ثانيًا */
    pagedW = window.innerWidth; pagedH = window.innerHeight;
    pagedSize = pagedW + 'x' + pagedH;
    if (anchorEl || anchorText) {
      var ai = anchorEl ? pagedIndexOf(anchorEl) : -1;
      if (ai < 0 && anchorText) {
        for (var pi = 0; pi < paged.pages.length; pi++) {
          if (paged.pages[pi].textContent.replace(/\s+/g, ' ')
              .indexOf(anchorText) >= 0) { ai = pi; break; }
        }
      }
      if (ai >= 0) paged.idx = ai;
      else if (oldCount > 1)
        paged.idx = Math.min(paged.pages.length - 1,
          Math.round(oldIdx / (oldCount - 1) * (paged.pages.length - 1)));
    }
    layoutPaged();
    fitPagedPages();
    body.querySelectorAll('.wpage img').forEach(function (img) {
      if (!img.complete) img.addEventListener('load', function () {
        /* ملاءمة خفيفة فقط: إعادة التصفيح الكاملة لكل صورة
           تثقل هاتفًا ضعيفًا (1.54)، وملاءمة الصفحة تصغّر
           أي فائض فلا يُقصّ حرف */
        fitPagedPages();
      });
    });
    if (window.requestAnimationFrame) requestAnimationFrame(fitPagedPages);
    setTimeout(fitPagedPages, 350);
    setTimeout(fitPagedPages, 900);
    if (document.fonts && document.fonts.ready)
      document.fonts.ready.then(function () {
        /* 1.74 بعيب Hilal: كتاب منزّل حديثًا من ويكي مصدر
           («أعين ألا فابكي») لا يفتح في مكتبتي ويعلّق التطبيق.
           سببه حلقة لا نهائية: كتاب صغير/متوسط (عناصره دون
           عتبة التقدير وصفحاته دون ٦٠) كانت جاهزية الخط تطلق
           إعادة تصفيحه كله، وكل إعادة تصفيح تسجّل وعد جاهزية
           الخط نفسه من جديد فيعيد التصفيح أبدًا ويجمّد الواجهة.
           الكتب الكبيرة والمحوّلة نجت لأنها مقدَّرة أو صفحاتها
           كثيرة. الآن جاهزية الخط ملاءمة خفيفة لكل كتاب
           كالكتب الكبيرة، فلا حلقة ولا تعليق. */
        fitPagedPages();
      });
  }
  /* ملاءمة كل صفحة للشاشة: قياس المحتوى الطبيعي وتصغيره بلا قصّ
     حرف أو صورة حتى يدخل في منطقة المحتوى فوق رقم الصفحة */
  function fitPagedPage(page) {
    if (!page) return;
    /* 1.71: صفحة مكبّرة الكلمات لا ملاءمة تصغّرها رجوعًا؛
       كلماتها بحجمها الجديد وما فاض يُمرَّر عموديًا داخلها */
    if (paged && (paged.fontZoom || 1) > 1 &&
        paged.fontZoomPage === page) {
      var sc0 = page.querySelector('.wpage-scale');
      if (sc0) sc0.style.transform = '';
      return;
    }
    var fit = page.querySelector('.wpage-fit');
    var wrap = page.querySelector('.wpage-scale');
    if (!fit || !wrap) return;
    var availH = fit.clientHeight, availW = fit.clientWidth;
    if (!availH || !availW) return; /* لا تخطيط بعد (أو اختبار) */
    wrap.style.transform = 'none';
    var naturalH = Math.max(wrap.scrollHeight || 0, wrap.offsetHeight || 0);
    var naturalW = Math.max(wrap.scrollWidth || 0, wrap.offsetWidth || 0);
    var s = 1;
    if (naturalH > availH) s = Math.min(s, availH / naturalH);
    if (naturalW > availW) s = Math.min(s, availW / naturalW);
    /* هامش أمان ١٪: قياس قبل استقرار خط/صورة لا يقصّ آخر بيت (1.48) */
    if (s < 1) s *= 0.99;
    page.dataset.fit = s;
    /* 1.68: قياس المحتوى الفعلي لحدود سحبه مكبّرًا */
    page.dataset.contentW = Math.round(naturalW * s);
    page.dataset.contentH = Math.round(naturalH * s);
    wrap.style.transform = s < 1 ? 'scale(' + s + ')' : '';
  }
  function fitPagedPages() {
    if (!paged) return;
    /* كتاب طويل مئات الصفحات: قياسها كلها عند الفتح يثقل هاتفًا
       ضعيفًا، فتُلائم الحالية والمجاورة الظاهرة، وكل صفحة تُلائم
       عند ظهورها في layoutPaged/showPagedNeighbor */
    if (paged.writer || paged.pages.length <= 12)
      paged.pages.forEach(fitPagedPage);
    else {
      fitPagedPage(paged.pages[paged.idx]);
      if (paged.neighbor) fitPagedPage(paged.neighbor.el);
    }
    clampPagedPan();
    applyPagedZoom();
  }
  /* تكبير الصفحة الحالية بالقرصة (حتى ٤× ودون الطبيعي إلى ٧٠٪)
     وتحريكها بالسحب وهي مكبّرة؛ رقم الصفحة ثابت ظاهر تحتها */
  function clampPagedPan() {
    if (!paged) return;
    var body = $('bookBody');
    var page = paged.pages[paged.idx];
    var fit = page && page.querySelector('.wpage-fit');
    var W = (fit && fit.clientWidth) || body.clientWidth ||
      window.innerWidth || 400;
    var H = (fit && fit.clientHeight) || body.clientHeight ||
      window.innerHeight || 700;
    /* 1.68: حدود السحب بقياس المحتوى الفعلي لا الشاشة، وأصل
       التحويل أعلى الوسط حيث يبدأ المحتوى: صفحة قصيرة كانت
       تُكبَّر حول مركز منطقة فارغة فتطير كتابتها خارج الشاشة،
       وسحبها بحدود الشاشة يخرجها كلها قبل طرف يقلّب. ما فاض
       عن الشاشة وحده يُسحب، وما دخلها كله يبقى ظاهرًا مكانه */
    var cw = (page && +page.dataset.contentW) || W;
    var ch = (page && +page.dataset.contentH) || H;
    var mx = Math.max(0, (cw * paged.zoom - W) / 2);
    paged.tx = Math.min(mx, Math.max(-mx, paged.tx));
    var overY = Math.max(0, ch * paged.zoom - H);
    paged.ty = Math.min(0, Math.max(-overY, paged.ty));
  }
  function applyPagedZoom(announce) {
    if (!paged) { showZoomChip('pagedZoomReset', 1); return; }
    /* 1.54: لا لمس لصفحات الكتاب كلها عند كل تقليب — الحالية
       وحدها، وسابقتها المكبّرة إن تغيّرت */
    var page = paged.pages[paged.idx];
    if (paged.zoomPage && paged.zoomPage !== page) {
      var oldFit = paged.zoomPage.querySelector('.wpage-fit');
      if (oldFit) oldFit.style.transform = '';
    }
    paged.zoomPage = page;
    clampPagedPan();
    var fit = page && page.querySelector('.wpage-fit');
    if (fit && !(paged.fontZoom > 1 && paged.fontZoomPage === page))
      fit.style.transform = paged.zoom !== 1
        ? 'translate(' + paged.tx + 'px,' + paged.ty + 'px) scale(' + paged.zoom + ')'
        : '';
    /* زر الحجم الطبيعي يخدم تكبير الكلمات داخل الصفحة أيضًا */
    showZoomChip('pagedZoomReset',
      (paged.fontZoom || 1) > 1 ? paged.fontZoom : paged.zoom, announce);
  }
  function resetPagedZoom() {
    if (!paged) return;
    paged.zoom = 1; paged.tx = 0; paged.ty = 0;
    clearPageFontZoom();
    applyPagedZoom();
  }
  function showPagedZoomBadge() {
    if (!paged) return;
    var badge = $('pinchBadge'); if (!badge) return;
    badge.textContent = E.toArabicDigits(Math.round(paged.zoom * 100)) + '٪';
    badge.classList.add('on');
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(function () { badge.classList.remove('on'); }, 900);
  }
  $('pagedZoomReset').onclick = function () { resetPagedZoom(); };
  function layoutPaged() {
    if (!paged) return;
    /* 1.54: كتاب مئات الصفحات كان يُلمس كله عند كل تقليب؛ الآن
       الظاهرة سابقًا والحالية وحدهما، وبقية الصفحات مخفية بقاعدة
       CSS الافتراضية بلا أنماط مضمّنة */
    var cur = paged.pages[paged.idx];
    (paged.shown || []).forEach(function (p) {
      if (p === cur) return;
      /* 1.72: مجاورة كُبّرت كلماتها أثناء سحبة تقليب ثم أُلغيت:
         تُنظَّف فلا تظهر مكبّرة خطأً عند فتحها لاحقًا طبيعية */
      if (p !== paged.fontZoomPage) {
        var nf = p.querySelector('.wpage-fit');
        var ns = p.querySelector('.wpage-scale');
        if (ns && ns.style.fontSize) ns.style.fontSize = '';
        if (nf) nf.classList.remove('fontzoom');
      }
      p.classList.remove('cur'); p.classList.remove('neighbor');
      p.style.transition = 'none';
      p.style.transform = '';
      p.style.visibility = 'hidden';
    });
    if (cur) {
      cur.classList.add('cur'); cur.classList.remove('neighbor');
      cur.style.transition = 'none';
      cur.style.transform = '';
      cur.style.visibility = 'visible';
    }
    paged.shown = cur ? [cur] : [];
    paged.neighbor = null;
    attachPagedWindow();
    fitPagedPage(cur);
    applyPagedZoom();
  }
  function pagedWrap(i) {
    var n = paged.pages.length;
    return ((i % n) + n) % n;
  }
  function gotoPaged(i) {
    if (!paged) return;
    paged.idx = pagedWrap(i);
    resetPagedZoom(); /* كل صفحة تبدأ بحجمها الطبيعي الملائم */
    clearEditTarget(); /* مربع التصحيح لا ينتقل لصفحة أخرى (1.24) */
    layoutPaged();
    saveProgress();
  }
  function pagedIndexOf(el) {
    var p = el && el.closest ? el.closest('.wpage') : null;
    return p ? +p.dataset.idx : -1;
  }
  function showPagedNeighbor(dir) {
    if (!paged || paged.pages.length < 2) return null;
    var idx = pagedWrap(paged.idx + dir);
    if (paged.neighbor && paged.neighbor.idx === idx) return paged.neighbor;
    var el = paged.pages[idx];
    if (!el.parentNode) $('bookBody').appendChild(el);
    fitPagedPage(el);
    el.classList.add('neighbor');
    el.style.transition = 'none';
    el.style.visibility = 'visible';
    if (paged.shown && paged.shown.indexOf(el) < 0) paged.shown.push(el);
    paged.neighbor = { dir: dir, idx: idx, el: el };
    return paged.neighbor;
  }
  function dragPaged(dx, dir) {
    var W = $('bookBody').clientWidth || window.innerWidth || 400;
    var curEl = paged.pages[paged.idx];
    curEl.style.transition = 'none';
    curEl.style.transform = 'translateX(' + dx + 'px)';
    if (paged.neighbor) {
      paged.neighbor.el.style.transition = 'none';
      paged.neighbor.el.style.transform = 'translateX(' + (dx - dir * W) + 'px)';
    }
  }
  function settlePaged(dir, commit) {
    if (!paged) return;
    var W = $('bookBody').clientWidth || window.innerWidth || 400;
    var curEl = paged.pages[paged.idx];
    var nEl = paged.neighbor ? paged.neighbor.el : null;
    var ease = 'transform .26s cubic-bezier(.22,.61,.36,1)';
    paged.animating = true;
    curEl.style.transition = ease;
    if (nEl) nEl.style.transition = ease;
    void curEl.offsetWidth;
    curEl.style.transform = 'translateX(' + (commit ? dir * W : 0) + 'px)';
    if (nEl) nEl.style.transform = 'translateX(' + (commit ? 0 : -dir * W) + 'px)';
    var seq = ++pagedSettleSeq;
    var done = false;
    var finish = function () {
      if (done || seq !== pagedSettleSeq) return; done = true;
      paged.animating = false;
      var keepFz = 1;
      if (commit && paged.neighbor) {
        /* 1.72: التقليب وهي مكبّرة الكلمات يبقي كلمات الصفحة
           الجديدة مكبّرة مالئة الفراغ، لا يعيدها طبيعية */
        if ((paged.fontZoom || 1) > 1)
          keepFz = paged.fontZoom;
        paged.idx = paged.neighbor.idx;
        resetPagedZoom();
        clearEditTarget(); /* مربع التصحيح لا ينتقل لصفحة أخرى (1.24) */
      }
      layoutPaged();
      if (keepFz > 1) applyPageFontZoom(keepFz);
      if (commit) saveProgress();
    };
    curEl.addEventListener('transitionend', function h() {
      curEl.removeEventListener('transitionend', h); finish();
    });
    setTimeout(finish, 320);
  }
  var pagedSwipe = null;
  var pagedSettleSeq = 0; /* 1.68 */
  $('bookBody').addEventListener('touchstart', function (ev) {
    /* 1.23: التقليب بالتمرير يعمل أثناء وضع التصحيح أيضًا؛ كان
       معطّلًا بشرط !editing فتجمّدت الصفحة لا يمين ولا يسار ما دام
       التصحيح مفتوحًا (لقطة Hilal). نقرة الفقرة تصححها والتمريرة
       تقلّب، وكتم النقرة بعد السحب يمنع فتح ورقة التصحيح خطأً */
    /* 1.72: مكبّرة الكلمات: سحبة أفقية مقصودة تقلّب يمينًا
       ويسارًا كالطبيعي (1.71 عطّلتها فتوقف التمرير عند Hilal)،
       وسحبة عمودية تمرير داخل الصفحة نفسها؛ يُحسم المحور من
       أول حركة فلا خروج بلا سحبة أفقية مقصودة */
    pagedSwipe = (paged && currentView === 'reader' &&
      ev.touches && ev.touches.length === 1 && !paged.animating)
      ? { t: ev.timeStamp || Date.now(), x: ev.touches[0].clientX,
          y: ev.touches[0].clientY, dragging: false, dir: 0, dx: 0,
          fontZoom: (paged.fontZoom || 1) > 1,
          /* مكبّرة الصورة: السحب يحرّكها، وطبيعية أو مصغّرة: يقلّبها */
          pan: paged.zoom > 1 && !((paged.fontZoom || 1) > 1),
          tx: paged.tx, ty: paged.ty, overX: 0,
          pts: [{ x: ev.touches[0].clientX, t: ev.timeStamp || Date.now() }] }
      : null;
  }, { passive: true });
  $('bookBody').addEventListener('touchmove', function (ev) {
    if (!pagedSwipe || !paged || ev.touches.length !== 1) return;
    var now = ev.timeStamp || Date.now();
    var dx = ev.touches[0].clientX - pagedSwipe.x;
    var dy = ev.touches[0].clientY - pagedSwipe.y;
    pagedSwipe.pts.push({ x: ev.touches[0].clientX, t: now });
    if (pagedSwipe.pts.length > 8) pagedSwipe.pts.shift();
    if (pagedSwipe.pan) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 6) pagedSwipe.dragging = true;
      if (!pagedSwipe.dragging) return;
      if (ev.cancelable) ev.preventDefault();
      var rawTx = pagedSwipe.tx + dx;
      paged.tx = rawTx;
      paged.ty = pagedSwipe.ty + dy;
      clampPagedPan();
      /* ما تجاوز طرف الصفحة المكبّرة: تمريرة أبعد تقلّب كالمستورد */
      pagedSwipe.overX = rawTx - paged.tx;
      pagedSwipe.dx = dx; pagedSwipe.dy = dy;
      applyPagedZoom();
      if (Math.abs(pagedSwipe.overX) > 4) {
        var pdir = pagedSwipe.overX > 0 ? 1 : -1;
        if (pdir !== pagedSwipe.dir) { pagedSwipe.dir = pdir; showPagedNeighbor(pdir); }
        var W = $('bookBody').clientWidth || window.innerWidth || 400;
        if (paged.neighbor) {
          paged.neighbor.el.style.transition = 'none';
          paged.neighbor.el.style.transform =
            'translateX(' + (pagedSwipe.overX - pdir * W) + 'px)';
        }
      } else if (paged.neighbor) layoutPaged();
      return;
    }
    if (pagedSwipe.fontZoom && !pagedSwipe.dragging) {
      /* حسم المحور: عمودية غالبة تمرير داخل الصفحة يتركه
         المتصفح (touch-action:pan-y) فتُلغى سحبة التقليب،
         وأفقية غالبة بوضوح سحبة تقليب مقصودة */
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        pagedSwipe = null; return;
      }
      if (!(Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4))
        return;
      pagedSwipe.dragging = true;
    }
    if (!pagedSwipe.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy))
      pagedSwipe.dragging = true;
    if (pagedSwipe.dragging) {
      if (ev.cancelable) ev.preventDefault();
      var dir = dx > 0 ? 1 : -1; /* يمينًا التالية ويسارًا السابقة كالمستورد */
      if (dir !== pagedSwipe.dir) {
        pagedSwipe.dir = dir; showPagedNeighbor(dir);
        /* المجاورة تنزلق مكبّرة الكلمات كالحالية فلا قفزة حجم */
        if (pagedSwipe.fontZoom && paged.neighbor) {
          var nfit = paged.neighbor.el.querySelector('.wpage-fit');
          var nscale = paged.neighbor.el.querySelector('.wpage-scale');
          if (nscale) {
            nscale.style.transform = '';
            nscale.style.fontSize =
              Math.round(pageBaseFont(paged.neighbor.el) * paged.fontZoom * 10) / 10 + 'px';
          }
          if (nfit) { nfit.style.transform = ''; nfit.classList.add('fontzoom'); }
        }
      }
      pagedSwipe.dx = dx;
      dragPaged(dx, dir);
    }
  }, { passive: false });
  function endPagedSwipe(ev) {
    /* 1.69: سحب الإصبع الباقي بعد القرصة وُلد في حدث رفع الإصبع
       الأول نفسه (endTouch قبل هذا المعالج)؛ كان هذا المعالج يقتله
       في الحدث ذاته فلا يتحرك المكبّر بإصبع واحد بعد القرصة */
    if (pagedSwipe && pagedSwipe.fromPinch &&
        ev.touches && ev.touches.length === 1) return;
    if (!pagedSwipe || !paged) { pagedSwipe = null; return; }
    var sw = pagedSwipe; pagedSwipe = null;
    var t = ev.changedTouches && ev.changedTouches[0];
    var dx = t ? t.clientX - sw.x : sw.dx;
    var dy = t ? t.clientY - sw.y : 0;
    if (!sw.dragging) return;
    if (sw.pan) {
      suppressClickUntil = Date.now() + 500;
      if (Math.abs(sw.overX) >= 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        var pdir = sw.overX > 0 ? 1 : -1;
        if (pdir !== sw.dir) showPagedNeighbor(pdir);
        settlePaged(pdir, true); /* إكمال انزلاق ناعم لا قفزة */
      } else layoutPaged(); /* إخفاء المجاورة المطلة وبقاء موضع التحريك */
      return;
    }
    suppressClickUntil = Date.now() + 500;
    var dir = dx > 0 ? 1 : -1;
    var pts = sw.pts, vx = 0;
    if (pts.length > 1) {
      var a = pts[0], b = pts[pts.length - 1];
      if (b.t > a.t) vx = (b.x - a.x) / (b.t - a.t);
    }
    var W = $('bookBody').clientWidth || window.innerWidth || 400;
    var commit = Math.abs(dx) > Math.abs(dy) &&
      (Math.abs(dx) >= Math.max(60, W * 0.18) ||
       (Math.abs(dx) >= 28 && Math.abs(vx) >= 0.45 && (vx > 0) === (dx > 0)));
    /* 1.72: وهي مكبّرة لا خروج إلا بسحبة أفقية مقصودة واضحة،
       فانحراف قطري أثناء التمرير العمودي لا يقلّبها */
    if (sw.fontZoom)
      commit = Math.abs(dx) > Math.abs(dy) * 1.5 &&
        (Math.abs(dx) >= Math.max(70, W * 0.2) ||
         (Math.abs(dx) >= 48 && Math.abs(vx) >= 0.45 &&
          (vx > 0) === (dx > 0)));
    if (dir !== sw.dir) showPagedNeighbor(dir);
    dragPaged(dx, dir);
    settlePaged(dir, commit);
  }
  $('bookBody').addEventListener('touchend', endPagedSwipe);
  $('bookBody').addEventListener('touchcancel', function () {
    if (pagedSwipe && pagedSwipe.dragging && paged) {
      if (pagedSwipe.pan) layoutPaged();
      else settlePaged(pagedSwipe.dir || 1, false);
    }
    pagedSwipe = null;
  });
  /* تدوير الهاتف: إعادة تصفيح. أما تغيّر الارتفاع وحده فهو غالبًا
     إخفاء أشرطة النظام وإظهارها بنقرة القراءة (1.55): إعادة
     التصفيح الكاملة عندها علّقت «التاريخ الكبير» وأخرجت التطبيق،
     لأنها تعيد تركيب آلاف الصفحات وحزمها عند كل نقرة. الصفحات
     حُزمت لارتفاع الأشرطة الظاهرة فتدخل في الارتفاع الأكبر بعد
     إخفائها بلا قصّ، فتكفي ملاءمة خفيفة للحالية والمجاورة.
     إعادة التصفيح لتغيّر العرض (تدوير) وحده، أو لانهيار الارتفاع
     انهيارًا كبيرًا في كتاب صغير تصفيحه رخيص. */
  var pagedResizeT = null, pagedSize = '', pagedW = 0, pagedH = 0;
  window.addEventListener('resize', function () {
    if (!paged || currentView !== 'reader') return;
    if (paged.writer) { fitPagedPages(); return; }
    var w = window.innerWidth, h = window.innerHeight;
    var size = w + 'x' + h;
    if (size === pagedSize) return;
    var widthChanged = pagedW && w !== pagedW;
    var heightCollapsed = pagedH && Math.abs(h - pagedH) > pagedH * 0.35 &&
      paged.pages.length <= 60;
    pagedSize = size;
    clearTimeout(pagedResizeT);
    if (widthChanged || heightCollapsed) {
      pagedResizeT = setTimeout(function () { setupPagedReader(true); }, 250);
    } else {
      /* أشرطة نظام تخفي وتظهر: ملاءمة خفيفة فورية لا تصفيح */
      fitPagedPages();
      pagedResizeT = setTimeout(fitPagedPages, 320);
    }
  });

  /* opts.fromStart: الفتح فور التنضيد يبدأ من أول الكتاب (الغلاف
     ثم الفهرس ثم الصفحة الأولى) لا من موضع قراءة سابق؛ استئناف
     الموضع يبقى لفتح الكتاب من المكتبة لاحقًا (1.18) */
  /* وجهة الخروج من القارئ (1.19): كتاب الكاتب المفتوح من التنضيد
     أو مسوداته يعود لقسم «اكتب كتابك»، وغيره للمكتبة كالمعتاد */
  var readerReturn = 'home';
  /* أرقام الصفحات والفصول ظاهرة أثناء القراءة (1.44): كتاب التمرير
     العمودي (منزّل أو تراثي) شارة هادئة أسفل الشاشة تقول صفحة كذا
     من كذا (بشاشات القراءة) والفصل كذا من كذا، تتحدث مع التمرير
     ولو أُخفي الشريط العلوي، ثم تختفي وحدها بعد ٢٫٥ ثانية من
     ظهورها/تحدّثها فلا تحجب آخر سطر، وتعود عند التمرير أو
     تغيير الصفحة (1.45، شكوى Hilal أنها لا تختفي). كتاب الكاتب
     أرقامه تحت صفحاته فلا شارة تزاحمه */
  var readerBadgeTimer = null;
  function hideReaderPageBadge() {
    clearTimeout(readerBadgeTimer); readerBadgeTimer = null;
    var badge = $('readerPageBadge');
    if (badge) badge.classList.remove('on');
  }
  function updateReaderPageBadge() {
    var badge = $('readerPageBadge');
    if (!badge) return;
    if (currentView !== 'reader' || paged || !cur) {
      hideReaderPageBadge(); return;
    }
    var vh = window.innerHeight || 700;
    var totalH = Math.max(document.body.scrollHeight,
      document.documentElement.scrollHeight, vh);
    var pages = Math.max(1, Math.ceil(totalH / vh));
    var page = Math.min(pages, Math.floor((window.scrollY || 0) / vh) + 1);
    var heads = $('bookBody').querySelectorAll('h2.ch');
    var text = 'صفحة ' + E.toArabicDigits(page) + ' من ' + E.toArabicDigits(pages);
    if (heads.length) {
      var idx = 0, y = (window.scrollY || 0) + vh * 0.4;
      heads.forEach(function (h, i) {
        var top = h.getBoundingClientRect().top + (window.scrollY || 0);
        if (top <= y) idx = i + 1;
      });
      text += ' · الفصل ' + E.toArabicDigits(Math.max(1, idx)) +
        ' من ' + E.toArabicDigits(heads.length);
    }
    badge.textContent = text;
    badge.classList.add('on');
    clearTimeout(readerBadgeTimer);
    readerBadgeTimer = setTimeout(hideReaderPageBadge, 2500);
  }
  window.addEventListener('scroll', function () {
    if (currentView === 'reader' && !paged) updateReaderPageBadge();
  }, { passive: true });
  function openBook(id, opts) {
    var meta = allBooks().filter(function (b) { return b.id === id; })[0];
    if (!meta) return;
    readerReturn = ((opts && opts.fromWriter) || currentView === 'write') ? 'write' : 'home';
    /* 1.67 بعيب Hilal: أثناء تحويل في الخلفية (شريطه مخفي أو
       ظاهر) فتح أي كتاب لا يفتح ويعلّق التطبيق — قراءة الصور
       تستهلك معالج هاتفه الضعيف كله فتخنق فتح الكتاب وتصفيحه.
       عند فتح كتاب نطلب من القراءة التنازل ثوانيَ معدودة حتى
       يفتح الكتاب ويُصفَّح، واستجابة فورية «جارٍ فتح الكتاب…»
       ثم الفتح بعد نبضة، والتحويل يكمل بعدها كما كان. */
    if (typeof ocrConverting !== 'undefined' && ocrConverting) {
      if (window.Android && Android.pdfOcrPause) Android.pdfOcrPause(6000);
      if (meta.kind !== 'pdf') {
        cur = { id: id, title: meta.title, html: '' };
        $('rTitle').textContent = meta.title;
        $('bookBody').innerHTML = '<p class="note" style="text-align:center;padding:3rem 1rem">جارٍ فتح الكتاب…</p>';
        show('reader');
      }
      setTimeout(function () { openBookNow(id, meta, opts); }, 60);
      return;
    }
    openBookNow(id, meta, opts);
  }
  function openBookNow(id, meta, opts) {
    if (meta.kind === 'pdf') { openPdfBook(meta); return; }
    withBookHtml(id, function (html) {
      /* كتاب ضخم: استجابة فورية وإشارة تحميل ثم العمل الثقيل،
         فلا تبدو النقرة تعليقًا على هاتف ضعيف (1.54) */
      if (html && html.length > 600000) {
        cur = { id: id, title: meta.title, html: html };
        $('rTitle').textContent = meta.title;
        $('bookBody').innerHTML = '<p class="note" style="text-align:center;padding:3rem 1rem">جارٍ فتح الكتاب…</p>';
        show('reader');
        setTimeout(function () { openBookHtml(id, meta, html, opts); }, 40);
        return;
      }
      openBookHtml(id, meta, html, opts);
    });
  }
  function openBookHtml(id, meta, html, opts) {
      cur = { id: id, title: meta.title, html: html };
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var style = doc.querySelector('style');
      $('bookBody').innerHTML = '<style>' + scopeCSS(style ? style.textContent : '') + themeOverride() + '</style>' +
        doc.body.innerHTML;
      /* كتاب منزّل قبل 1.45: «فصل:…» فقرة أولى أصاب فاءها الحرف
         الأول المميز كبيرًا ملوّنًا عن بقية العنوان (لقطة Hilal) —
         يُنزع عنها عند الفتح فيظهر العنوان بحروف متناسقة */
      $('bookBody').querySelectorAll('p.first').forEach(function (p) {
        if (/^\s*(فصل|باب|مبحث|مطلب|مسألة|تنبيه|فائدة|خاتمة|مقدمة)\s*[:：]/
            .test(p.textContent)) p.classList.remove('first');
      });
      $('bookBody').classList.remove('editing');
      editing = false; $('rEdit').classList.remove('on');
      $('view-reader').classList.remove('immersive');
      $('rTitle').textContent = meta.title;
      show('reader');
      applyFontSize(settings.font, false);
      setupPagedReader(); /* كتاب الكاتب صفحات تُقلَّب، وغيره تمريره المعتاد */
      updateReaderPageBadge();
      setTimeout(updateReaderPageBadge, 120);
      measureRbar();
      bindReaderLinks();
      var p = progress[id];
      if (opts && opts.fromStart) {
        pendingJump = null;
        if (paged) { paged.idx = 0; layoutPaged(); }
        else window.scrollTo(0, 0);
      } else if (pendingJump && pendingJump.bookId === id) {
        var pj = pendingJump; pendingJump = null;
        if (paged) gotoPaged(Math.round((pj.ratio || 0) * (paged.pages.length - 1)));
        else setTimeout(function () {
          window.scrollTo(0, pj.ratio * (document.body.scrollHeight - innerHeight));
        }, 80);
      } else if (p && p.ratio > 0.01) {
        if (paged) gotoPaged(Math.round(p.ratio * (paged.pages.length - 1)));
        else setTimeout(function () {
          window.scrollTo(0, p.ratio * (document.body.scrollHeight - innerHeight));
        }, 60);
      }
  }
  var linksBound = false;
  function bindReaderLinks() {
    /* تفويض واحد: روابط صفحات الكتاب الكبير المنفصلة عن DOM تعمل
       عند تركيبها، بلا ربط كل رابط عند الفتح (1.54) */
    if (linksBound) return;
    linksBound = true;
    $('bookBody').addEventListener('click', function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (href.indexOf('http') === 0) {
        ev.preventDefault();
        if (!bridgeCall('openUrl', [a.href], function (ok, msg) { if (!ok) toast(msg); }))
          window.open(a.href, '_blank');
      } else if (href.charAt(0) === '#') {
        ev.preventDefault();
        var target = findPagedTarget(href.slice(1));
        if (!target) return;
        if (paged) { var i = pagedIndexOf(target); if (i >= 0) gotoPaged(i); }
        else if (target.scrollIntoView) target.scrollIntoView();
      }
    });
  }
  function closeReader() {
    saveProgress(); stopTts();
    paged = null;
    hideReaderPageBadge();
    applyPagedZoom(); /* إخفاء زر الحجم الطبيعي خارج القارئ */
    $('bookBody').classList.remove('paged');
    $('view-reader').classList.remove('paged');
    show(readerReturn);
    if (readerReturn === 'home') renderLibrary($('libSearch').value.trim());
  }
  $('rBack').onclick = closeReader;
  window.addEventListener('resize', measureRbar);

  /* زر ليلي في شريط القارئ: يخص صفحة القراءة فقط ولا يغيّر سمة التطبيق */
  function syncNightBtn() {
    var on = settings.readTheme === 'night';
    $('rNight').classList.toggle('on', on);
    $('rNight').textContent = on ? '☀️ نهاري' : '🌙 ليلي';
    var bw = settings.colorMode === 'bw';
    $('rBW').classList.toggle('on', bw);
    $('rBW').textContent = bw ? 'الأصلي' : 'أبيض وأسود';
    if ($('pdfNight')) syncPdfFilters();
  }
  function toggleReaderNight() {
    if (settings.readTheme === 'night') {
      settings.readTheme = settings.prevReadTheme || 'desert';
    } else {
      settings.prevReadTheme = settings.readTheme;
      settings.readTheme = 'night';
    }
    applySettings();       /* يحفظ ويزامن الأزرار؛ سمة التطبيق لا تُمسّ */
    refreshReaderStyle();
    toast(settings.readTheme === 'night' ? 'القراءة الليلية — لصفحة القراءة فقط' : 'القراءة النهارية');
  }
  /* لون القراءة: الأصلي كما هو، أو أبيض وأسود بلا ألوان — للصفحة فقط */
  function toggleReaderBW() {
    settings.colorMode = settings.colorMode === 'bw' ? 'original' : 'bw';
    applySettings();
    refreshReaderStyle();
    toast(settings.colorMode === 'bw' ? 'القراءة بالأبيض والأسود' : 'ألوان الكتاب الأصلية');
  }
  $('rNight').onclick = toggleReaderNight;
  $('rBW').onclick = toggleReaderBW;

  /* ---------- 1.76-1.77: المعجم العربي دون اتصال ----------
     ويكاموس العربي (CC BY-SA)، ولسان العرب وتاج العروس
     للزبيدي والمحيط في اللغة للصاحب بن عباد عبر OpenITI
     (CC BY-NC-SA)؛ الوسيط والغني لا نسخة مفتوحة مشروعة
     منهما فلم يُستخدما. يُحمَّل عند أول استعمال وحده فلا
     يثقل فتح التطبيق، وما لا يجده يقوله صراحة بلا اختراع */
  var lexMode = false, lexLoading = false;
  function lexNorm(s) {
    return String(s || '').replace(/[\u064b-\u065f\u0670\u0640]/g, '')
      .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي').replace(/ة/g, 'ه').trim();
  }
  function lexCandidates(word) {
    var seen = {}, out = [];
    function add(w) {
      w = lexNorm(w).replace(/[^\u0621-\u064a ]/g, '').trim();
      if (w && w.length >= 2 && !seen[w]) { seen[w] = 1; out.push(w); }
    }
    var base = lexNorm(word).replace(/[^\u0621-\u064a ]/g, '').trim();
    add(base);
    var queue = [base], guard = 0;
    var prefixes = ['وال', 'فال', 'بال', 'كال', 'لال', 'ال', 'و', 'ف', 'ب', 'ل', 'ك', 'س', 'ا', 'م', 'ت', 'ي', 'ن', 'است', 'ان', 'ات'];
    var suffixes = ['ها', 'هم', 'هن', 'كم', 'كن', 'نا', 'ني', 'تم', 'تن', 'ون', 'ين', 'ان', 'ات', 'وا', 'ه', 'ي', 'ك', 'ت', 'ا'];
    while (queue.length && guard++ < 60) {
      var w = queue.shift();
      prefixes.forEach(function (p) {
        if (w.length > p.length + 2 && w.indexOf(p) === 0) {
          var v = w.slice(p.length); if (!seen[v]) { add(v); queue.push(v); }
        }
      });
      suffixes.forEach(function (p) {
        if (w.length > p.length + 2 && w.slice(-p.length) === p) {
          var v = w.slice(0, -p.length); if (!seen[v]) { add(v); queue.push(v); }
        }
      });
      /* حذف حروف المد من الوسط للوصول للجذر: وجيف←وجف، صريخ←صرخ */
      if (w.length >= 4) {
        var noVowel = w[0] + w.slice(1, -1).replace(/[اوي]/g, '') + w[w.length - 1];
        if (noVowel.length >= 3 && !seen[noVowel]) { add(noVowel); queue.push(noVowel); }
        var dropMid = w.replace(/(.)[اوي](.)/g, '$1$2');
        if (dropMid.length >= 3 && !seen[dropMid]) { add(dropMid); queue.push(dropMid); }
      }
    }
    /* مرشح يحفظ أول حرف الكلمة قبل مرشح يحذفه: وجيف←وجف قبل جيف */
    return out.map(function (w, i) { return [w, i]; }).sort(function (a, b) {
      var core = base.indexOf('ال') === 0 ? base.slice(2) : base;
      var fa = a[0][0] === core[0] ? 0 : 1, fb = b[0][0] === core[0] ? 0 : 1;
      return fa - fb || a[1] - b[1];
    }).map(function (x) { return x[0]; });
  }
  function lexLookup(word) {
    if (!window.HULLAT_LEX) return null;
    var cands = lexCandidates(word), i, c, entries;
    for (i = 0; i < cands.length; i++) {
      c = cands[i]; entries = [];
      if (window.HULLAT_LEX.w[c])
        window.HULLAT_LEX.w[c].forEach(function (e) {
          entries.push([e[0], e[1], 'ويكاموس العربي']);
        });
      if (window.HULLAT_LEX.r[c])
        entries.push([c, window.HULLAT_LEX.r[c],
          'لسان العرب — مادة الجذر «' + c + '»']);
      if (window.HULLAT_LEX.t && window.HULLAT_LEX.t[c])
        entries.push([c, window.HULLAT_LEX.t[c],
          'تاج العروس — مادة الجذر «' + c + '»']);
      if (window.HULLAT_LEX.m && window.HULLAT_LEX.m[c])
        entries.push([c, window.HULLAT_LEX.m[c], 'المحيط في اللغة']);
      if (entries.length)
        return { word: word, found: c, entries: entries, source: '' };
    }
    return { word: word, found: null, entries: [], source: '' };
  }
  function lexEnsure(cb) {
    if (window.HULLAT_LEX) { cb(true); return; }
    if (lexLoading) { setTimeout(function () { lexEnsure(cb); }, 120); return; }
    lexLoading = true;
    toast('جارٍ فتح المعجم…');
    setTimeout(function () {
      /* المعجم ثمانية أجزاء تُقرأ تباعًا وتُدمج */
      window.HULLAT_LEX_PARTS = [];
      var part = 0;
      (function next() {
        part++;
        if (part > 8) {
          var merged = { w: {}, r: {}, t: {}, m: {} };
          window.HULLAT_LEX_PARTS.forEach(function (p) {
            Object.assign(merged.w, p.w); Object.assign(merged.r, p.r);
            Object.assign(merged.t, p.t || {}); Object.assign(merged.m, p.m || {});
          });
          if (Object.keys(merged.w).length) window.HULLAT_LEX = merged;
          lexLoading = false;
          cb(!!window.HULLAT_LEX);
          return;
        }
        readAsset('js/lexicon-' + part + '.js', function (ok, code) {
          try { if (ok && code) new Function(code)(); } catch (e) {}
          next();
        });
      })();
    }, 30);
  }
  function lexShow(word) {
    lexEnsure(function (ok) {
      if (!ok) { toast('تعذّر فتح المعجم'); return; }
      var r = lexLookup(word);
      var html = '<h3>المعجم' + (word ? ' — ' + E.esc(word) : '') + '</h3>';
      if (!word) {
        html += '<p>ابحث يدويًا، أو أغلق هذه الورقة واضغط أي كلمة في الصفحة فيظهر معناها.</p>';
      } else if (r && r.found) {
        r.entries.forEach(function (e) {
          html += '<p style="margin:8px 0"><b>' + E.esc(e[0]) + '</b>: ' + E.esc(e[1]) +
            '<br><span class="note" style="padding:0">المصدر: ' + E.esc(e[2] || r.source) + '</span></p>';
        });
        if (r.found !== lexNorm(word))
          html += '<p class="note" style="padding:0">وُجدت بصيغة «' + E.esc(r.found) + '»</p>';
      } else {
        html += '<p>لم أجد «' + E.esc(word) + '» في المعجم، ولا أخترع لها معنى. ' +
          'جرّب صيغة أخرى أو جذرها في البحث اليدوي.</p>';
        var q = lexNorm(word), sugg = [];
        Object.keys(window.HULLAT_LEX.w).forEach(function (k) {
          if (sugg.length < 8 && k.indexOf(q.slice(0, 3)) === 0 && k !== q) sugg.push(k);
        });
        if (sugg.length) {
          html += '<p class="note" style="padding:0">كلمات قريبة في المعجم:</p>';
          sugg.forEach(function (s) {
            html += '<div class="item" data-dictword="' + E.esc(s) + '">' + E.esc(s) + '</div>';
          });
        }
      }
      html += '<input type="text" id="dictQ" placeholder="ابحث يدويًا عن كلمة…" style="width:100%;margin:8px 0 0">' +
        '<div class="row" style="padding:0"><button class="btn" id="dictGo">ابحث في المعجم</button>' +
        '<button class="btn" id="lexModeBtn">' + (lexMode ? 'إيقاف ضغط الكلمات' : 'اضغط كلمة في الصفحة') + '</button></div>' +
        '<p class="note" style="padding:0">المعجم داخل هاتفك دون اتصال: ويكاموس العربي ولسان العرب وتاج العروس والمحيط في اللغة. معجم الغني لا نسخة مفتوحة مشروعة منه فلم يُضف.</p>';
      openSheet(html, function (sheet) {
        var go = function () {
          var q = sheet.querySelector('#dictQ').value.trim();
          if (q) lexShow(q);
        };
        sheet.querySelector('#dictGo').onclick = go;
        sheet.querySelector('#dictQ').addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') go();
        });
        sheet.querySelector('#lexModeBtn').onclick = function () {
          lexMode = !lexMode;
          $('rDict').classList.toggle('on', lexMode);
          closeSheet();
          toast(lexMode ? 'المعجم مفتوح: اضغط أي كلمة في الصفحة فيظهر معناها' :
            'أُوقف ضغط الكلمات للمعجم');
        };
        sheet.querySelectorAll('[data-dictword]').forEach(function (it) {
          it.onclick = function () { lexShow(it.dataset.dictword); };
        });
      });
    });
  }
  $('rDict').onclick = function () {
    if (lexMode) {
      lexMode = false; $('rDict').classList.remove('on');
      toast('أُوقف ضغط الكلمات للمعجم');
      return;
    }
    lexMode = true; $('rDict').classList.add('on');
    lexShow('');
    /* ورقة البحث اليدوي أولًا، وضغط الكلمات مفعّل بعد إغلاقها */
    setTimeout(function () {
      var q = $('sheet').querySelector('#dictQ');
      if (q) q.focus();
    }, 60);
  };
  function lexWordAt(ev) {
    var node = null, offset = 0;
    if (document.caretRangeFromPoint) {
      var range = document.caretRangeFromPoint(ev.clientX, ev.clientY);
      if (range) { node = range.startContainer; offset = range.startOffset; }
    } else if (document.caretPositionFromPoint) {
      var pos = document.caretPositionFromPoint(ev.clientX, ev.clientY);
      if (pos) { node = pos.offsetNode; offset = pos.offset; }
    }
    if (!node || node.nodeType !== 3) {
      var sel = window.getSelection && window.getSelection();
      if (sel && String(sel).trim()) return String(sel).trim().split(/\s+/)[0];
      var t = ev.target && ev.target.textContent ? ev.target.textContent.trim() : '';
      return t ? t.split(/\s+/)[0] : '';
    }
    var text = node.textContent, isAr = function (ch) {
      return /[\u0621-\u064a\u064b-\u065f\u0670]/.test(ch || '');
    };
    var a = offset, b = offset;
    while (a > 0 && isAr(text[a - 1])) a--;
    while (b < text.length && isAr(text[b])) b++;
    return text.slice(a, b);
  }

  /* نقرة على منطقة القراءة تخفي الشريط العلوي، وثانية تعيده */
  $('bookBody').addEventListener('click', function (ev) {
    if (currentView !== 'reader') return;
    /* 1.24: أثناء التصحيح نقرة فراغ الصفحة تخفي الشريط العلوي
       وأشرطة النظام وتعيدهما، ونقرة الفقرة لتصحيحها وحدها —
       كان شرط editing يمنع الإخفاء كليًا ما دام التصحيح مفتوحًا */
    if (editing && ev.target.closest('p,.verse,h2,figcaption') &&
        !ev.target.closest('.toc')) return;
    if (Date.now() < suppressClickUntil) return;
    if ($('sheet').classList.contains('on')) return;
    if (ev.target.closest('a,button,input,textarea,select,mark')) return;
    /* 1.76: وضع المعجم — ضغط الكلمة يظهر معناها ولا يخفي الشريط */
    if (lexMode && !editing) {
      var dw = lexWordAt(ev);
      if (dw && /[\u0621-\u064a]/.test(dw)) { lexShow(dw); return; }
    }
    var sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed && String(sel).trim()) return;
    toggleImmersive('view-reader');
  });
  function saveProgress() {
    if (!cur || currentView !== 'reader') return;
    if (paged) {
      var sec = paged.pages[paged.idx].querySelector('section.writer-chapter');
      var head = sec || paged.pages[paged.idx].querySelector('h2[id]');
      progress[cur.id] = {
        ratio: paged.pages.length > 1 ? paged.idx / (paged.pages.length - 1) : 0,
        chapter: head ? head.id : '', page: paged.idx, ts: Date.now()
      };
      store.set('progress', progress);
      return;
    }
    var max = document.body.scrollHeight - innerHeight;
    var ratio = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    var chapter = '';
    $('bookBody').querySelectorAll('h2[id]').forEach(function (h) {
      if (h.getBoundingClientRect().top < innerHeight * 0.5) chapter = h.id;
    });
    progress[cur.id] = { ratio: ratio, chapter: chapter, ts: Date.now() };
    store.set('progress', progress);
  }
  var scrollTick = null;
  window.addEventListener('scroll', function () {
    if (currentView !== 'reader') return;
    clearTimeout(scrollTick); scrollTick = setTimeout(saveProgress, 600);
  });

  /* فهرس القارئ والعلامات */
  $('rToc').onclick = function () {
    var html = '<h3>فهرس الكتاب</h3>';
    if (paged && paged.writer) {
      /* فهرس كتاب الكاتب بعناوين صفحاته التي كتبها فقط */
      $('bookBody').querySelectorAll('.toc a[href^="#"]').forEach(function (a) {
        html += '<div class="item" data-id="' + a.getAttribute('href').slice(1) + '">' +
          E.esc(a.textContent.trim()) + '</div>';
      });
    } else if (paged) {
      paged.pages.forEach(function (page) {
        page.querySelectorAll('h2[id]').forEach(function (h) {
          html += '<div class="item" data-id="' + h.id + '">' + E.esc(h.textContent.replace(/✦/g, '').trim()) + '</div>';
        });
      });
    } else {
      $('bookBody').querySelectorAll('h2[id]').forEach(function (h) {
        html += '<div class="item" data-id="' + h.id + '">' + E.esc(h.textContent.replace(/✦/g, '').trim()) + '</div>';
      });
    }
    var mine = bookmarks.filter(function (b) { return b.bookId === cur.id; });
    if (mine.length) {
      html += '<h3 style="margin-top:16px">علاماتي</h3>';
      mine.forEach(function (b, i) {
        html += '<div class="item" data-mark="' + i + '">🔖 ' + E.esc(b.label) + '</div>';
      });
    }
    openSheet(html, function (sheet) {
      sheet.querySelectorAll('[data-id]').forEach(function (it) {
        it.onclick = function () {
          closeSheet();
          var target = findPagedTarget(it.dataset.id);
          if (!target) return;
          if (paged) { var i = pagedIndexOf(target); if (i >= 0) gotoPaged(i); }
          else target.scrollIntoView();
        };
      });
      sheet.querySelectorAll('[data-mark]').forEach(function (it) {
        it.onclick = function () {
          closeSheet();
          var b = mine[+it.dataset.mark];
          var bt = b.chapter && findPagedTarget(b.chapter);
          if (paged && bt) gotoPaged(pagedIndexOf(bt));
          else if (paged) gotoPaged(Math.round((b.ratio || 0) * (paged.pages.length - 1)));
          else window.scrollTo(0, b.ratio * (document.body.scrollHeight - innerHeight));
        };
      });
    });
  };
  $('rMark').onclick = function () {
    if (!cur) return;
    var label = cur.title, chapter = '', ratio;
    if (paged) {
      var sec = paged.pages[paged.idx].querySelector('section.writer-chapter');
      var h = sec ? sec.querySelector('h2.ch')
        : paged.pages[paged.idx].querySelector('h2[id]');
      chapter = sec ? sec.id : (h ? h.id : '');
      label = h ? h.textContent.replace(/✦/g, '').trim()
        : 'صفحة ' + E.toArabicDigits(paged.idx + 1);
      ratio = paged.pages.length > 1 ? paged.idx / (paged.pages.length - 1) : 0;
    } else {
      $('bookBody').querySelectorAll('h2[id]').forEach(function (hh) {
        if (hh.getBoundingClientRect().top < innerHeight * 0.5) {
          chapter = hh.id; label = hh.textContent.replace(/✦/g, '').trim();
        }
      });
      var max = document.body.scrollHeight - innerHeight;
      ratio = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    }
    openBookmarks(cur, {
      addLabel: '🔖 علامة عند موضعي الحالي (' + label + ')',
      make: function () {
        return { bookId: cur.id, chapter: chapter, label: label, ratio: ratio };
      },
      jump: function (b) {
        var bt = b.chapter && document.getElementById(b.chapter);
        if (paged && bt && pagedIndexOf(bt) >= 0) gotoPaged(pagedIndexOf(bt));
        else if (paged) gotoPaged(Math.round((b.ratio || 0) * (paged.pages.length - 1)));
        else window.scrollTo(0, b.ratio * (document.body.scrollHeight - innerHeight));
      }
    });
  };

  /* ---------- العلامات: قائمة واضحة من القارئ ومن خيارات الكتاب في المكتبة ---------- */
  function openBookmarks(meta, ctx) {
    var mine = bookmarks.filter(function (b) { return b.bookId === meta.id; });
    var html = '<h3>🔖 علامات «' + E.esc(meta.title) + '»</h3>';
    if (ctx) html += '<div class="item" data-act="add">' + E.esc(ctx.addLabel) + '</div>';
    if (!mine.length) {
      html += '<p class="note" style="padding:0">لا علامات في هذا الكتاب بعد. ' +
        'العلامة تحفظ موضعك لتعود إليه متى شئت: أثناء القراءة اضغط زر «علامة» ' +
        'في الشريط العلوي ثم «علامة عند موضعي الحالي»، وتجد علاماتك هنا دائمًا، ' +
        'ومن خيارات الكتاب ⋮ في المكتبة أيضًا. انقر أي علامة للقفز إليها.</p>';
    }
    mine.forEach(function (b, i) {
      html += '<div class="item markitem"><span data-mark="' + i + '">🔖 ' + E.esc(b.label) +
        '</span><button class="markdel" data-del="' + i + '" aria-label="حذف العلامة">حذف</button></div>';
    });
    openSheet(html, function (sheet) {
      var add = sheet.querySelector('[data-act="add"]');
      if (add) add.onclick = function () {
        var m = ctx.make();
        bookmarks.push(m);
        store.set('bookmarks', bookmarks);
        toast('حُفظت العلامة: ' + m.label + ' — تجدها بزر «علامة» هنا أو من خيارات الكتاب في المكتبة');
        openBookmarks(meta, ctx); /* القائمة محدّثة أمام عينيه */
      };
      sheet.querySelectorAll('[data-mark]').forEach(function (it) {
        it.onclick = function () {
          var b = mine[+it.dataset.mark];
          closeSheet();
          if (ctx && ctx.jump) ctx.jump(b);
          else { pendingJump = b; openBook(meta.id); }
        };
      });
      sheet.querySelectorAll('[data-del]').forEach(function (it) {
        it.onclick = function (ev) {
          ev.stopPropagation();
          var b = mine[+it.dataset.del];
          bookmarks = bookmarks.filter(function (x) { return x !== b; });
          store.set('bookmarks', bookmarks);
          toast('حُذفت العلامة: ' + b.label);
          openBookmarks(meta, ctx);
        };
      });
    });
  }

  /* بحث داخل الكتاب */
  $('rSearchBtn').onclick = function () {
    openSheet('<h3>بحث في الكتاب</h3><input type="text" id="inBookQ" placeholder="كلمة أو عبارة…" style="width:100%;margin:0">' +
      '<div class="row" style="padding:0"><button class="btn" id="inBookGo">ابحث</button></div><p class="note" id="inBookRes" style="padding:0"></p>',
      function (sheet) {
        sheet.querySelector('#inBookGo').onclick = function () {
          var q = sheet.querySelector('#inBookQ').value.trim();
          if (!q) return;
          clearMarks();
          var count = highlight(q);
          sheet.querySelector('#inBookRes').textContent = count ?
            'وُجدت ' + E.toArabicDigits(count) + ' مرة. أغلق وابحث عن التظليل الأصفر.' : 'لا نتيجة لهذه العبارة.';
          if (count) setTimeout(function () {
            closeSheet();
            var m = null;
            if (paged && paged.virtual) {
              for (var pi = 0; pi < paged.pages.length && !m; pi++)
                m = paged.pages[pi].querySelector('mark');
            } else m = $('bookBody').querySelector('mark');
            if (m && paged) { var i = pagedIndexOf(m); if (i >= 0) gotoPaged(i); }
            else if (m) m.scrollIntoView({ block: 'center' });
          }, 700);
        };
      });
  };
  function clearMarks() {
    var roots = paged && paged.virtual ? paged.pages : [$('bookBody')];
    roots.forEach(function (root) {
      root.querySelectorAll('mark').forEach(function (m) {
        m.replaceWith(document.createTextNode(m.textContent));
      });
    });
  }
  function highlight(q) {
    var count = 0;
    var nodes = [];
    var roots = paged && paged.virtual ? paged.pages : [$('bookBody')];
    roots.forEach(function (root) {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) if (walker.currentNode.nodeValue.indexOf(q) >= 0) nodes.push(walker.currentNode);
    });
    nodes.forEach(function (node) {
      var frag = document.createDocumentFragment(), rest = node.nodeValue, idx;
      while ((idx = rest.indexOf(q)) >= 0) {
        frag.appendChild(document.createTextNode(rest.slice(0, idx)));
        var m = document.createElement('mark'); m.textContent = q; frag.appendChild(m);
        rest = rest.slice(idx + q.length); count++;
      }
      frag.appendChild(document.createTextNode(rest));
      node.parentNode.replaceChild(frag, node);
    });
    return count;
  }

  /* ---------- التصحيح (المرحلة الرابعة) ---------- */
  var editing = false;
  /* 1.24: مربع التصحيح لفقرة واحدة في صفحة واحدة؛ يُزال عند
     التقليب وإغلاق الوضع فلا يظهر على الصفحات الأخرى */
  function clearEditTarget() {
    $('bookBody').querySelectorAll('.edit-target').forEach(function (e) {
      e.classList.remove('edit-target');
    });
  }
  /* 1.25: إغلاق وضع التصحيح كليًا — كان الحفظ يبقيه مفعّلًا
     فكل نقرة على أي موضع كتابة تخرج ورقة «تصحيح الفقرة» */
  function exitEditMode() {
    editing = false;
    $('bookBody').classList.remove('editing');
    $('rEdit').classList.remove('on');
    /* يعيد الصفحة لوضعها فورًا: لا سحب معلّق ولا تجميد،
       ويزيل مربع التصحيح من كل الصفحات */
    clearEditTarget(); pagedSwipe = null; if (paged) layoutPaged();
  }
  $('rEdit').onclick = function () {
    if (editing) { exitEditMode(); toast('أُغلق وضع التصحيح'); return; }
    editing = true;
    $('bookBody').classList.add('editing');
    this.classList.add('on');
    toast('وضع التصحيح: انقر فقرة أو أبياتًا أو تعليق صورة لتعديلها، والتمرير يقلّب الصفحات');
  };
  $('bookBody').addEventListener('click', function (ev) {
    if (!editing) return;
    /* تمريرة تقليب أو سحب انتهى للتو: لا تفتح ورقة التصحيح */
    if (Date.now() < suppressClickUntil) return;
    /* 1.36: تعليق الصورة والأبيات تُصحَّح كنقرة الفقرة — قصيدة
       الكاتب كلها في تعليق صورة فلا تفتح نقرتها شيئًا (لقطة Hilal) */
    var el = ev.target.closest('p,.verse,h2,figcaption');
    if (!el || el.closest('.toc')) return;
    clearEditTarget();
    el.classList.add('edit-target');
    var isCap = el.tagName === 'FIGCAPTION';
    var isVerse = el.classList.contains('verse');
    /* نص التعليق كاملًا بأسطره، والأبيات بيتًا في كل سطر
       لا سطرًا واحدًا مدمجًا */
    var original = isCap
      ? el.textContent.trim()
      : isVerse
        ? Array.prototype.map.call(el.querySelectorAll('span'), function (sp) {
            return sp.textContent.replace(/\s+/g, ' ').trim();
          }).filter(Boolean).join('\n')
        : el.textContent.replace(/\s+/g, ' ').trim();
    var head = isCap ? 'تصحيح تعليق الصورة' : isVerse ? 'تصحيح الأبيات' : 'تصحيح الفقرة';
    openSheet('<h3>' + head + '</h3><textarea id="fixText"' +
      (isCap || isVerse ? ' style="min-height:180px;line-height:1.9"' : '') + '>' +
      E.esc(original) + '</textarea>' +
      '<div class="row" style="padding:0"><button class="btn" id="fixSave">حفظ التصحيح</button>' +
      '<button class="btn alt" id="fixShare">مشاركة النسخة المصحّحة</button></div>',
      function (sheet) {
        sheet.querySelector('#fixSave').onclick = function () {
          var txt = sheet.querySelector('#fixText').value.trim();
          if (!txt) return;
          if (isCap) {
            /* أسطر التعليق تبقى كما كتبها */
            el.textContent = txt;
          } else if (isVerse) {
            el.innerHTML = txt.split('\n').map(function (ln) {
              return '<span>' + E.esc(ln.trim()) + '</span>';
            }).join('');
          } else {
            var num = el.querySelector('.num');
            el.innerHTML = (num ? '<span class="num">' + E.esc(num.textContent) + '</span> ' : '') +
              E.esc(txt.replace(/^﴿[٠-٩]+﴾\s*/, ''));
          }
          persistOverride();
          closeSheet();
          /* الحفظ ينهي التصحيح: لا ورقة تخرج من نقرة عادية بعده،
             ولتصحيح آخر يُفتح الوضع من جديد بزر «تصحيح» (1.25) */
          exitEditMode();
          toast('حُفظ التصحيح في نسختك من الكتاب وأُغلق وضع التصحيح');
        };
        sheet.querySelector('#fixShare').onclick = function () {
          persistOverride();
          saveFile(cur.title + ' - مصحّح.html', 'text/html', textToBase64(cur.html), true);
        };
      });
  });
  function persistOverride() {
    clearMarks();
    reattachAllPages(); /* النسخة المصحّحة من الكتاب كله لا النافذة */
    var clone = $('bookBody').cloneNode(true);
    if (paged) layoutPaged();
    clone.querySelectorAll('style').forEach(function (s) { s.remove(); });
    /* أغلفة صفحات كتاب الكاتب وأرقامها عرض قراءة فقط، لا تُحفظ في النسخة */
    clone.querySelectorAll('.wpage-num').forEach(function (s) { s.remove(); });
    clone.querySelectorAll('.edit-target').forEach(function (s) {
      s.classList.remove('edit-target');
    });
    ['.wpage-scale', '.wpage-fit', '.wpage'].forEach(function (sel) {
      clone.querySelectorAll(sel).forEach(function (p) {
        while (p.firstChild) p.parentNode.insertBefore(p.firstChild, p);
        p.remove();
      });
    });
    /* فقرة قُسّمت على صفحتين للتصفيح (1.53) تعود فقرة واحدة في
       النسخة المحفوظة، والأبيات المقسّمة تعود مجموعة واحدة */
    clone.querySelectorAll('[data-cont]').forEach(function (c) {
      var prev = c.previousElementSibling;
      if (!prev) { c.removeAttribute('data-cont'); return; }
      if (c.tagName === 'P') prev.innerHTML += ' ' + c.innerHTML;
      else while (c.firstChild) prev.appendChild(c.firstChild);
      c.remove();
    });
    var doc = new DOMParser().parseFromString(cur.html, 'text/html');
    var style = doc.querySelector('style');
    var corrected = '<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + E.esc(cur.title) + '</title>' +
      '<style>' + (style ? style.textContent : E.bookCSS(settings.readTheme)) + '</style></head><body>' +
      clone.innerHTML + '</body></html>';
    if (blobOK() && blobPut(overrideBlob(cur.id), corrected))
      overrides[cur.id] = true;
    else overrides[cur.id] = corrected;
    persistOverrides();
    cur.html = corrected;
  }

  /* ---------- القراءة الصوتية ---------- */
  var ttsQueue = [], ttsOn = false;
  function stopTts() {
    ttsOn = false; ttsQueue = [];
    if (window.Android && Android.ttsStop) Android.ttsStop();
    if (window.speechSynthesis) speechSynthesis.cancel();
    $('rTts').textContent = 'استماع'; $('rTts').classList.remove('on');
  }
  function speakNext() {
    if (!ttsOn || !ttsQueue.length) { stopTts(); return; }
    var text = ttsQueue.shift();
    if (bridgeCall('ttsSpeak', [text], function () { speakNext(); })) return;
    if (window.speechSynthesis) {
      var u = new SpeechSynthesisUtterance(text); u.lang = 'ar-SA';
      u.onend = speakNext; u.onerror = speakNext;
      speechSynthesis.speak(u);
    } else { stopTts(); toast('القراءة الصوتية غير متاحة في هذا الجهاز'); }
  }
  /* نص الاستماع: فقرات وشعر وعناوين صفحات وتعليقات صور — قصيدة
     الكاتب قد تكون كلها في تعليق صورة فلا يجدها بحث الفقرات وحده
     فيقول «لا نص» والصفحة مليئة (لقطة Hilal «لا تتبع النفس») */
  function ttsTextOf(el) {
    var t;
    if (el.classList && el.classList.contains('verse')) {
      var lines = [];
      el.querySelectorAll('span').forEach(function (sp) {
        var x = sp.textContent.replace(/\s+/g, ' ').trim();
        if (x) lines.push(x);
      });
      t = lines.join('، ');
    } else t = el.textContent.replace(/[✦✧❁◆◇]/g, ' ').replace(/\s+/g, ' ').trim();
    return t;
  }
  $('rTts').onclick = function () {
    if (ttsOn) { stopTts(); return; }
    var paras = [];
    if (paged) {
      /* نمط الصفحات: نص الصفحة الحالية ثم ما بعدها بترتيبها،
         والفهرس يُتخطى؛ لا «لا نص» إلا إن خلت الحالية وما بعدها */
      for (var i = paged.idx; i < paged.pages.length; i++) {
        var page = paged.pages[i];
        if (page.querySelector('.toc')) continue;
        page.querySelectorAll('.cover h1,.cover .author,h2:not(.toc-title),p,.verse,figcaption')
          .forEach(function (el) {
            var t = ttsTextOf(el);
            if (t) paras.push(t);
          });
      }
    } else {
      $('bookBody').querySelectorAll('h2:not(.toc-title),p,.verse,figcaption')
        .forEach(function (el) {
          if (el.getBoundingClientRect().bottom > 0) {
            var t = ttsTextOf(el);
            if (t) paras.push(t);
          }
        });
    }
    if (!paras.length) { toast('لا نص للقراءة هنا'); return; }
    ttsQueue = paras; ttsOn = true;
    this.textContent = 'إيقاف'; this.classList.add('on');
    toast('تُقرأ الفقرات من موضعك الحالي');
    speakNext();
  };

  /* ---------- التصدير ---------- */
  function domToBook() {
    var chapters = [], curCh = null;
    /* صفحات القارئ أغلفة عرض: التصدير يقرأ وحداتها بترتيبها،
       وتكملة فقرة مقسّمة تلتحق بفقرتها (1.53) */
    var nodes = [];
    var scales = paged ? paged.pages.map(function (pg) {
      return pg.querySelector('.wpage-scale');
    }).filter(Boolean)
      : Array.prototype.slice.call($('bookBody').querySelectorAll('.wpage-scale'));
    scales.forEach(function (sc) {
      Array.prototype.slice.call(sc.children).forEach(function (n) {
        if (n.dataset && n.dataset.cont && nodes.length &&
            nodes[nodes.length - 1].tagName === n.tagName) {
          var merged = nodes[nodes.length - 1].cloneNode(true);
          if (n.tagName === 'P') merged.innerHTML += ' ' + n.innerHTML;
          else Array.prototype.slice.call(n.children).forEach(function (c) {
            merged.appendChild(c.cloneNode(true));
          });
          nodes[nodes.length - 1] = merged;
        } else nodes.push(n);
      });
    });
    if (!nodes.length)
      nodes = Array.prototype.slice.call($('bookBody').childNodes);
    nodes.forEach(function (node) {
      if (node.nodeType !== 1) return;
      if (node.classList && (node.classList.contains('cover') || node.classList.contains('toc') || node.classList.contains('end'))) return;
      if (node.tagName === 'H2' && !(node.classList &&
          node.classList.contains('toc-title'))) {
        curCh = { title: node.textContent.replace(/✦/g, '').trim(), blocks: [] };
        chapters.push(curCh); return;
      }
      if (!curCh) { curCh = { title: 'بداية الكتاب', blocks: [] }; chapters.push(curCh); }
      if (node.classList && node.classList.contains('verse')) {
        var lines = [];
        node.querySelectorAll('span').forEach(function (s) {
          lines.push(s.textContent.split('❁').map(function (x) { return x.trim(); }));
        });
        curCh.blocks.push({ type: 'verse', lines: lines });
      } else if (node.tagName === 'P') {
        var num = node.querySelector('.num'), isnad = node.querySelector('.isnad');
        if (num) {
          var n = parseInt(num.textContent.replace(/[﴿﴾٠-٩]/g, function (d) {
            return '٠١٢٣٤٥٦٧٨٩'.indexOf(d) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(d) : '';
          }), 10);
          var text = node.textContent.replace(num.textContent, '').trim();
          if (isnad) text = text.replace(isnad.textContent, '').trim();
          curCh.blocks.push({ type: 'hadith', num: n || 0, isnad: isnad ? isnad.textContent.trim() : '', text: text });
        } else curCh.blocks.push({ type: 'p', text: node.textContent.trim() });
      }
    });
    var meta = allBooks().filter(function (b) { return b.id === cur.id; })[0] || {};
    return { title: cur.title, author: meta.author || '', kicker: 'مِن عُيونِ الكتب', note: 'نُسخة مُنضَّدة بحُلّة الكتاب', chapters: chapters.filter(function (c) { return c.blocks.length; }) };
  }
  $('rExport').onclick = function () {
    openSheet('<h3>تصدير «' + E.esc(cur.title) + '»</h3>' +
      '<div class="item" data-act="pdf">PDF — طباعة/حفظ بصفحة A5</div>' +
      '<div class="item" data-act="epub">EPUB — لقارئات الكتب</div>' +
      '<div class="item" data-act="html">HTML — مشاركة الملف</div>' +
      '<div class="item" data-act="txt">نص عادي — مشاركة</div>',
      function (sheet) {
        sheet.querySelectorAll('.item').forEach(function (it) {
          it.onclick = function () {
            closeSheet();
            var act = it.dataset.act;
            if (act === 'pdf') {
              /* كتاب الكاتب يُطبع كما نُضّد بالضبط، ونسخته القديمة تتصلح قواعد طباعتها (1.22) */
              var html = isWriterBook() ? E.printFitHTML(cur.html)
                : E.renderBookHTML(domToBook(), settings.readTheme);
              /* تصدير PDF من القارئ بمسار مجلد الحفظ المحفوظ نفسه (1.50) */
              toast('جارٍ حفظ «' + cur.title + '» بصيغة PDF…');
              if (!bridgeCall('saveHtmlPdf', [html, cur.title], function (ok, msg) { toast(msg); })) {
                var w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print();
              }
            } else if (act === 'epub') {
              var bytes = EP.buildEpub(domToBook(), settings.readTheme);
              saveFile(cur.title + '.epub', 'application/epub+zip', EP.toBase64(bytes), true);
            } else if (act === 'html') {
              saveFile(cur.title + '.html', 'text/html',
                textToBase64(isWriterBook() ? E.printFitHTML(cur.html) : cur.html), true);
            } else if (act === 'txt') {
              saveFile(cur.title + '.txt', 'text/plain', textToBase64(E.bookToText(domToBook())), true);
            }
          };
        });
      });
  };

  /* ---------- الورقة السفلية ---------- */
  function openSheet(html, bind) {
    var s = $('sheet'); s.innerHTML = html; s.classList.add('on');
    $('scrim').classList.add('on');
    if (bind) bind(s);
  }
  function closeSheet() {
    $('sheet').classList.remove('on'); $('scrim').classList.remove('on');
    /* إغلاق ورقة التحويل بالخلفية أو الرجوع كزر «إخفاء»: يبقى
       التحويل يعمل في الخلفية بشريطه الظاهر وإلغائه */
    if (typeof ocrConverting !== 'undefined' && ocrConverting &&
        ocrConverting.sheetOpen) {
      ocrConverting.sheetOpen = false;
      ocrConverting.background = true;
      showOcrBgBar(ocrConverting);
    }
    if (typeof wsDownloading !== 'undefined' && wsDownloading &&
        wsDownloading.sheetOpen) {
      wsDownloading.sheetOpen = false;
      wsDownloading.background = true;
      showDlBgBar(wsDownloading);
    }
  }
  $('scrim').onclick = closeSheet;

  /* ---------- المرحلة الثانية: نص نظيف ---------- */
  /* عيب 1.42 (لقطات Hilal، بحث «النحو»): البحث كان يعيد صفحات فرعية
     قصيرة وفهارس، والضغط ينزّل تلك الصفحة وحدها، وتنظيف الويكي كان
     يحذف كل قالب {{...}} ومنه قالب الأبيات الذي فيه متن القصيدة،
     فخرج غلاف وفهرس «بداية الكتاب» بلا متن. الآن: النتائج تُجمَع تحت
     كتابها الأم، والضغط ينزّل الكتاب كاملًا بصفحاته الفرعية كلها
     فصولًا، والقوالب النصية (أبيات/شعر/اقتباس) يُحفظ متنها. */
  var WS_DROP_TEMPLATES = ['ترويسة', 'معلومات كتاب', 'معلومات', 'رأس', 'تذييل',
    'ملاحظات', 'مصادر', 'مراجع', 'قائمة مراجع', 'شريط بوابات', 'بوابة', 'توضيح',
    'تنبيه', 'صيانة', 'تصنيف', 'مؤلف', 'كاتب', 'شاعر', 'صفحة مؤلف', 'بيانات',
    'فهرس', 'محتويات', 'قائمة محتويات', 'تنقل', 'السابق', 'التالي', 'جزء',
    'مجلد', 'رقم صفحة', 'رابط', 'روابط', 'خارجية', 'مقالة', 'تحويلة'];
  var WS_POEM_TEMPLATES = ['أبيات', 'ابيات', 'شعر', 'قصيدة', 'قصيده', 'بيت',
    'نظم', 'أبيات شعرية', 'شطر', 'موشح', 'زجل'];
  var WS_KEEP_PARAMS = ['صدر', 'عجز', 'نص', 'محتوى', 'بيت', 'أبيات', 'شعر'];
  function splitTemplateParams(s) {
    var parts = [], depth = 0, cur = '';
    for (var i = 0; i < s.length; i++) {
      var two = s.substr(i, 2);
      if (two === '[[' || two === '{{') { depth++; cur += two; i++; continue; }
      if (two === ']]' || two === '}}') { depth = Math.max(0, depth - 1); cur += two; i++; continue; }
      if (s[i] === '|' && depth === 0) { parts.push(cur); cur = ''; continue; }
      cur += s[i];
    }
    parts.push(cur);
    return parts;
  }
  function templateText(inner) {
    var parts = splitTemplateParams(inner);
    var name = (parts[0] || '').trim().replace(/^قالب\s*:\s*/, '');
    var norm = name.replace(/\s+/g, ' ');
    var i, kv, key, val;
    for (i = 0; i < WS_DROP_TEMPLATES.length; i++)
      if (norm === WS_DROP_TEMPLATES[i] || norm.indexOf(WS_DROP_TEMPLATES[i] + ' ') === 0)
        return '';
    var poem = WS_POEM_TEMPLATES.indexOf(norm) >= 0;
    var kept = [];
    for (i = 1; i < parts.length; i++) {
      val = parts[i].trim();
      kv = val.match(/^([^=|]{1,24})\s*=\s*([\s\S]*)$/);
      if (kv && !/^\d+$/.test(kv[1].trim())) {
        key = kv[1].trim();
        if (WS_KEEP_PARAMS.indexOf(key) < 0) continue; /* بيانات وصفية لا متن */
        val = kv[2].trim();
      } else if (kv) val = kv[2].trim();
      if (!val || !/[؀-ۿ]/.test(val)) continue;
      if (/^(https?:)?\/\//.test(val) || /\.(jpg|png|gif|svg|ogg|mp3)$/i.test(val)) continue;
      kept.push(val);
    }
    if (!kept.length) return '';
    if (poem) {
      return '\n' + kept.join('\n').split('\n').map(function (l) {
        return l.trim().replace(/\s+\*\s+/g, ' *** ');
      }).filter(Boolean).join('\n') + '\n';
    }
    /* قالب تنسيق/اقتباس: متنُه أطول معاملاته، والباقي نسبة أو مصدر */
    kept.sort(function (a, b) { return b.length - a.length; });
    return kept[0];
  }
  function cleanWikitext(t) {
    var s = String(t || '');
    s = s.replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<ref[^>]*\/>/g, '')
      .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
      .replace(/<references[^>]*\/>/g, '')
      .replace(/<poem[^>]*>([\s\S]*?)<\/poem>/g, function (m, inner) {
        return '\n' + inner.split('\n').map(function (l) {
          return l.trim().replace(/\s+\*\s+/g, ' *** ');
        }).filter(Boolean).join('\n') + '\n';
      })
      .replace(/<br\s*\/?>/g, '\n');
    /* القوالب من الداخل إلى الخارج حتى لا يضيع متن قالب متداخل */
    for (var pass = 0; pass < 24; pass++) {
      var next = s.replace(/\{\{([^{}]*)\}\}/g, function (m, inner) {
        return templateText(inner);
      });
      if (next === s) break;
      s = next;
    }
    s = s.replace(/\{\{[\s\S]*?\}\}/g, '')
      /* جداول: تُحذف علاماتها ويبقى نص خلاياها */
      .replace(/^\{\|.*$/gm, '').replace(/^\|\}.*$/gm, '')
      .replace(/^\|-.*$/gm, '')
      .replace(/^[|!]\s*/gm, '')
      .replace(/\|\|/g, '\n').replace(/!!/g, '\n')
      .replace(/__[^_\s]+__/g, '')
      .replace(/\[\[\s*(?:تصنيف|ملف|صورة|Category|File|Image)\s*:[^\]]*\]\]/gi, '')
      .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
      .replace(/\[https?:\/\/\S+\s*([^\]]*)\]/g, '$1')
      .replace(/'{2,}/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/^==+\s*(.+?)\s*==+$/gm, '## $1')
      .replace(/^\*+\s+/gm, '')
      .replace(/^#+\s+/gm, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n');
    return s.trim();
  }
  /* روابط الصفحات الفرعية في صفحة الكتاب الأم بترتيب فهرسه */
  function subpageLinks(raw, root) {
    var out = [], seen = {}, re = /\[\[\s*([^\]|#]+)/g, m;
    while ((m = re.exec(String(raw || '')))) {
      var title = m[1].trim().replace(/_/g, ' ');
      if (title.indexOf(root + '/') === 0 && !seen[title]) {
        seen[title] = 1; out.push(title);
      }
    }
    return out;
  }
  /* تجميع نتائج البحث تحت الكتاب الأم: الصفحة الفرعية لا تُعرض وحدها
     قصيرةً، بل كتابها كاملًا أولًا بمجموع صفحاته الظاهرة وكلماتها */
  function groupWikisourceHits(hits, q) {
    var groups = {}, order = [];
    hits.forEach(function (h) {
      var root = String(h.title).split('/')[0].trim();
      if (!groups[root]) {
        groups[root] = { root: root, hits: [], words: 0, rootHit: false };
        order.push(groups[root]);
      }
      groups[root].hits.push(h);
      groups[root].words += +h.wordcount || 0;
      if (h.title === root) groups[root].rootHit = true;
    });
    function rank(g) {
      if (g.root === q) return 0;
      if (g.root.indexOf(q) === 0) return 1;
      if (g.root.indexOf(q) >= 0) return 2;
      return g.rootHit ? 3 : 4;
    }
    order.sort(function (a, b) {
      return rank(a) - rank(b) || b.words - a.words;
    });
    return order;
  }
  function wsApi(params) {
    return 'https://ar.wikisource.org/w/api.php?format=json&formatversion=2&' + params;
  }
  function fetchJson(url, cb) {
    fetchText(url, function (ok, text) {
      if (!ok) { cb(null); return; }
      try { cb(JSON.parse(text)); } catch (e) { cb(null); }
    });
  }
  /* متن صفحات بأسمائها دفعة واحدة: خريطة اسم -> ويكي خام */
  function fetchWikisourcePages(titles, cb) {
    if (!titles.length) { cb({}); return; }
    var url = wsApi('action=query&prop=revisions&rvprop=content&rvslots=main' +
      '&redirects=1&titles=' + titles.map(encodeURIComponent).join('|'));
    fetchJson(url, function (data) {
      var map = {};
      var pages = data && data.query && data.query.pages || [];
      pages.forEach(function (p) {
        var raw = p.revisions && p.revisions[0] && p.revisions[0].slots &&
          p.revisions[0].slots.main && p.revisions[0].slots.main.content;
        if (raw != null) map[p.title] = raw;
      });
      var redirs = data && data.query && data.query.redirects || [];
      redirs.forEach(function (r) { if (map[r.to] != null) map[r.from] = map[r.to]; });
      cb(map);
    });
  }
  /* كل الصفحات الفرعية تحت الكتاب الأم من واجهة ويكي مصدر */
  function fetchSubpageTitles(root, cb) {
    var titles = [], cont = '', rounds = 0;
    (function next() {
      var url = wsApi('action=query&list=allpages&apnamespace=0&aplimit=500' +
        '&apprefix=' + encodeURIComponent(root + '/') +
        (cont ? '&apcontinue=' + encodeURIComponent(cont) : ''));
      fetchJson(url, function (data) {
        var list = data && data.query && data.query.allpages || [];
        list.forEach(function (p) { titles.push(p.title); });
        cont = data && data.continue && data.continue.apcontinue || '';
        if (cont && ++rounds < 4) next(); else cb(titles);
      });
    })();
  }
  function naturalTitleKey(t) {
    return String(t).replace(/[٠-٩]/g, function (d) {
      return '٠١٢٣٤٥٦٧٨٩'.indexOf(d);
    }).replace(/\d+/g, function (n) {
      return ('0000000000' + n).slice(-10);
    });
  }
  function addBookToLibrary(book, existingId) {
    var html = E.renderBookHTML(book, settings.readTheme);
    var old = existingId && userBooks.filter(function (b) { return b.id === existingId; })[0];
    if (old) { /* إعادة تنضيد المسودة نفسها تحدّث نسختها لا تكرّرها */
      old.title = book.title; old.author = book.author; setBookHtml(old, html);
      /* نسخة تصحيح قديمة لا تتغلب على التنضيد الجديد (1.30):
         كانت تُفتح بدل الجديدة فيظهر لون ونص ما قبل التعديل */
      if (overrides[old.id]) clearOverride(old.id);
      persistBooks(); renderLibrary(); return old.id;
    }
    var id = 'u' + Date.now().toString(36);
    var entry = { id: id, title: book.title, author: book.author };
    setBookHtml(entry, html);
    userBooks.unshift(entry);
    persistBooks();
    renderLibrary();
    return id;
  }
  $('wsGo').onclick = function () {
    var q = $('wsQuery').value.trim();
    if (!q) { toast('اكتب اسم الكتاب أولًا'); return; }
    $('wsResults').innerHTML = '<div class="spin">جارٍ البحث في ويكي مصدر…</div>';
    var url = wsApi('action=query&list=search&srnamespace=0&srlimit=50' +
      '&srprop=wordcount&srsearch=' + encodeURIComponent(q));
    fetchJson(url, function (data) {
      var hits = data && data.query && data.query.search || [];
      if (!hits.length) {
        $('wsResults').innerHTML = '<p class="note">لا نتائج. جرّب اسمًا آخر أو اسم المؤلف.</p>';
        return;
      }
      var groups = groupWikisourceHits(hits, q);
      $('wsResults').innerHTML = groups.map(function (g, i) {
        var sub = g.hits.filter(function (h) { return h.title !== g.root; }).length;
        var desc;
        if (sub && g.hits.length > 1)
          desc = 'كتاب مقسّم صفحات — ظهرت ' + E.toArabicDigits(g.hits.length) +
            ' من صفحاته في النتائج، مجموع كلماتها ' + E.toArabicDigits(g.words) +
            ' — انقر لتنزيل الكتاب كاملًا بصفحاته كلها';
        else if (sub)
          desc = 'صفحة من هذا الكتاب — انقر لتنزيل الكتاب كاملًا بصفحاته كلها';
        else
          desc = E.toArabicDigits(g.words) + ' كلمة — انقر للتنزيل والتنضيد';
        return '<div class="card result" data-i="' + i + '"><div class="t">' +
          E.esc(g.root) + '</div><div class="d">' + desc + '</div></div>';
      }).join('');
      $('wsResults').querySelectorAll('.result').forEach(function (el) {
        el.onclick = function () { downloadWikisource(groups[+el.dataset.i].root); };
      });
    });
  };
  /* 1.73 عيب Hilal: تنزيل كتاب من «نص نظيف» علّق التطبيق ولا
     مسار يفتح. التنزيل نفسه كان دفعات، لكن ما بعده كتلة متزامنة
     واحدة: تنظيف ويكي كل الصفحات، وتحليل النص، وتجميع HTML،
     والحفظ، ثم فتح الكتاب مصفّحًا كله — فتجمّد هاتفه الضعيف.
     الآن كالتحويل: ورقة تقدم بزر «إخفاء» يعمل في الخلفية بشريط
     ظاهر وإلغاء، وكل خطوة دفعات متنازلة للواجهة، والنهاية
     إضافة لمكتبتي بإشعار لا فتح مصفّح دفعة واحدة. */
  var wsDownloading = null;
  function setDlLabel(job, msg, pct) {
    job.labelText = msg;
    if (typeof pct === 'number') job.pct = pct;
    var label = $('dlProgLabel'), bar = $('dlProgBar');
    if (label && job.sheetOpen) label.textContent = msg;
    if (bar && job.sheetOpen && typeof job.pct === 'number')
      bar.style.width = job.pct + '%';
    var bg = $('dlBgLabel');
    if (bg && job.background && wsDownloading === job)
      bg.textContent = 'تنزيل «' + job.title + '» في الخلفية — ' + msg;
    var mini = $('dlBgMini');
    if (mini && job.background && job.barHidden && wsDownloading === job)
      mini.textContent = 'تنزيل جارٍ' + (job.pct
        ? ' · ' + E.toArabicDigits(job.pct) + '٪' : '');
    var box = $('wsResults');
    if (box && !job.background) box.innerHTML =
      '<div class="spin">' + E.esc(msg) + '</div>';
  }
  function hideDlBgBar() {
    $('dlBgBar').style.display = 'none';
    $('dlBgMini').style.display = 'none';
  }
  function hideDlBarOnly(job) {
    job.barHidden = true;
    $('dlBgBar').style.display = 'none';
    var mini = $('dlBgMini');
    mini.textContent = 'تنزيل جارٍ' + (job.pct
      ? ' · ' + E.toArabicDigits(job.pct) + '٪' : '');
    mini.onclick = function () { showDlBgBar(job); };
    mini.style.display = 'block';
    toast('أُخفي الشريط والتنزيل يكمل؛ انقر «تنزيل جارٍ» لإعادته');
  }
  function showDlBgBar(job) {
    job.barHidden = false;
    $('dlBgMini').style.display = 'none';
    $('dlBgLabel').textContent = 'تنزيل «' + job.title +
      '» في الخلفية — ' + (job.labelText || 'يبدأ التنزيل…');
    var showBtn = $('dlBgShow'), hideBtn = $('dlBgHide'),
        cancelBtn = $('dlBgCancel');
    showBtn.textContent = 'إظهار'; showBtn.style.display = '';
    hideBtn.textContent = 'إخفاء'; hideBtn.style.display = '';
    cancelBtn.textContent = 'إلغاء التنزيل'; cancelBtn.style.display = '';
    showBtn.onclick = function () { showDlSheet(job); };
    hideBtn.onclick = function () { hideDlBarOnly(job); };
    cancelBtn.onclick = function () { cancelDownload(job); };
    $('dlBgBar').style.display = 'flex';
  }
  function showDlNotice(msg, goLibrary) {
    $('dlBgMini').style.display = 'none';
    $('dlBgHide').style.display = 'none';
    $('dlBgLabel').textContent = msg;
    var showBtn = $('dlBgShow'), cancelBtn = $('dlBgCancel');
    if (goLibrary) {
      showBtn.textContent = 'مكتبتي'; showBtn.style.display = '';
      showBtn.onclick = function () {
        hideDlBgBar(); renderLibrary(); show('home');
      };
    } else showBtn.style.display = 'none';
    cancelBtn.textContent = 'إغلاق'; cancelBtn.style.display = '';
    cancelBtn.onclick = hideDlBgBar;
    $('dlBgBar').style.display = 'flex';
  }
  function cancelDownload(job) {
    job.cancelled = true;
    setDlLabel(job, 'جارٍ إلغاء التنزيل…');
  }
  function finishDlCancel(job) {
    var wasBg = job.background, wasSheet = job.sheetOpen;
    if (wsDownloading === job) wsDownloading = null;
    job.sheetOpen = false; job.background = false;
    if (wasSheet) closeSheet();
    hideDlBgBar();
    $('wsResults').innerHTML =
      '<p class="note">أُلغي تنزيل «' + E.esc(job.title) + '».</p>';
    toast('أُلغي التنزيل');
    if (wasBg) showDlNotice('أُلغي تنزيل «' + job.title + '»', false);
  }
  function showDlSheet(job) {
    job.background = false; job.sheetOpen = true;
    hideDlBgBar();
    openSheet('<h3>جارٍ تنزيل «' + E.esc(job.title) + '»</h3>' +
      '<div class="ocrprog"><i id="dlProgBar" style="width:' +
      (job.pct || 0) + '%"></i></div>' +
      '<p class="note" id="dlProgLabel" style="padding:0">' +
      E.esc(job.labelText || 'يبدأ التنزيل…') + '</p>' +
      '<p class="note" style="padding:0">«إخفاء» يخفي هذه الورقة ويترك ' +
      'التنزيل والتنضيد يعملان في الخلفية أثناء استعمالك التطبيق، ' +
      'ويُضاف الكتاب تلقائيًا إلى مكتبتك عند اكتماله.</p>' +
      '<div class="row" style="padding:0">' +
      '<button class="btn" id="dlHide">إخفاء</button>' +
      '<button class="btn alt" id="dlCancel">إلغاء التنزيل</button></div>',
      function (sheet) {
        sheet.querySelector('#dlHide').onclick = function () {
          job.background = true; job.sheetOpen = false;
          closeSheet(); showDlBgBar(job);
          toast('يعمل التنزيل في الخلفية؛ استعمل التطبيق كما تشاء');
        };
        sheet.querySelector('#dlCancel').onclick = function () {
          cancelDownload(job);
        };
      });
  }
  function newDlJob(title) {
    if (wsDownloading) { showDlSheet(wsDownloading); return null; }
    var job = { title: title, cancelled: false, background: false,
      sheetOpen: false, barHidden: false, labelText: '', pct: 0 };
    wsDownloading = job;
    showDlSheet(job);
    return job;
  }
  /* تنضيد النص المنزّل وحفظه دفعات متنازلة، وإشعار عند الإضافة */
  function finishDownloadBook(job, text, author, extraMsg, firstChapter) {
    var cancelled = function () { return job.cancelled; };
    var entry = null;
    var abort = function () {
      if (entry) blobDelete(bookBlob(entry.id));
      finishDlCancel(job);
    };
    setDlLabel(job, 'جارٍ بناء فصول الكتاب…', 90);
    E.parseTextAsync(text, { title: job.title, author: author,
      firstChapter: firstChapter || 'بداية الكتاب' },
      cancelled, null, function (book) {
      if (!book || job.cancelled) { abort(); return; }
      setDlLabel(job, 'جارٍ تجميع صفحات الكتاب المنضّد…', 94);
      E.renderBookHTMLAsync(book, settings.readTheme, cancelled, null,
        function (html) {
        if (!html || job.cancelled) { abort(); return; }
        var waits = 0;
        var saveStep = function () {
          if (job.cancelled) { abort(); return; }
          if (migrationQueue.length && waits++ < 600) {
            setDlLabel(job, 'جارٍ حفظ الكتاب في مكتبتك…', 97);
            setTimeout(saveStep, 50);
            return;
          }
          setDlLabel(job, 'جارٍ حفظ الكتاب في مكتبتك…', 97);
          setTimeout(function () {
            if (job.cancelled) { abort(); return; }
            entry = { id: 'u' + Date.now().toString(36),
              title: book.title, author: book.author };
            setBookHtml(entry, html);
            setTimeout(function () {
              if (job.cancelled) { abort(); return; }
              userBooks.unshift(entry);
              persistBooks();
              setTimeout(function () {
                var wasBg = job.background, wasSheet = job.sheetOpen;
                if (wsDownloading === job) wsDownloading = null;
                job.sheetOpen = false; job.background = false;
                if (wasSheet) closeSheet();
                renderLibrary();
                $('wsResults').innerHTML = '<p class="note">أُضيف «' +
                  E.esc(job.title) + '» إلى مكتبتك منضّدًا.</p>';
                var msg = 'أُضيف «' + job.title + '» إلى مكتبتك منضّدًا' +
                  (extraMsg || '');
                if (wasBg) { showDlNotice(msg, true); toast(msg); }
                else { hideDlBgBar(); show('home'); toast(msg); }
              }, 0);
            }, 0);
          }, 0);
        };
        saveStep();
      });
    });
  }
  /* تنزيل الكتاب كاملًا: صفحته الأم وصفحاته الفرعية كلها فصولًا بترتيب
     فهرسه، لا صفحة الفهرس وحدها فارغة؛ والقصير حقًا يُعرض متنه كاملًا */
  function downloadWikisource(root) {
    var job = newDlJob(root);
    if (!job) return;
    setDlLabel(job, 'جارٍ تنزيل «' + root + '» كاملًا…', 2);
    fetchWikisourcePages([root], function (rootMap) {
      if (job.cancelled) { finishDlCancel(job); return; }
      var rawRoot = rootMap[root] || '';
      fetchSubpageTitles(root, function (subTitles) {
        if (job.cancelled) { finishDlCancel(job); return; }
        var seen = {}, ordered = [];
        subpageLinks(rawRoot, root).forEach(function (t) {
          if (!seen[t]) { seen[t] = 1; ordered.push(t); }
        });
        subTitles.slice().sort(function (a, b) {
          var ka = naturalTitleKey(a), kb = naturalTitleKey(b);
          return ka < kb ? -1 : ka > kb ? 1 : 0;
        }).forEach(function (t) {
          if (!seen[t]) { seen[t] = 1; ordered.push(t); }
        });
        var capped = ordered.length > 600;
        if (capped) ordered = ordered.slice(0, 600);
        var raws = {}, done = 0;
        (function batch() {
          if (job.cancelled) { finishDlCancel(job); return; }
          if (done >= ordered.length) { assemble(); return; }
          /* دفعات صغيرة متنازلة: تحليل JSON أربعين صفحة دفعة
             واحدة كان يجمّد الواجهة على هاتف ضعيف */
          var slice = ordered.slice(done, done + 10);
          setDlLabel(job, 'جارٍ تنزيل «' + root + '»: الصفحة ' +
            E.toArabicDigits(Math.min(done + slice.length, ordered.length)) +
            ' من ' + E.toArabicDigits(ordered.length) + '…',
            ordered.length ? Math.round(80 * done / ordered.length) : 80);
          fetchWikisourcePages(slice, function (map) {
            Object.keys(map).forEach(function (k) { raws[k] = map[k]; });
            done += slice.length;
            setTimeout(batch, 0);
          });
        })();
        function assemble() {
          var chapterNames = {};
          ordered.forEach(function (t) {
            chapterNames[t.slice(root.length + 1).replace(/\//g, ' — ')] = 1;
            chapterNames[t.slice(root.length + 1).split('/').pop()] = 1;
          });
          var rootText = cleanWikitext(rawRoot).split('\n').filter(function (l) {
            var t = l.trim().replace(/^##\s*/, '');
            return t && t !== root && !chapterNames[t] &&
              !/^(الفهرس|فهرس|المحتويات|محتويات الكتاب)$/.test(t);
          }).join('\n').trim();
          var parts = [], chapters = 0, idx = 0;
          if (rootText.length >= 200 || (!ordered.length && rootText))
            parts.push(rootText);
          /* تنظيف الويكي صفحة صفحة بنبضات متنازلة لا كتلة واحدة */
          (function cleanStep() {
            if (job.cancelled) { finishDlCancel(job); return; }
            var t0 = Date.now();
            while (idx < ordered.length && Date.now() - t0 < 30) {
              var t = ordered[idx++];
              var clean = cleanWikitext(raws[t] || '');
              delete raws[t];
              if (!clean) continue;
              chapters++;
              parts.push('## ' + t.slice(root.length + 1).replace(/\//g, ' — ') +
                '\n\n' + clean);
            }
            setDlLabel(job, 'جارٍ تنظيف صفحات الكتاب وتنضيدها: ' +
              E.toArabicDigits(idx) + ' من ' +
              E.toArabicDigits(ordered.length) + '…',
              ordered.length ? 80 + Math.round(9 * idx / ordered.length) : 89);
            if (idx < ordered.length) { setTimeout(cleanStep, 0); return; }
            var text = parts.join('\n\n').trim();
            parts = null;
            if (!text) {
              var wasBg = job.background, wasSheet = job.sheetOpen;
              if (wsDownloading === job) wsDownloading = null;
              job.sheetOpen = false; job.background = false;
              if (wasSheet) closeSheet();
              $('wsResults').innerHTML = '<p class="note">لا متن في «' +
                E.esc(root) + '» ولا في صفحاته الفرعية. جرّب عنوانًا آخر.</p>';
              if (wasBg) showDlNotice('لا متن في «' + root + '»', false);
              else hideDlBgBar();
              return;
            }
            finishDownloadBook(job, text, 'من ويكي مصدر',
              (chapters ? ' بفصوله ' + E.toArabicDigits(chapters) : '') +
              (capped ? ' — نُزّلت أول ٦٠٠ صفحة فرعية منه' : ''),
              chapters ? 'مقدمة الكتاب' : 'بداية الكتاب');
          })();
        }
      });
    });
  }
  window.HullatWikisource = {
    cleanWikitext: cleanWikitext,
    groupHits: groupWikisourceHits,
    subpageLinks: subpageLinks
  };

  $('openitiGo').onclick = function () {
    var url = $('openitiUrl').value.trim(), title = $('openitiTitle').value.trim();
    if (!/^https:\/\/raw\.githubusercontent\.com\/OpenITI\//.test(url)) {
      toast('الرابط يجب أن يكون ملفًا خامًا من مستودع OpenITI'); return;
    }
    if (!title) { toast('اكتب عنوان الكتاب'); return; }
    var job = newDlJob(title);
    if (!job) return;
    setDlLabel(job, 'جارٍ التنزيل والتنضيد…', 5);
    fetchText(url, function (ok, text) {
      if (job.cancelled) { finishDlCancel(job); return; }
      if (!ok || !text) {
        var wasBg = job.background, wasSheet = job.sheetOpen;
        if (wsDownloading === job) wsDownloading = null;
        job.sheetOpen = false; job.background = false;
        if (wasSheet) closeSheet();
        if (wasBg) showDlNotice('تعذّر تنزيل «' + title + '» من هذا الرابط', false);
        else { hideDlBgBar(); toast('تعذّر التنزيل من هذا الرابط'); }
        return;
      }
      finishDownloadBook(job, text, 'من OpenITI', '');
    });
  };

  /* ---------- المرحلة الثالثة والخامسة: صناعة كتاب ---------- */
  /* عدّاد نص الكتاب: أسطر وكلمات، حتى يعرف القارئ أن النص كامل لا مقطوع */
  function updateMkCount() {
    var ta = $('mkText'), el = $('mkCount');
    if (!ta || !el) return;
    var v = ta.value;
    if (!v.trim()) { el.textContent = 'النص فارغ'; return; }
    var lines = v.split('\n').filter(function (l) { return l.trim(); }).length;
    var words = v.split(/\s+/).filter(Boolean).length;
    el.textContent = E.toArabicDigits(lines) + ' سطرًا · ' +
      E.toArabicDigits(words) + ' كلمة';
  }
  /* وضع نص في المحرر وعرضه من أوله لا من وسطه (لقطة Hilal: أول سطر مقصوص) */
  function setMkText(v) {
    var ta = $('mkText');
    ta.value = v;
    ta.scrollTop = 0;
    try { ta.setSelectionRange(0, 0); } catch (e) {}
    updateMkCount();
  }
  $('mkText').addEventListener('input', updateMkCount);
  function makeBookFromForm() {
    var title = $('mkTitle').value.trim() || 'كتاب بلا عنوان';
    return E.parseText($('mkText').value, { title: title, author: $('mkAuthor').value.trim() });
  }
  $('mkImport').onclick = function () {
    if (bridgeCall('pickTextFile', [], function (ok, payload) {
      if (!ok) { toast(payload); return; }
      var data = JSON.parse(payload);
      setMkText(data.text);
      if (!$('mkTitle').value) $('mkTitle').value = data.name.replace(/\.[^.]+$/, '');
      toast('استُورد الملف: ' + data.name);
    })) return;
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,.md,text/plain';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      f.text().then(function (t) {
        setMkText(t);
        if (!$('mkTitle').value) $('mkTitle').value = f.name.replace(/\.[^.]+$/, '');
      });
    };
    inp.click();
  };
  $('mkOcr').onclick = function () {
    if (bridgeCall('pickImagesOcr', [], function (ok, payload) {
      if (!ok) { toast(payload); return; }
      var parsed = parseOcrPayload(payload);
      var corrected = correctOcrText(parsed.text, parsed.low);
      var curText = $('mkText').value;
      setMkText((curText ? curText + '\n\n' : '') + cleanOcrText(corrected.text));
      renderOcrReview(corrected.review);
      toast('قُرئت الصفحات' + (corrected.fixed ? ' وصُحّحت ' + E.toArabicDigits(corrected.fixed) + ' كلمة' : '') +
        '؛ راجع المشكوك فيه قبل الحفظ');
      show('make');
    })) { toast('اختر صور الصفحات؛ القراءة داخل هاتفك وقد تأخذ وقتًا'); return; }
    toast('قراءة الصور متاحة في تطبيق الهاتف');
  };
  $('mkPreview').onclick = function () {
    if (!$('mkText').value.trim()) { toast('أدخل نصًا أو استورده أولًا'); return; }
    var book = makeBookFromForm();
    var html = E.renderBookHTML(book, $('mkTheme').value);
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var style = doc.querySelector('style');
    $('mkPreviewBox').innerHTML = '<h2 class="sec"><span class="orn">✦</span> معاينة: ' +
      E.toArabicDigits(book.chapters.length) + ' فصلًا</h2><div id="previewBody" style="margin:0 8px;border:1.5px solid var(--gold);border-radius:14px;overflow:hidden">' +
      '<style>' + scopeCSS(style.textContent).replace(/#bookBody/g, '#previewBody') + '</style>' + doc.body.innerHTML + '</div>';
    $('mkPreviewBox').scrollIntoView();
  };
  $('mkSave').onclick = function () {
    if (!$('mkText').value.trim()) { toast('أدخل نصًا أو استورده أولًا'); return; }
    var book = makeBookFromForm();
    var prevRead = settings.readTheme; settings.readTheme = $('mkTheme').value;
    var id = addBookToLibrary(book);
    settings.readTheme = prevRead;
    toast('حُفظ «' + book.title + '» في مكتبتك');
    openBook(id);
  };
  /* إعادة ضبط «صناعة كتاب» بأمر Hilal (1.49): تفرّغ المحرر
     والعنوان والمؤلف وكلمات المراجعة والمعاينة وتعيد القالب
     لحالته الأولى، بتأكيد قبل المسح إن كان فيه نص، دون مساس
     بكتب المكتبة ولا مسودات «اكتب كتابك» */
  function resetMaker() {
    $('mkTitle').value = '';
    $('mkAuthor').value = '';
    $('mkTheme').value = 'desert';
    setMkText('');
    $('ocrReview').innerHTML = '';
    $('mkPreviewBox').innerHTML = '';
    toast('أُعيد ضبط صناعة الكتاب؛ المحرر فارغ كما بدأ');
  }
  $('mkReset').onclick = function () {
    var hasContent = $('mkText').value.trim() || $('mkTitle').value.trim() ||
      $('mkAuthor').value.trim() || $('ocrReview').innerHTML.trim() ||
      $('mkPreviewBox').innerHTML.trim();
    if (!hasContent) { resetMaker(); return; }
    openSheet('<h3>إعادة ضبط صناعة الكتاب؟</h3>' +
      '<p class="note" style="padding:0">سيُمسح النص والعنوان وكلمات ' +
      'المراجعة من هذا القسم ويعود فارغًا كما بدأ. كتب مكتبتك ' +
      'ومسودات «اكتب كتابك» لا تُمسّ.</p>' +
      '<div class="row" style="padding:0">' +
      '<button class="btn" id="mkResetYes">نعم، إعادة الضبط</button>' +
      '<button class="btn alt" id="mkResetNo">إلغاء</button></div>',
      function (sheet) {
        sheet.querySelector('#mkResetNo').onclick = closeSheet;
        sheet.querySelector('#mkResetYes').onclick = function () {
          closeSheet(); resetMaker();
        };
      });
  };

  /* ---------- الإعدادات ---------- */
  function applySettings() {
    document.body.className = 'theme-' + settings.theme;
    document.querySelectorAll('#themePick .theme').forEach(function (el) {
      el.classList.toggle('on', el.dataset.theme === settings.theme);
    });
    document.querySelectorAll('#readThemePick .theme').forEach(function (el) {
      el.classList.toggle('on', el.dataset.theme === settings.readTheme);
    });
    applyFontSize(settings.font, false);
    syncNightBtn();
    store.set('settings', settings);
  }
  document.querySelectorAll('#themePick .theme').forEach(function (el) {
    el.onclick = function () {
      settings.theme = el.dataset.theme; applySettings();
      toast('سمة التطبيق: ' + el.textContent + ' — صفحة القراءة لا تتغيّر');
    };
  });
  document.querySelectorAll('#readThemePick .theme').forEach(function (el) {
    el.onclick = function () {
      settings.readTheme = el.dataset.theme; applySettings();
      refreshReaderStyle();
      toast('سمة صفحة القراءة: ' + el.textContent + ' — التطبيق لا يتغيّر');
    };
  });
  $('fontRange').addEventListener('input', function () {
    applyFontSize(+this.value, true);
  });
  /* 1.69: القرصة صارت تكبير صفحة، فحجم الخط من المنزلق وحده؛
     عند انتهاء تحريكه يُعاد تصفيح غير الكاتب بقياسه الجديد مع
     بقاء موضعه، فلا تصغّره الملاءمة رجوعًا كما كان يحدث */
  $('fontRange').addEventListener('change', function () {
    if (typeof paged !== 'undefined' && paged && !paged.writer &&
        currentView === 'reader')
      setupPagedReader(true);
  });
  /* مجلد حفظ الكتب PDF (1.27): يُعرض الحالي في الإعدادات ويُغيَّر
     باختيار واحد يُحفظ بإذنه الدائم، فتُحفظ الكتب بعده تلقائيًا
     في المجلد نفسه دون منتقي في كل حفظ */
  function refreshSaveFolder() {
    var el = $('saveFolderName'); if (!el) return;
    var name = (window.Android && Android.getSaveFolderName) ?
      Android.getSaveFolderName() : '';
    el.textContent = name ?
      'تُحفظ الكتب بصيغة PDF تلقائيًا في مجلد: ' + name :
      'لم يُختَر مجلد بعد؛ أول حفظ كتاب بصيغة PDF يطلب اختياره، ثم تُحفظ الكتب كلها فيه تلقائيًا.';
  }
  $('changeSaveFolder').onclick = function () {
    if (!bridgeCall('changeSaveFolder', [], function (ok, msg) {
      if (ok) { refreshSaveFolder(); toast('مجلد الحفظ الآن: ' + msg); }
      else toast(msg);
    })) toast('تغيير مجلد الحفظ يعمل داخل التطبيق على الهاتف');
  };

  applySettings();
  renderLibrary();
  syncSystemBars(); /* البدء في المكتبة: أشرطة النظام ظاهرة */
  /* 1.65: تحويل أُغلق التطبيق أثناءه لا يضيع: يُستأنف في الخلفية
     من الصفحات المحفوظة، بشريطه الظاهر وإلغائه، بعد رسم المكتبة */
  setTimeout(function () {
    if (ocrConverting) return;
    var pend = store.get('ocrPending', null);
    if (!pend || !pend.id) return;
    var meta = null;
    userBooks.forEach(function (b) {
      if (b.id === pend.id && b.kind === 'pdf') meta = b;
    });
    if (!meta) { store.set('ocrPending', null); return; }
    startPdfOcr({ id: meta.id, title: meta.title, pages: meta.pages || pend.pages || 0 },
      { background: true, resumed: true });
  }, 800);

  /* واجهة لمحرر الكتابة */
  window.HullatApp = {
    store: store, toast: toast, show: show, settings: settings,
    addBookToLibrary: addBookToLibrary, openBook: openBook,
    bridgeCall: bridgeCall, textToBase64: textToBase64, saveFile: saveFile,
    handleImported: handleImported, classifyImport: classifyImport,
    cleanOcrText: cleanOcrText, reflowOcrText: reflowOcrText,
    convertPdfToTypeset: convertPdfToTypeset,
    correctOcrText: correctOcrText, correctOcrTextAsync: correctOcrTextAsync,
    parseOcrPayload: parseOcrPayload, dictCandidates: dictCandidates,
    updateMkCount: updateMkCount, setMkText: setMkText,
    layoutPdfImg: layoutPdfImg, getPdfCur: function () { return pdfCur; },
    openPdfIndex: openPdfIndex, getPdfCorrection: getPdfCorrection,
    pdfCorrectionCount: pdfCorrectionCount,
    migrationPending: function () { return migrationQueue.length; },
    getPaged: function () { return paged; }, gotoPaged: gotoPaged,
    fitPagedPages: fitPagedPages, resetPagedZoom: resetPagedZoom
  };
})();
