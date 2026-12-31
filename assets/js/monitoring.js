(function () {
  // Dashboard requests are not page views.
  if (/^\/admin610780\/?$/.test(location.pathname) || !window.supabase) return;
  var client = window.supabase.createClient(
    'https://dbxrzlrzabeohenmwewc.supabase.co',
    'sb_publishable_AAlseXGZK6PiLCYSmhqHJQ_f6KDu65B'
  );
  var session = '';
  try {
    session = sessionStorage.getItem('rw_monitor_session') ||
      (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
    sessionStorage.setItem('rw_monitor_session', session);
  } catch (e) { session = String(Date.now()) + Math.random(); }

  // IP geolocation: geojs.io utama, ipwho.is cadangan. IP-nya sendiri tidak disimpan.
  function fetchJson(url) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 4000);
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }, function (error) { clearTimeout(timer); throw error; });
  }
  function pickGeo(d) {
    if (!d || d.success === false || !d.country) throw new Error('Lokasi tidak ditemukan');
    function clip(v, n) { return v ? String(v).slice(0, n) : null; }
    return {
      country: clip(d.country, 80),
      country_code: clip(d.country_code, 2),
      region: clip(d.region, 80),
      city: clip(d.city, 80)
    };
  }
  function lookupGeo() {
    try {
      var cached = sessionStorage.getItem('rw_monitor_geo');
      if (cached) return Promise.resolve(JSON.parse(cached));
    } catch (e) {}
    return fetchJson('https://get.geojs.io/v1/ip/geo.json').then(pickGeo)
      .catch(function () { return fetchJson('https://ipwho.is/').then(pickGeo); })
      .then(function (geo) {
        try { sessionStorage.setItem('rw_monitor_geo', JSON.stringify(geo)); } catch (e) {}
        return geo;
      })
      .catch(function () { return null; });
  }

  function insert(row) {
    return client.from('site_monitor').insert(row).then(function (result) {
      if (result.error) console.warn('Monitoring belum tersambung:', result.error.message);
    }).catch(function (error) { console.warn('Monitoring gagal:', error); });
  }

  // Nama tamu ada di URL (?to=Nama, #Nama, /Nama), jadi URL tidak boleh ikut tercatat.
  function fileLabel(url) {
    var file = String(url).split(/[?#]/)[0].split('/').pop();
    return /\.m?js$/i.test(file) ? file : 'halaman';
  }
  function scrub(text) {
    var out = String(text).replace(/(?:https?|blob|file):[^\s"'<>)]+/gi, fileLabel);
    var guest = window.RW_GUEST || '';
    if (guest.length < 3) return out;
    [guest, encodeURIComponent(guest)].forEach(function (name) {
      var pattern = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ |%20/g, '(?:[-_+\\s]|%20)+');
      out = out.replace(new RegExp(pattern, 'gi'), '[tamu]');
    });
    return out;
  }

  // Hanya pengunjung dari Indonesia yang dicatat; lokasi luar negeri/tidak diketahui dilewati.
  function record(type, message) {
    return lookupGeo().then(function (geo) {
      if (!geo || String(geo.country_code || '').toUpperCase() !== 'ID') return;
      return insert({
        event_type: type,
        session_id: session,
        page: '/',
        message: message ? scrub(message).slice(0, 500) : null,
        country: geo.country, country_code: 'ID',
        region: geo.region, city: geo.city
      });
    });
  }

  record('view', null);
  window.addEventListener('error', function (event) {
    // Disuntikkan browser bawaan aplikasi (WebView), bukan kode situs ini.
    if (/WebViewJavascriptBridge/.test(event.message || '')) return;
    record('error', (event.message || 'JavaScript error') +
      (event.filename ? ' — ' + fileLabel(event.filename) : '') +
      (event.lineno ? ':' + event.lineno : ''));
  });
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    record('error', reason && reason.message ? reason.message : String(reason || 'Unhandled promise rejection'));
  });
})();
