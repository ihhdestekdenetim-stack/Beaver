/* Tarih gösterimi — OTTER ve Beaver ortak (web-portal/tarih-gg.js aynı dosyanın kopyası).
   Sayfada görünen yazılardaki tarihleri, girildiği biçim ne olursa olsun gg.aa.yyyy gösterir:
     2026-10-27 · 2026/10/27 · 27/10/2026 · 3.7.2026 · 27-10-2026  →  27.10.2026
     2026-11-17T16:17:47  →  17.11.2026 16:17   (Z / +03:00 varsa yerel saate çevrilir)
   YALNIZ görüntü: kayıtlı veri, yazı kutuları, seçim listeleri, betik/stil ve
   data-tarih-ham işaretli öğeler değişmez. Sonradan eklenen içerik de izlenir. */
(function () {
  'use strict';
  if (window.TarihGG) return;
  var ATLA = {SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, NOSCRIPT: 1, TEMPLATE: 1};
  // yyyy-aa-gg[ T]ss:dd[:sn][.ms][Z|±ss:dd]  ·  yyyy/aa/gg
  var ISO = /(^|[^\p{L}\d.\/-])(\d{4})([-\/])(\d{1,2})\3(\d{1,2})(?:[T ](\d{1,4}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?(?![\p{L}\d\/-]|\.\d)/gu;
  // gg.aa.yyyy · gg/aa/yyyy · gg-aa-yyyy (gün önce)
  var GAY = /(^|[^\p{L}\d.\/-])(\d{1,2})([.\/-])(\d{1,2})\3(\d{4})(?![\p{L}\d]|[.\/-]\d)/gu;

  function iki(n) { return (n < 10 ? '0' : '') + n; }
  function gecerli(g, a, y) { return a >= 1 && a <= 12 && g >= 1 && g <= 31 && y >= 1900 && y <= 2100; }
  function gg(g, a, y) { return iki(g) + '.' + iki(a) + '.' + y; }

  function cevir(s) {
    if (!s || s.length < 8 || !/\d{4}/.test(s)) return s;
    s = s.replace(ISO, function (t, on, y, ayr, a, g, ss, dd, bolge) {
      y = +y; a = +a; g = +g;
      if (!gecerli(g, a, y)) return t;
      if (ss == null || +ss > 23 || +dd > 59) return on + gg(g, a, y);   // bozuk saat → yalnız tarih
      if (bolge) {                                   // UTC / ofsetli → yerel saat
        var dt = new Date(y + '-' + iki(a) + '-' + iki(g) + 'T' + iki(+ss) + ':' + dd + ':00' + (bolge === 'Z' ? 'Z' : bolge.replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')));
        if (!isNaN(dt)) return on + gg(dt.getDate(), dt.getMonth() + 1, dt.getFullYear()) + ' ' + iki(dt.getHours()) + ':' + iki(dt.getMinutes());
      }
      return on + gg(g, a, y) + ' ' + iki(+ss) + ':' + dd;
    });
    return s.replace(GAY, function (t, on, g, ayr, a, y) {
      return gecerli(+g, +a, +y) ? on + gg(+g, +a, +y) : t;
    });
  }

  function atlanir(el) {
    for (; el && el.nodeType === 1; el = el.parentNode) {
      if (ATLA[el.nodeName] || el.isContentEditable || el.hasAttribute('data-tarih-ham')) return true;
    }
    return false;
  }
  function metin(n) {
    var v = n.nodeValue, y = cevir(v);
    if (y !== v && !atlanir(n.parentNode)) n.nodeValue = y;
  }
  function tara(kok) {
    if (!kok) return;
    if (kok.nodeType === 3) { metin(kok); return; }
    if (kok.nodeType !== 1 && kok.nodeType !== 9 && kok.nodeType !== 11) return;
    if (kok.nodeType === 1 && atlanir(kok)) return;
    var w = (kok.ownerDocument || kok).createTreeWalker(kok, NodeFilter.SHOW_TEXT, null), n, liste = [];
    while ((n = w.nextNode())) if (/\d{4}/.test(n.nodeValue)) liste.push(n);
    liste.forEach(metin);
  }

  var bekleyen = [], planli = false;
  function isle() {
    planli = false;
    var l = bekleyen; bekleyen = [];
    for (var i = 0; i < l.length; i++) tara(l[i]);
  }
  function kuyruk(n) {
    bekleyen.push(n);
    if (!planli) { planli = true; (window.requestAnimationFrame || setTimeout)(isle); }
  }
  function baslat() {
    tara(document.body);
    new MutationObserver(function (ml) {
      for (var i = 0; i < ml.length; i++) {
        var m = ml[i];
        if (m.type === 'characterData') kuyruk(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) kuyruk(m.addedNodes[j]);
      }
    }).observe(document.body, {childList: true, subtree: true, characterData: true});
  }
  window.TarihGG = {cevir: cevir, tara: tara};
  if (document.body) baslat(); else document.addEventListener('DOMContentLoaded', baslat);
})();
