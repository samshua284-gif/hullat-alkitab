/* حُلّة الكتاب — بناء EPUB بسيط صحيح البنية (ZIP بطريقة STORE) دون مكتبات */
(function (global) {
  'use strict';
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var un = unescape(encodeURIComponent(str)), b = new Uint8Array(un.length);
    for (var i = 0; i < un.length; i++) b[i] = un.charCodeAt(i);
    return b;
  }
  function zipStore(files) { // files: [{name, data:Uint8Array}]
    var chunks = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    files.forEach(function (f) {
      var name = utf8(f.name), crc = crc32(f.data), size = f.data.length;
      var local = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21),
        u32(crc), u32(size), u32(size), u16(name.length), u16(0));
      chunks.push(new Uint8Array(local), name, f.data);
      var cen = [].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21),
        u32(crc), u32(size), u32(size), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset));
      central.push(new Uint8Array(cen), name);
      offset += local.length + name.length + size;
    });
    var cenSize = central.reduce(function (a, c) { return a + c.length; }, 0);
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0),
      u16(files.length), u16(files.length), u32(cenSize), u32(offset), u16(0)));
    var all = chunks.concat(central, [end]);
    var total = all.reduce(function (a, c) { return a + c.length; }, 0);
    var out = new Uint8Array(total), pos = 0;
    all.forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function chapterXHTML(book, ch, idx) {
    var E = global.HullatEngine;
    var blocks = ch.blocks.map(function (b, j) {
      if (b.type === 'verse') return '<div class="verse">' + b.lines.map(function (p) {
        return '<span>' + p.map(esc).join(' ❁ ') + '</span>'; }).join('') + '</div>';
      if (b.type === 'hadith') return '<p class="hadith"><span class="num">﴿' + E.toArabicDigits(b.num) + '﴾</span> ' +
        (b.isnad ? '<span class="isnad">' + esc(b.isnad) + '</span> ' : '') + esc(b.text) + '</p>';
      return '<p' + (j === 0 ? ' class="first"' : '') + '>' + esc(b.text) + '</p>';
    }).join('\n');
    return '<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" lang="ar" dir="rtl">' +
      '<head><title>' + esc(ch.title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>' +
      '<h2 class="ch">' + esc(ch.title) + '<span class="orn">✦ ✦ ✦</span></h2>' + blocks +
      '<div class="end">❁ ❁ ❁</div></body></html>';
  }
  function buildEpub(book, theme) {
    var E = global.HullatEngine;
    var uid = 'urn:hullat:' + Date.now().toString(36);
    var manifest = '', spine = '', nav = '';
    var files = [
      { name: 'mimetype', data: utf8('application/epub+zip') },
      { name: 'META-INF/container.xml', data: utf8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>') },
      { name: 'OEBPS/style.css', data: utf8(E.bookCSS(theme || 'desert')) }
    ];
    book.chapters.forEach(function (ch, i) {
      var id = 'ch' + (i + 1);
      files.push({ name: 'OEBPS/' + id + '.xhtml', data: utf8(chapterXHTML(book, ch, i)) });
      manifest += '<item id="' + id + '" href="' + id + '.xhtml" media-type="application/xhtml+xml"/>';
      spine += '<itemref idref="' + id + '"/>';
      nav += '<li><a href="' + id + '.xhtml">' + esc(ch.title) + '</a></li>';
    });
    files.push({ name: 'OEBPS/nav.xhtml', data: utf8('<?xml version="1.0" encoding="utf-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="ar" dir="rtl"><head><title>الفهرس</title></head><body><nav epub:type="toc"><h2>الفهرس</h2><ol>' + nav + '</ol></nav></body></html>') });
    manifest += '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>';
    var opf = '<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="uid" version="3.0">' +
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      '<dc:identifier id="uid">' + uid + '</dc:identifier>' +
      '<dc:title>' + esc(book.title) + '</dc:title>' +
      (book.author ? '<dc:creator>' + esc(book.author) + '</dc:creator>' : '') +
      '<dc:language>ar</dc:language>' +
      '<meta property="dcterms:modified">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</meta></metadata>' +
      '<manifest>' + manifest + '</manifest><spine>' + spine + '</spine></package>';
    files.push({ name: 'OEBPS/content.opf', data: utf8(opf) });
    return zipStore(files);
  }
  function toBase64(bytes) {
    var bin = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH)
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(bin);
  }
  var api = { buildEpub: buildEpub, zipStore: zipStore, crc32: crc32, utf8: utf8, toBase64: toBase64 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.HullatEpub = api;
})(typeof window !== 'undefined' ? window : globalThis);
