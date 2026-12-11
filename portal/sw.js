/* Beaver (saha portalı) — Service Worker (çevrimdışı kabuk).
 * Kabuğu (HTML/JS/ikon) + supabase-js CDN'i önbelleğe alır → internet yokken açılır.
 * Supabase REST/Auth istekleri ASLA önbeklenmez (dinamik + kimlik) → doğrudan ağa gider;
 * çevrimdışı yazmalar uygulamadaki localStorage kuyruğuyla yönetilir.
 */
var VERSION = "otter-portal-v76";
var TILES = "otter-tiles";
var SB_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js";
// supabase-js artık YERELDE barınıyor (supabase.min.js) → hiçbir runtime CDN bağımlılığı yok.
var FILES = [
  "./", "index.html",
  "config.js?v=4", "form-schema.js?v=4",
  "manifest.webmanifest",
  "icon-192.png", "icon-192.png?v=2", "icon-512.png", "icon-maskable-512.png", "beaver-yazi.png", "beaver-yazi-acik.png",
  "supabase.min.js?v=4",
  "jspdf.umd.min.js?v=1", "html2canvas.min.js?v=1",
  "countries.geojson?v=4",
  "leaflet.js?v=4", "leaflet.css?v=4",
  "markercluster.js?v=4",
  "MarkerCluster.css?v=4", "MarkerCluster.Default.css?v=4",
  "harita-cetvel.js?v=1", "harita-cetvel.css?v=1",
  "tarih-gg.js?v=1"
];
var TILE_HOSTS = ["server.arcgisonline.com", "tile.openstreetmap.org",
  "mt0.google.com", "mt1.google.com", "mt2.google.com", "mt3.google.com"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(VERSION).then(function (c) {
      return Promise.all(FILES.map(function (u) {
        return fetch(u, { cache: "reload" }).then(function (r) {
          if (r && (r.ok || r.type === "opaque")) return c.put(u, r);
        }).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

// 2026-12: 80 kuyunun fotoğrafı bulutta bozuktu, düzeltildi. Yalnız bunların eski kopyası silinir
// (diğer fotoğraflar çevrimdışı kullanım için telefonda kalır).
function bozukGorselTemizle() {
  return caches.open("otter-well-images").then(function (c) {
    return c.keys().then(function (reqs) {
      return Promise.all(reqs.map(function (r) {
        var m = /\/well-images\/(\d+)\//.exec(r.url), n = m ? +m[1] : 0;
        if ((n >= 14858 && n <= 14867) || (n >= 14879 && n <= 14918) || (n >= 14954 && n <= 14983)) return c.delete(r);
      }));
    });
  }).catch(function () {});
}

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf("otter-portal-") === 0 && k !== VERSION) return caches.delete(k);
      }));
    }).then(bozukGorselTemizle).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;                       // POST/PATCH (Supabase yazma) → ağa
  var url = new URL(req.url);

  // Harita karoları (Esri/OSM) → önce-önbellek (çevrimdışı harita)
  if (TILE_HOSTS.indexOf(url.hostname) >= 0) {
    e.respondWith(
      caches.open(TILES).then(function (c) {
        return c.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (r) {
            if (r && (r.ok || r.type === "opaque")) c.put(req, r.clone());
            return r;
          }).catch(function () { return new Response("", { status: 504 }); });
        });
      })
    );
    return;
  }

  // supabase-js CDN → önce-önbellek (çevrimdışı açılış için)
  if (req.url === SB_CDN || url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(
      caches.match(req).then(function (hit) {
        return hit || fetch(req).then(function (r) {
          var cp = r.clone();
          caches.open(VERSION).then(function (c) { c.put(req, cp); });
          return r;
        }).catch(function () { return hit; });
      })
    );
    return;
  }

  // Kuyu görselleri (Supabase Storage well-images) → önce-önbellek (çevrimdışı görsel)
  if (url.pathname.indexOf("/storage/v1/object/public/well-images/") >= 0) {
    e.respondWith(
      caches.open("otter-well-images").then(function (c) {
        return c.match(req).then(function (hit) {
          // "opaque" kopya ekranda görünür ama PDF'e konamaz → PDF isteğinde okunabilir kopyası alınır
          if (hit && !(req.mode === "cors" && hit.type === "opaque")) return hit;
          return fetch(req.url, { mode: "cors", credentials: "omit" }).catch(function () { return fetch(req); }).then(function (r) {
            if (r && (r.ok || r.type === "opaque")) c.put(req, r.clone());
            return r;
          }).catch(function () { return hit || Response.error(); });
        });
      })
    );
    return;
  }

  // Yalnız kendi origin'imiz: network-first (3 sn) → önbellek → index.html
  if (url.origin !== self.location.origin) return;        // Supabase API vb. → dokunma (ağ)
  e.respondWith(
    Promise.race([
      fetch(req).then(function (r) {
        var cp = r.clone();
        caches.open(VERSION).then(function (c) { c.put(req, cp); });
        return r;
      }),
      new Promise(function (res) { setTimeout(function () { res(null); }, 3000); })
    ]).then(function (r) {
      if (r) return r;
      return caches.match(req).then(function (hit) {
        return hit || caches.match("index.html");
      });
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        return hit || caches.match("index.html") ||
          new Response("Çevrimdışı", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      });
    })
  );
});
