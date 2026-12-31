(function () {
  // Ucapan & konfirmasi kehadiran di dashboard. Hanya membaca tabel wishes.
  if (!window.supabase) return;
  var db = window.supabase.createClient(
    'https://dbxrzlrzabeohenmwewc.supabase.co',
    'sb_publishable_AAlseXGZK6PiLCYSmhqHJQ_f6KDu65B'
  );
  var LABEL = { hadir: 'Hadir', tidak_hadir: 'Tidak hadir', ragu: 'Masih ragu' };
  var PAGE = 1000;
  var wishes = new Map();
  var filter = 'semua';
  var list = document.getElementById('wishes');
  var state = document.getElementById('wishes-status');
  var buttons = document.querySelectorAll('[data-filter]');

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function set(id, n) { document.getElementById(id).textContent = n.toLocaleString('id-ID'); }
  function setState(text, bad) {
    state.textContent = text;
    state.classList.toggle('bad', !!bad);
  }

  function render() {
    var all = Array.from(wishes.values()).sort(function (a, b) {
      return new Date(b.created_at) - new Date(a.created_at);
    });
    // Balasan tidak punya konfirmasi kehadiran, jadi tidak dihitung di rekap.
    var tops = all.filter(function (w) { return !w.parent_id; });
    function count(kind) { return tops.filter(function (w) { return w.attendance === kind; }).length; }
    set('w-hadir', count('hadir'));
    set('w-tidak', count('tidak_hadir'));
    set('w-ragu', count('ragu'));
    set('w-total', tops.length);

    var shown = filter === 'semua' ? all : tops.filter(function (w) { return w.attendance === filter; });
    list.textContent = '';
    if (!shown.length) list.appendChild(el('div', 'empty', 'Belum ada data'));
    shown.forEach(function (w) {
      var row = el('div', 'wish');
      var head = el('div', 'wishhead');
      head.appendChild(el('strong', '', w.name));
      if (w.parent_id) head.appendChild(el('span', 'tag', 'Balasan'));
      else head.appendChild(el('span', 'tag ' + (w.attendance || ''), LABEL[w.attendance] || 'Tanpa konfirmasi'));
      row.appendChild(head);
      row.appendChild(el('div', 'msg wishmsg', w.message));
      var parent = w.parent_id && wishes.get(w.parent_id);
      row.appendChild(el('div', 'meta', new Date(w.created_at).toLocaleString('id-ID') +
        (parent ? ' · membalas ' + parent.name : '')));
      list.appendChild(row);
    });
  }

  function fetchAll(from, rows) {
    return db.from('wishes').select('id,parent_id,name,message,attendance,created_at')
      .order('id', { ascending: true }).range(from, from + PAGE - 1).then(function (res) {
        if (res.error) throw res.error;
        rows = rows.concat(res.data);
        return res.data.length === PAGE ? fetchAll(from + PAGE, rows) : rows;
      });
  }
  function load() {
    return fetchAll(0, []).then(function (rows) {
      wishes = new Map(rows.map(function (w) { return [w.id, w]; }));
      render();
      setState('Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
    }).catch(function (e) {
      setState('Gagal memuat ucapan', true);
      console.error(e);
    });
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      filter = b.dataset.filter;
      buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      render();
    });
  });
  document.getElementById('refresh').addEventListener('click', load);
  load();
  setInterval(load, 60000);
  // Ucapan baru langsung muncul; muat ulang tiap menit menjadi cadangan.
  db.channel('admin-wishes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'wishes' }, load)
    .subscribe();
})();
