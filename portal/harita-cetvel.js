/* Harita cetveli — iki nokta arası mesafeyi elle ölçme (2026-12-09, B koordinatı 2026-12-10).
   /harita, /fizibilite-kontrol ve Beaver (web-portal/harita-cetvel.js kopyası) kullanır.
   📏 düğmesiyle açılır; A ve B'ye tıklanır/dokunulur. Bir işaretçiye (10 px içinde) tıklanırsa tam o
   noktanın koordinatı alınır, bilgi kutusu açılmaz. B seçilince B'nin koordinatı panelde kopyalanabilir
   gösterilir. Üçüncü tıklama yeni ölçüm başlatır. Esc / düğme / Kapat ile çıkılır.
   Gerekenler: global MAP; sayfada #cetBtn, #cetPanel, #cetMesafe, #cetDetay, #cetKonum.
   Metinler window.CETVEL_METIN ile değiştirilebilir (Beaver dil desteği).
   Koordinat yardımcıları window.HKONUM olarak dışa açılır (harita-konum.js de kullanır). */
(function () {
  'use strict';
  var RENK = '#00B9C6';
  var S = {acik: false, noktalar: [], katman: null, canli: null, bas: null};
  var TR = {a: 'A noktasına tıklayın', b: 'B noktasına tıklayın', yon: 'yön', bNokta: 'B noktası',
    ondalik: 'Ondalık', dms: 'Derece', kopyala: 'Kopyala', kopyalandi: 'Kopyalandı ✓',
    yonler: ['K', 'KKD', 'KD', 'DKD', 'D', 'DGD', 'GD', 'GGD', 'G', 'GGB', 'GB', 'BGB', 'B', 'BKB', 'KB', 'KKB']};
  function M(k) { var o = window.CETVEL_METIN; return (o && o[k] != null) ? o[k] : TR[k]; }

  // ---- Koordinat biçimleri + kopyalama (HKONUM) ------------------------------
  function ondalik(ll) { return ll.lat.toFixed(6) + ', ' + ll.lng.toFixed(6); }
  function dmsTek(v, poz, neg) {
    var y = v < 0 ? neg : poz, a = Math.abs(v), d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf);
    var s = (mf - m) * 60;
    if (s >= 59.95) { s = 0; m += 1; }
    if (m >= 60) { m = 0; d += 1; }
    return d + '°' + (m < 10 ? '0' : '') + m + "'" + (s < 10 ? '0' : '') + s.toFixed(1) + '"' + y;
  }
  function dms(ll) { return dmsTek(ll.lat, 'N', 'S') + ' ' + dmsTek(ll.lng, 'E', 'W'); }
  function eskiKopya(metin) {                          // http (LAN) adresinde navigator.clipboard yok
    var t = document.createElement('textarea');
    t.value = metin; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(t); t.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(t);
    return ok;
  }
  function kopyala(metin, dugme) {
    function bitti() {
      if (!dugme) return;
      var eski = dugme.getAttribute('data-ad') || dugme.textContent;
      dugme.setAttribute('data-ad', eski); dugme.textContent = M('kopyalandi'); dugme.classList.add('ok');
      setTimeout(function () { dugme.textContent = eski; dugme.classList.remove('ok'); }, 1400);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(metin).then(bitti, function () { if (eskiKopya(metin)) bitti(); });
    } else if (eskiKopya(metin)) bitti();
  }
  function kutuHTML(ll) {                              // simetrik çerçeve: etiket | değer | düğme
    function satir(etiket, deger) {
      return '<span class="hk-et">' + etiket + '</span><code class="hk-deg">' + deger + '</code>'
        + '<button type="button" class="hk-kop" data-kop="' + deger.replace(/"/g, '&quot;') + '">'
        + M('kopyala') + '</button>';
    }
    return '<div class="hk-kutu">' + satir(M('ondalik'), ondalik(ll)) + satir(M('dms'), dms(ll)) + '</div>';
  }
  function kopyaBagla(kok) {                           // kök içindeki Kopyala düğmeleri
    kok.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('.hk-kop');
      if (!b) return;
      ev.preventDefault(); ev.stopPropagation();
      kopyala(b.getAttribute('data-kop'), b);
    });
  }
  window.HKONUM = {ondalik: ondalik, dms: dms, kopyala: kopyala, kutuHTML: kutuHTML, kopyaBagla: kopyaBagla};

  // ---- Hesap ----------------------------------------------------------------
  function yaz(m) {                                   // 842 m / 1,84 km / 1.842 km
    if (m < 1000) return Math.round(m) + ' m';
    var km = m / 1000;
    return km.toLocaleString('tr-TR', {maximumFractionDigits: km < 100 ? 2 : 1}) + ' km';
  }
  function yon(a, b) {                                // A→B başlangıç yönü (0–360°)
    var r = Math.PI / 180, f1 = a.lat * r, f2 = b.lat * r, dl = (b.lng - a.lng) * r;
    var y = Math.sin(dl) * Math.cos(f2);
    var x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return (Math.atan2(y, x) / r + 360) % 360;
  }
  function yonAdi(d) { return M('yonler')[Math.round(d / 22.5) % 16]; }

  // ---- Çizim ----------------------------------------------------------------
  function nokta(ll, harf) {
    L.circleMarker(ll, {radius: 7, color: RENK, weight: 3, fillColor: '#fff', fillOpacity: 1,
      interactive: false}).addTo(S.katman);
    L.marker(ll, {interactive: false, keyboard: false, icon: L.divIcon({className: 'cet-harf',
      html: harf, iconSize: [18, 16], iconAnchor: [-6, 22]})}).addTo(S.katman);
  }
  function cizgi(a, b, hedef) {
    var c = L.polyline([a, b], {color: RENK, weight: 3, dashArray: '8 6', interactive: false}).addTo(hedef);
    var orta = L.latLng((a.lat + b.lat) / 2, (a.lng + b.lng) / 2);
    L.marker(orta, {interactive: false, keyboard: false, icon: L.divIcon({className: 'cet-etiket',
      html: yaz(a.distanceTo(b)), iconSize: null})}).addTo(hedef);
    return c;
  }
  function paneli(a, b, sabit) {
    var m = a && b ? a.distanceTo(b) : null, d = m !== null ? yon(a, b) : 0;
    document.getElementById('cetMesafe').textContent = m === null ? '—' : yaz(m);
    document.getElementById('cetDetay').textContent = m === null ? (a ? M('b') : M('a'))
      : Math.round(m).toLocaleString('tr-TR') + ' m · ' + M('yon') + ' ' + Math.round(d) + '° (' + yonAdi(d) + ')';
    var k = document.getElementById('cetKonum');
    if (!k) return;
    if (sabit && b) {                                  // B kesinleşince koordinatı kopyalanabilir göster
      k.innerHTML = '<div class="hk-baslik">' + M('bNokta') + '</div>' + kutuHTML(b);
      k.style.display = 'block';
    } else if (!sabit) { k.innerHTML = ''; k.style.display = 'none'; }
  }

  // ---- Ölçüm akışı ----------------------------------------------------------
  function temizle() {
    S.noktalar = [];
    if (S.katman) S.katman.clearLayers();
    if (S.canli) S.canli.clearLayers();
    paneli(null, null, false);
  }
  function ekle(ll) {
    if (S.noktalar.length >= 2) temizle();             // üçüncü tıklama = yeni ölçüm
    S.noktalar.push(ll);
    nokta(ll, S.noktalar.length === 1 ? 'A' : 'B');
    if (S.noktalar.length === 2) {
      S.canli.clearLayers();
      cizgi(S.noktalar[0], S.noktalar[1], S.katman);
    }
    paneli(S.noktalar[0], S.noktalar[1], S.noktalar.length === 2);
  }
  function yakinNokta(p0) {                            // 10 px içindeki tıklanabilir işaretçi (kuyu/fizibilite/GPS)
    var en = null, enMes = 10;
    MAP.eachLayer(function (m) {
      if (!m.getLatLng || (m.options && m.options.interactive === false)) return;
      if (m instanceof L.Popup || m instanceof L.Tooltip) return;
      var d = MAP.latLngToContainerPoint(m.getLatLng()).distanceTo(p0);
      if (d < enMes) { enMes = d; en = m.getLatLng(); }
    });
    return en;
  }
  function basildi(ev) { S.bas = [ev.clientX, ev.clientY]; }
  function haritaTik(ev) {                             // yakalama evresi: işaretçiye ulaşmadan al
    if (!S.acik || !S.bas) return;
    if (Math.abs(ev.clientX - S.bas[0]) + Math.abs(ev.clientY - S.bas[1]) > 8) return;   // sürükleme
    if (ev.target.closest && ev.target.closest('.leaflet-control')) return;
    ev.stopPropagation(); ev.preventDefault();         // bilgi kutusu açılmasın
    var p = MAP.mouseEventToContainerPoint(ev);
    ekle(yakinNokta(p) || MAP.containerPointToLatLng(p));
  }
  function fareHareket(e) {                            // A seçiliyken imlece canlı çizgi (masaüstü)
    if (!S.acik || S.noktalar.length !== 1) return;
    S.canli.clearLayers();
    cizgi(S.noktalar[0], e.latlng, S.canli);
    paneli(S.noktalar[0], e.latlng, false);
  }

  // ---- Aç / kapat -----------------------------------------------------------
  function ac() {
    S.acik = true;
    S.katman = S.katman || L.layerGroup().addTo(MAP);
    S.canli = S.canli || L.layerGroup().addTo(MAP);
    MAP.closePopup();
    MAP.getContainer().classList.add('cetvel-on');
    MAP.doubleClickZoom.disable();
    document.getElementById('cetBtn').classList.add('on');
    document.getElementById('cetPanel').style.display = 'flex';
    temizle();
  }
  function kapat() {
    S.acik = false;
    temizle();
    MAP.getContainer().classList.remove('cetvel-on');
    MAP.doubleClickZoom.enable();
    document.getElementById('cetBtn').classList.remove('on');
    document.getElementById('cetPanel').style.display = 'none';
  }
  window.cetvelAcKapat = function () { if (S.acik) kapat(); else ac(); };
  window.cetvelTemizle = temizle;
  window.cetvelKapat = kapat;
  window.cetvelAcikMi = function () { return S.acik; };

  function bagla() {
    var kap = MAP.getContainer();
    kap.addEventListener('pointerdown', basildi, true);   // dokunmatik + fare
    kap.addEventListener('mousedown', basildi, true);
    kap.addEventListener('click', haritaTik, true);
    MAP.on('mousemove', fareHareket);
    MAP.on('popupopen', function () { if (S.acik) MAP.closePopup(); });
    var panel = document.getElementById('cetPanel');
    if (panel) kopyaBagla(panel);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.acik) kapat(); });
  }
  (function bekle() {                                  // harita kurulunca (Beaver'da sekme açılınca) bağla
    if (window.MAP && document.getElementById('cetPanel')) bagla(); else setTimeout(bekle, 150);
  })();
})();
