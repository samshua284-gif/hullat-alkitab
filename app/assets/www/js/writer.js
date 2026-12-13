/* حُلّة الكتاب — محرر «اكتب كتابك»: صفحات، خطوط وألوان، حفظ تلقائي، تنضيد وتصدير */
(function () {
  'use strict';
  var E = window.HullatEngine, A = window.HullatApp;
  var $ = function (id) { return document.getElementById(id); };
  var drafts = A.store.get('drafts', []); // [{id,title,author,style,pages:[{title,text,style}],updated}]
  var cur = null, pageIdx = 0, saveTimer = null;
  var DEFAULT_STYLE = { font: "'Noto Naskh Arabic',serif", size: 20, color: '#3d2a17', bg: '#fbf3df' };

  function persist() { A.store.set('drafts', drafts); }
  function autosave() {
    if (!cur) return;
    syncFromForm();
    cur.updated = Date.now();
    persist();
    $('wrSaved').textContent = 'حُفظت المسودة تلقائيًا في هاتفك';
  }
  function queueSave() { clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 500); }

  function renderDrafts() {
    var box = $('draftsBox');
    if (!drafts.length) {
      box.innerHTML = '<p class="note" style="margin-top:16px">لا مسودات بعد. ابدأ كتابك الأول، وسيُحفظ تلقائيًا صفحةً صفحة.</p>';
      return;
    }
    box.innerHTML = '<h2 class="sec"><span class="orn">✦</span> مسوداتي</h2>' + drafts.map(function (d) {
      return '<div class="card result" data-id="' + d.id + '"><div class="t">' + E.esc(d.title || 'كتاب بلا عنوان') + '</div>' +
        '<div class="d">' + E.esc(d.author || '') + ' · ' + E.toArabicDigits(d.pages.length) + ' صفحة</div></div>';
    }).join('');
    box.querySelectorAll('.result').forEach(function (el) {
      el.onclick = function () { openDraft(el.dataset.id); };
    });
  }

  function newDraft() {
    var d = {
      id: 'd' + Date.now().toString(36), title: '', author: '',
      style: Object.assign({}, DEFAULT_STYLE),
      pages: [{ title: '', text: '', style: null }], images: {}, updated: Date.now()
    };
    drafts.unshift(d); persist();
    openDraft(d.id);
  }
  function openDraft(id) {
    cur = drafts.filter(function (d) { return d.id === id; })[0];
    if (!cur) return;
    pageIdx = 0;
    $('wrEditor').style.display = 'block';
    $('wrTitle').value = cur.title; $('wrAuthor').value = cur.author;
    renderPage();
    $('wrEditor').scrollIntoView();
  }
  function pageStyle() {
    var p = cur.pages[pageIdx];
    return Object.assign({}, cur.style, p.style || {});
  }
  /* محرر يعرض الصور في مواضعها: صيغة الحفظ باقية كما هي
     (نص فيه [[صورة:id]])، والعرض يحوّل العلامة صورةً فعليًا
     داخل الصفحة، والحفظ يعيدها علامة في النص المحفوظ */
  var IMG_W = { small: '45%', medium: '70%', full: '100%' };
  function figureHTML(id) {
    var img = (cur.images || {})[id] || {};
    return '<figure class="wr-fig" contenteditable="false" data-img="' + id +
      '" title="انقر الصورة لتعديل تعليقها وحجمها أو نقلها أو حذفها">' +
      '<img src="' + (img.data || '') + '" style="width:' + (IMG_W[img.size] || '100%') + '" alt=""/>' +
      (img.caption ? '<figcaption>' + E.esc(img.caption) + '</figcaption>' : '') + '</figure>';
  }
  function textToEditorHTML(text) {
    return String(text || '').split(/(\[\[صورة:[A-Za-z0-9_-]+\]\])/g).map(function (part) {
      var m = part.match(/^\[\[صورة:([A-Za-z0-9_-]+)\]\]$/);
      if (m) return figureHTML(m[1]);
      return E.esc(part).replace(/\n/g, '<br>');
    }).join('');
  }
  function serializeEditor() {
    var out = [];
    (function walk(node) {
      node.childNodes.forEach(function (n) {
        if (n.nodeType === 3) { out.push(n.data); return; }
        if (n.nodeType !== 1) return;
        var tag = n.tagName;
        if (tag === 'BR') { out.push('\n'); return; }
        if (tag === 'FIGURE' && n.dataset.img) {
          out.push('\n[[صورة:' + n.dataset.img + ']]\n'); return;
        }
        if (tag === 'DIV' || tag === 'P') {
          var cur2 = out.join('');
          if (cur2 && !/\n$/.test(cur2)) out.push('\n');
          walk(n);
          out.push('\n');
          return;
        }
        walk(n);
      });
    })($('wrPage'));
    return out.join('').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\n+$/, '');
  }
  function renderPage() {
    var p = cur.pages[pageIdx], st = pageStyle();
    $('wrCounter').textContent = 'الصفحة ' + E.toArabicDigits(pageIdx + 1) + ' من ' + E.toArabicDigits(cur.pages.length);
    $('wrPageTitle').value = p.title || '';
    var ta = $('wrPage');
    ta.innerHTML = textToEditorHTML(p.text || '');
    ta.style.fontFamily = st.font;
    ta.style.fontSize = st.size + 'px';
    ta.style.color = st.color;
    ta.style.background = st.bg;
    $('wrFont').value = st.font;
    $('wrSize').value = st.size;
    $('wrColor').value = st.color;
    $('wrBg').value = st.bg;
    renderImages(null);
    $('wrPrev').disabled = pageIdx === 0;
    $('wrNext').disabled = pageIdx === cur.pages.length - 1;
  }
  function syncFromForm() {
    if (!cur) return;
    cur.title = $('wrTitle').value.trim();
    cur.author = $('wrAuthor').value.trim();
    cur.pages[pageIdx].title = $('wrPageTitle').value.trim();
    cur.pages[pageIdx].text = serializeEditor();
  }
  function gotoPage(i) {
    syncFromForm(); autosave();
    pageIdx = Math.max(0, Math.min(cur.pages.length - 1, i));
    renderPage();
  }

  $('wrNew').onclick = newDraft;
  $('wrPrev').onclick = function () { gotoPage(pageIdx - 1); };
  $('wrNext').onclick = function () { gotoPage(pageIdx + 1); };
  $('wrAddPage').onclick = function () {
    syncFromForm();
    cur.pages.splice(pageIdx + 1, 0, { title: '', text: '', style: null });
    pageIdx++; autosave(); renderPage();
    A.toast('أُضيفت صفحة جديدة');
  };
  $('wrDelPage').onclick = function () {
    if (cur.pages.length === 1) { A.toast('لا تُحذف الصفحة الوحيدة'); return; }
    cur.pages.splice(pageIdx, 1);
    pageIdx = Math.max(0, pageIdx - 1);
    autosave(); renderPage();
    A.toast('حُذفت الصفحة');
  };
  ['wrTitle', 'wrAuthor', 'wrPageTitle', 'wrPage'].forEach(function (id) {
    $(id).addEventListener('input', queueSave);
  });

  function applyStyleChange() {
    if (!cur) return;
    var st = {
      font: $('wrFont').value, size: +$('wrSize').value,
      color: $('wrColor').value, bg: $('wrBg').value
    };
    if ($('wrScope').value === 'page') cur.pages[pageIdx].style = st;
    else { cur.style = st; cur.pages[pageIdx].style = null; }
    autosave(); renderPage();
  }
  ['wrFont', 'wrSize', 'wrColor', 'wrBg'].forEach(function (id) {
    $(id).addEventListener('input', applyStyleChange);
    $(id).addEventListener('change', applyStyleChange);
  });

  /* التنضيد: كل صفحة فصل بعنوانها، بأنماط الكاتب */
  function draftToBook() {
    syncFromForm();
    var chapters = cur.pages.map(function (p, i) {
      var parsed = E.parseText(p.text || '', {});
      var blocks = [];
      parsed.chapters.forEach(function (c) { blocks = blocks.concat(c.blocks); });
      return { title: p.title || ('الصفحة ' + E.toArabicDigits(i + 1)), blocks: blocks, style: p.style };
    }).filter(function (c) { return c.blocks.length; });
    return {
      title: cur.title || 'كتاب بلا عنوان', author: cur.author, images: cur.images || {},
      kicker: 'من تأليف الكاتب', note: 'نُسخة مُنضَّدة بحُلّة الكتاب',
      chapters: chapters.length ? chapters : [{ title: 'الصفحة ١', blocks: [{ type: 'p', text: '' }] }]
    };
  }
  function styledBookHTML() {
    var book = draftToBook();
    var html = E.renderBookHTML(book, A.settings.readTheme);
    var st = cur.style;
    var extra = '<style>body{font-family:' + st.font + ';font-size:' + (st.size / 16) + 'rem;' +
      'color:' + st.color + ';background:' + st.bg + '}</style>';
    // أنماط الصفحات الخاصة
    book.chapters.forEach(function (c, i) {
      if (!c.style) return;
      extra += '<style>#ch' + (i + 1) + '{color:' + c.style.color + '}</style>';
    });
    return html.replace('</head>', extra + '</head>');
  }
  $('wrTypeset').onclick = function () {
    if (!cur) return;
    autosave();
    var id = A.addBookToLibrary(draftToBook());
    A.toast('نُضّد كتابك وأُضيف إلى مكتبتي للمعاينة');
    A.openBook(id);
  };
  $('wrPdf').onclick = function () {
    if (!cur) return;
    autosave();
    var html = styledBookHTML(), title = cur.title || 'كتابي';
    if (!A.bridgeCall('printHtml', [html, title], function (ok, msg) { A.toast(msg); })) {
      var w = window.open('', '_blank'); w.document.write(html); w.document.close(); w.print();
    }
  };
  $('wrToLibrary').onclick = function () {
    if (!cur) return;
    autosave();
    A.addBookToLibrary(draftToBook());
    A.toast('أُضيف «' + (cur.title || 'كتابك') + '» إلى مكتبتي');
    A.show('home');
  };
  $('wrDeleteDraft').onclick = function () {
    if (!cur) return;
    drafts = drafts.filter(function (d) { return d.id !== cur.id; });
    persist(); cur = null;
    $('wrEditor').style.display = 'none';
    renderDrafts();
    A.toast('حُذفت المسودة');
  };

  /* ---------- صور الصفحة ---------- */
  function pageImageIds() {
    var ids = [], re = /\[\[صورة:([A-Za-z0-9_-]+)\]\]/g, m;
    var text = cur.pages[pageIdx].text || '';
    while ((m = re.exec(text))) ids.push(m[1]);
    return ids;
  }
  /* أزرار الصورة تظهر عند نقرها داخل الصفحة: تعليق وحجم ونقل وحذف */
  function selectFigure(id) {
    $('wrPage').querySelectorAll('figure.wr-fig').forEach(function (f) {
      f.classList.toggle('selected', f.dataset.img === id);
    });
    renderImages(id);
  }
  $('wrPage').addEventListener('click', function (ev) {
    var fig = ev.target.closest ? ev.target.closest('figure.wr-fig') : null;
    if (fig) selectFigure(fig.dataset.img);
  });
  $('wrPage').addEventListener('paste', function (ev) {
    /* لصق نص صافٍ بلا تنسيق غريب يدخل الصفحة */
    var cd = ev.clipboardData || window.clipboardData;
    if (!cd) return;
    ev.preventDefault();
    var text = cd.getData('text/plain') || '';
    if (document.execCommand) document.execCommand('insertText', false, text);
  });
  function renderImages(selectedId) {
    var box = $('wrImages');
    if (!cur) { box.innerHTML = ''; return; }
    cur.images = cur.images || {};
    var ids = selectedId ? [selectedId] : [];
    if (!ids.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<h2 class="sec"><span class="orn">✦</span> الصورة المختارة</h2>' + ids.map(function (id, i) {
      var img = cur.images[id] || {};
      return '<div class="card">' +
        '<label class="f" style="margin-right:0">تعليق تحت الصورة (اختياري)</label>' +
        '<input type="text" data-cap="' + id + '" value="' + E.esc(img.caption || '') + '" style="width:100%;margin:0" placeholder="تعليق الصورة">' +
        '<label class="f" style="margin-right:0">الحجم</label>' +
        '<select data-size="' + id + '" style="width:100%;margin:0">' +
        '<option value="small"' + (img.size === 'small' ? ' selected' : '') + '>صغير</option>' +
        '<option value="medium"' + (img.size === 'medium' ? ' selected' : '') + '>متوسط</option>' +
        '<option value="full"' + (!img.size || img.size === 'full' ? ' selected' : '') + '>كامل العرض</option></select>' +
        '<div class="row" style="padding:0">' +
        '<button class="btn alt small" data-up="' + id + '">نقل لأعلى</button>' +
        '<button class="btn alt small" data-down="' + id + '">نقل لأسفل</button>' +
        '<button class="btn alt small" data-del="' + id + '">حذف الصورة</button></div></div>';
    }).join('');
    box.querySelectorAll('[data-cap]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        cur.images[inp.dataset.cap].caption = inp.value;
        var fig = $('wrPage').querySelector('figure[data-img="' + inp.dataset.cap + '"]');
        if (fig) {
          var cap = fig.querySelector('figcaption');
          if (inp.value && !cap) { cap = document.createElement('figcaption'); fig.appendChild(cap); }
          if (cap) { cap.textContent = inp.value; cap.style.display = inp.value ? '' : 'none'; }
        }
        queueSave();
      });
    });
    box.querySelectorAll('[data-size]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        cur.images[sel.dataset.size].size = sel.value;
        var fig = $('wrPage').querySelector('figure[data-img="' + sel.dataset.size + '"]');
        if (fig) fig.querySelector('img').style.width = IMG_W[sel.value] || '100%';
        autosave();
      });
    });
    box.querySelectorAll('[data-del]').forEach(function (btn) {
      btn.onclick = function () {
        var id = btn.dataset.del;
        var fig = $('wrPage').querySelector('figure[data-img="' + id + '"]');
        if (fig) fig.remove(); /* من الصفحة أولًا حتى لا تعيدها المزامنة */
        delete cur.images[id];
        syncFromForm(); autosave(); renderPage();
        A.toast('حُذفت الصورة');
      };
    });
    function move(id, dir) {
      syncFromForm();
      var lines = cur.pages[pageIdx].text.split('\n');
      var marker = '[[صورة:' + id + ']]';
      var idx = lines.findIndex(function (l) { return l.trim() === marker; });
      if (idx < 0) return;
      lines.splice(idx, 1);
      var target = dir < 0 ? Math.max(0, idx - 2) : Math.min(lines.length, idx + 2);
      lines.splice(target, 0, marker);
      cur.pages[pageIdx].text = lines.join('\n');
      /* بلا autosave: مزامنته من المحرر تلغي النقل قبل عرضه */
      cur.updated = Date.now(); persist();
      $('wrSaved').textContent = 'حُفظت المسودة تلقائيًا في هاتفك';
      renderPage(); selectFigure(id);
    }
    box.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { move(b.dataset.up, -1); }; });
    box.querySelectorAll('[data-down]').forEach(function (b) { b.onclick = function () { move(b.dataset.down, 1); }; });
  }
  /* موضع المؤشر داخل المحرر يُحفظ قبل فتح الاستوديو أو صندوق الرابط */
  var savedRange = null;
  document.addEventListener('selectionchange', function () {
    var sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount && $('wrPage').contains(sel.anchorNode))
      savedRange = sel.getRangeAt(0).cloneRange();
  });
  function editorRange() {
    var sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount && $('wrPage').contains(sel.anchorNode))
      return sel.getRangeAt(0);
    return savedRange && $('wrPage').contains(savedRange.startContainer) ? savedRange : null;
  }
  function insertAtCaret(node) {
    var ta = $('wrPage'), range = editorRange();
    if (range) {
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node); range.collapse(true);
      var sel = window.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(range); }
      savedRange = range.cloneRange();
    } else ta.appendChild(node);
  }
  $('wrAddImage').onclick = function () {
    if (!cur) return;
    var done = function (dataUrl) {
      cur.images = cur.images || {};
      var id = 'img' + Date.now().toString(36);
      cur.images[id] = { data: dataUrl, caption: '', size: 'full' };
      var holder = document.createElement('div');
      holder.innerHTML = figureHTML(id);
      insertAtCaret(holder.firstChild);
      syncFromForm(); autosave(); selectFigure(id);
      A.toast('أُضيفت الصورة في موضع المؤشر؛ انقرها لتعليقها وحجمها');
    };
    if (A.bridgeCall('pickImage', [], function (ok, payload) {
      if (!ok) { A.toast(payload); return; }
      done(payload);
    })) return;
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { done(r.result); };
      r.readAsDataURL(f);
    };
    inp.click();
  };

  /* ---------- روابط داخل النص ---------- */
  $('wrAddLink').onclick = function () {
    if (!cur) return;
    var range = editorRange();
    var sel = range ? range.toString().trim() : '';
    if (sel) $('wrLinkText').value = sel;
    var box = $('wrLinkBox');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
    if (box.style.display === 'block') $('wrLinkUrl').focus();
  };
  $('wrLinkInsert').onclick = function () {
    if (!cur) return;
    var text = $('wrLinkText').value.trim();
    var url = $('wrLinkUrl').value.trim();
    if (!E.isValidUrl(url)) { A.toast('صيغة الرابط غير صحيحة؛ يجب أن يبدأ بـ https:// أو http://'); return; }
    var markup = '[' + (text || url) + '](' + url + ')';
    insertAtCaret(document.createTextNode(markup));
    $('wrLinkBox').style.display = 'none';
    $('wrLinkText').value = ''; $('wrLinkUrl').value = '';
    syncFromForm(); autosave();
    A.toast('أُدرج الرابط؛ سيظهر ملوّنًا وقابلًا للنقر في القراءة');
  };

  renderDrafts();
  window.HullatWriter = { drafts: function () { return drafts; }, draftToBook: draftToBook,
    pageText: serializeEditor };
})();
