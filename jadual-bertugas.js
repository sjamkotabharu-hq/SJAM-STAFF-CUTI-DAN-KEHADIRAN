/* STAFF HRMS — modul jadual bertugas, tanpa mengubah modul lain. */

(() => {
  'use strict';

  const SDK = 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';

  const slots = [
    'pagi',
    'petang',
    'malam',
    'cuti1',
    'cuti2'
  ];

  const headings = [
    'Pagi\n08:00–15:00',
    'Petang\n15:00–22:00',
    'Malam\n22:00–08:00 (+1 hari)',
    'Cuti 1',
    'Cuti 2'
  ];

  // PUSINGAN AUTOMATIK EMPAT PASUKAN

  const rotation = [
    'CDDAB',
    'BCCDA',
    'ABBCD',
    'DAABC'
  ];

  // NAMA ANGGOTA PASUKAN ASAL

  const defaults = {
    A: 'AZZWA\nHALIM',
    B: 'BASERY\nAMIR',
    C: 'SHAHIDEAL\nNABIL & AIMAN',
    D: 'HANIF\nFAKHRUDDIN'
  };

  const letters = ['A', 'B', 'C', 'D'];

  const DAY = 86400000;

  const anchor = Date.UTC(2027, 0, 1);

  const clone = x => JSON.parse(JSON.stringify(x));

  const periodOK = p =>
    typeof p === 'string' &&
    /^20\d{2}-(0[1-9]|1[0-2])$/.test(p);

  const currentPeriod = () =>
    new Date(
      Date.now() + 8 * 3600000
    ).toISOString().slice(0, 7);

  const monthDate = p =>
    new Date(p + '-01T00:00:00Z');

  const daysIn = p => {

    const d = monthDate(p);

    return new Date(
      Date.UTC(
        d.getUTCFullYear(),
        d.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

  };

  const previousPeriod = p => {

    const d = monthDate(p);

    d.setUTCMonth(d.getUTCMonth() - 1);

    return d.toISOString().slice(0, 7);

  };

  const monthLabel = p =>
    monthDate(p).toLocaleDateString(
      'ms-MY',
      {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
      }
    );

  const weekday = d =>
    new Date(d + 'T00:00:00Z')
      .toLocaleDateString(
        'ms-MY',
        {
          weekday: 'long',
          timeZone: 'UTC'
        }
      );

  const dayLabel = d =>
    d.split('-').reverse().join('-');

  const textOK = (x, max = 300) =>
    typeof x === 'string' &&
    x.length <= max;


  // ==================================================
  // JANA JADUAL BERTUGAS AUTOMATIK
  // ==================================================

  function generate(period, teams = defaults) {

    if (!periodOK(period)) {
      throw Error('Bulan tidak sah.');
    }

    return {

      period,

      teams: clone(teams),

      rows: Array.from(
        { length: daysIn(period) },
        (_, i) => {

          const date = new Date(
            monthDate(period).getTime() +
            i * DAY
          );

          const sequence = rotation[
            (
              (
                Math.round(
                  (date.getTime() - anchor) / DAY
                ) % 4
              ) + 4
            ) % 4
          ];

          return {

            date: date.toISOString().slice(0, 10),

            shifts: Object.fromEntries(

              slots.map((k, j) => [

                k,

                {
                  team: sequence[j],
                  names: ''
                }

              ])

            )

          };

        }

      )

    };

  }


  // ==================================================
  // VALIDASI JADUAL
  // ==================================================

  function validate(data, period) {

    if (

      !data ||

      data.period !== period ||

      !periodOK(period) ||

      !data.teams ||

      !Array.isArray(data.rows) ||

      data.rows.length !== daysIn(period) ||

      !letters.every(
        k =>
          textOK(data.teams[k]) &&
          data.teams[k].trim()
      )

    ) {

      throw Error(
        'Jadual atau nama pasukan tidak lengkap.'
      );

    }

    data.rows.forEach((r, i) => {

      if (

        r.date !==
          period + '-' +
          String(i + 1).padStart(2, '0') ||

        !r.shifts ||

        !slots.every(
          k =>
            r.shifts[k] &&
            letters.includes(r.shifts[k].team) &&
            textOK(r.shifts[k].names)
        )

      ) {

        throw Error(
          'Rekod tarikh atau syif tidak sah pada hari ' +
          (i + 1) + '.'
        );

      }

    });

    return {

      period,

      teams: Object.fromEntries(
        letters.map(k => [
          k,
          data.teams[k].trim()
        ])
      ),

      rows: data.rows.map(r => ({

        date: r.date,

        shifts: Object.fromEntries(
          slots.map(k => [

            k,

            {
              team: r.shifts[k].team,
              names: r.shifts[k].names.trim()
            }

          ])
        )

      }))

    };

  }


  // ==================================================
  // PENGURUSAN SESI MODUL
  // ==================================================

  let state = null;

  let serial = 0;

  const root = () =>
    document.getElementById(
      'duty-schedule-root'
    );

  const el = id =>
    document.getElementById('ds-' + id);

  const auth = () =>
    window.hrmsFirebase?.auth?.currentUser;

  const user = () =>
    typeof currentUser === 'undefined'
      ? null
      : currentUser;

  const valid = s =>
    state === s &&
    user()?.id === s.uid &&
    auth()?.uid === s.uid;

  const admin = s =>
    valid(s) &&
    s.admin &&
    user()?.role === 'ADMIN';

  const db = () =>
    window.hrmsFirebase.db;

  const ref = (s, collection, period) =>
    s.sdk.doc(
      db(),
      collection,
      period
    );


  // ==================================================
  // MESEJ STATUS MODUL
  // ==================================================

  const msg = (s, t, kind = 'info') => {

    if (valid(s) && el('message')) {

      el('message').textContent = t;

      el('message').dataset.kind = kind;

    }

  };


  function make(tag, text, cls) {

    const n = document.createElement(tag);

    if (text !== undefined) {
      n.textContent = text;
    }

    if (cls) {
      n.className = cls;
    }

    return n;

  }


  // ==================================================
  // KAWALAN BUTANG ADMIN DAN STAFF
  // ==================================================

  function refreshButtons(s) {

    if (!valid(s) || !el('month')) {
      return;
    }

    el('month').disabled =
      s.busy || s.editing;

    el('refresh').disabled =
      s.busy || s.editing;

for (const k of [

  'generate',
  'edit',
  'save',
  'delete',
  'cancel',
  'publish',
  'published',
  'draft'

]) {

  el(k).hidden = !s.admin;

  el(k).disabled = s.busy;

}    

    el('generate').disabled =

      s.busy ||
      s.editing ||
      !s.loaded ||
      !!s.published ||
      s.revision > 0;

    el('edit').disabled =

      s.busy ||
      s.editing ||
      !s.data ||
      s.mode !== 'draft' ||
      !s.loaded;

    el('save').disabled =

      s.busy ||
      !s.editing ||
      !s.dirty;

    el('cancel').disabled =

  s.busy ||
  !s.editing;


// KAWAL BUTANG PADAM JADUAL

el('delete').disabled =

  s.busy ||
  s.editing ||
  s.dirty ||
  !s.loaded ||
  (!s.revision && !s.published);

    el('publish').disabled =

      s.busy ||
      s.editing ||
      s.dirty ||
      !s.loaded ||
      s.mode !== 'draft' ||
      s.revision < 1 ||
      s.published?.revision === s.revision;

    el('published').disabled =

      s.busy ||
      s.editing ||
      !s.published ||
      s.mode === 'published';

    el('draft').disabled =

      s.busy ||
      s.editing ||
      s.mode === 'draft' ||
      !s.draft;

    el('print').disabled =

      s.busy ||
      s.editing ||
      !s.data ||
      s.dirty;

    el('share').disabled =

      s.busy ||
      s.editing ||
      !s.published;

    el('filter').disabled =

      s.editing ||
      !s.data;

    el('badge').textContent =

      s.editing
        ? 'MODE EDIT'
        : s.mode === 'published' && s.data
          ? 'DITERBITKAN'
          : s.revision > 0
            ? 'DRAF DISIMPAN'
            : s.data
              ? 'DRAF BAHARU'
              : 'BELUM ADA JADUAL';

    el('badge').dataset.mode = s.mode;

  }


  // ==================================================
  // PAPARAN UTAMA JADUAL BERTUGAS
  // ==================================================

  function ui(s) {

    root().innerHTML = `

      <div class="ds-app">

        <div class="ds-head">

          <div>

            <h2>Jadual Bertugas 24 Jam</h2>

            <p>
              ST JOHN AMBULANS MALAYSIA · PROGRAM HOTSPOT 999
            </p>

          </div>

          <span id="ds-badge"
                class="ds-badge">
          </span>

        </div>


        <div class="ds-controls">

          <label>

            Bulan / Tahun

            <input id="ds-month"
                   type="month"
                   min="2000-01"
                   max="2099-12">

          </label>

          <label>

            Tapis pasukan

            <select id="ds-filter">

              <option value="">
                Semua pasukan
              </option>

              <option>A</option>
              <option>B</option>
              <option>C</option>
              <option>D</option>

            </select>

          </label>

          <button id="ds-refresh"
                  type="button"
                  class="btn btn-secondary">

            Muat semula

          </button>

        </div>


        <div class="ds-actions">

          <button id="ds-generate"
                  type="button"
                  class="btn btn-primary">

            Jana automatik

          </button>

          <button id="ds-edit"
                  type="button"
                  class="btn btn-secondary">

            EDIT

          </button>

          <button id="ds-save"
                  type="button"
                  class="btn btn-success">

            SAVE

          </button>

          <button
  id="ds-delete"
  type="button"
  class="btn btn-danger"
  hidden
>
  <i data-lucide="trash-2"
     style="width:16px;height:16px;">
  </i>
  PADAM
</button>

          <button id="ds-cancel"
                  type="button"
                  class="btn btn-secondary">

            Batal edit

          </button>

          <button id="ds-publish"
                  type="button"
                  class="btn btn-primary">

            Terbit kepada STAFF

          </button>

          <button id="ds-published"
                  type="button"
                  class="btn btn-outline-primary">

            VIEW terbitan

          </button>

          <button id="ds-draft"
                  type="button"
                  class="btn btn-outline-primary">

            VIEW draf

          </button>

          <button id="ds-print"
                  type="button"
                  class="btn btn-secondary">

            Cetak / PDF

          </button>

          <button id="ds-share"
                  type="button"
                  class="btn btn-success">

            Kongsi WhatsApp

          </button>

        </div>


        <p id="ds-message"
           role="status"
           aria-live="polite">
        </p>

        <div id="ds-teams"
             class="ds-teams">
        </div>

        <p id="ds-period-title"
           class="ds-period">
        </p>

        <div id="ds-table-wrap"
             class="ds-table-wrap">
        </div>

        <p class="ds-foot">

          Syif malam berakhir pada
          08:00 hari berikutnya.

          Cuti 1 dan Cuti 2 ialah rehat jadual,
          bukan potongan kelayakan cuti tahunan.

        </p>

      </div>

    `;


    el('month').value = s.period;

    el('month').onchange = () => {

      const p = el('month').value;

      if (periodOK(p)) {

        load(s, p);

      } else {

        el('month').value = s.period;

      }

    };

    el('filter').onchange = () =>
      draw(s);

    el('refresh').onclick = () =>
      load(s, s.period);

    el('generate').onclick = () =>
      newDraft(s);


    // BUTANG EDIT

    el('edit').onclick = () => {

      if (!admin(s) || !s.data || s.busy) {
        return;
      }

      s.before = clone(s.data);

      s.editing = true;

      el('filter').value = '';

      draw(s);

      msg(
        s,
        'Edit nama pasukan atau syif. Nama khas setiap sel mengatasi nama pasukan.'
      );

    };


    // BATAL EDIT

    el('cancel').onclick = () => {

      if (!admin(s) || !s.editing) {
        return;
      }

      if (

        s.dirty &&

        !confirm(
          'Batalkan perubahan yang belum disimpan?'
        )

      ) {

        return;

      }

      s.data = clone(s.before);

      s.editing = false;

      s.dirty = false;

      s.before = null;

      draw(s);

      msg(s, 'Mode lihat.');

    };


    // BUTANG SAVE

    el('save').onclick = () =>
  save(s);


// BUTANG PADAM JADUAL

el('delete').onclick = () =>
  deleteSchedule(s);


    // TERBITKAN KEPADA STAFF

    el('publish').onclick = () =>
      publish(s);


    // LIHAT JADUAL RASMI

    el('published').onclick = () => {

      if (s.published) {

        s.mode = 'published';

        s.data = clone(s.published.data);

        draw(s);

        msg(
          s,
          'Ini versi yang dilihat oleh STAFF.'
        );

      }

    };


    // LIHAT DRAF ADMIN

    el('draft').onclick = () => {

      if (s.draft) {

        s.mode = 'draft';

        s.data = clone(s.draft);

        draw(s);

        msg(
          s,
          'Ini versi draf ADMIN.'
        );

      }

    };

    el('print').onclick = () =>
      printSchedule(s);

    el('share').onclick = () =>
      share(s);

    refreshButtons(s);

  }


  // ==================================================
  // PAPARKAN NAMA PASUKAN
  // ==================================================

  function draw(s) {

    if (!valid(s) || !el('teams')) {
      return;
    }

    const legend = el('teams');

    const container = el('table-wrap');

    legend.replaceChildren();

    container.replaceChildren();

    el('period-title').textContent =
      'Bulan: ' + monthLabel(s.period);

    if (!s.data) {

      container.append(

        make(
          'p',

          s.admin

            ? 'Tiada jadual. Tekan Jana automatik.'

            : 'Jadual bulan ini belum diterbitkan oleh ADMIN.',

          'ds-empty'
        )

      );

      refreshButtons(s);

      return;

    }

    for (const k of letters) {

      const card = make(
        'div',
        undefined,
        'ds-team ds-team-' + k
      );

      card.append(
        make('strong', 'TEAM ' + k)
      );

      if (s.editing) {

        const input = make('textarea');

        input.rows = 3;

        input.maxLength = 300;

        input.value = s.data.teams[k];

        input.setAttribute(
          'aria-label',
          'Nama TEAM ' + k
        );

        input.oninput = () => {

          s.data.teams[k] = input.value;

          s.dirty = true;

          refreshButtons(s);

        };

        card.append(input);

      } else {

        card.append(

          make(
            'div',
            s.data.teams[k],
            'ds-names'
          )

        );

      }

      legend.append(card);

    }

    container.append(

      buildTable(
        s.data,
        s.editing ? s : null,
        el('filter').value
      )

    );

    refreshButtons(s);

  }


  // ==================================================
  // BINA JADUAL DIGITAL BULANAN
  // ==================================================

  function buildTable(data, s, filter = '') {

    const table = make(
      'table',
      undefined,
      'ds-table'
    );

    const head = make('thead');

    const tr = make('tr');

    [
      'Hari',
      'Tarikh',
      ...headings
    ].forEach(x => {

      tr.append(make('th', x));

    });

    head.append(tr);

    table.append(head);

    const body = make('tbody');

    for (const r of data.rows) {

      const row = make('tr');

      row.append(

        make('td', weekday(r.date)),

        make('td', dayLabel(r.date))

      );

      for (const k of slots) {

        const cell = r.shifts[k];

        const td = make('td');

        const team = make(

          'div',

          'TEAM ' + cell.team,

          'ds-cell-team ds-team-' + cell.team

        );

        if (

          filter &&
          cell.team !== filter

        ) {

          td.classList.add('ds-muted');

        }


        // MOD EDIT ADMIN

        if (s) {

          const select = make('select');

          select.setAttribute(
            'aria-label',
            r.date + ' ' + k + ' pasukan'
          );

          for (const l of letters) {

            const o = make(
              'option',
              'TEAM ' + l
            );

            o.value = l;

            select.append(o);

          }

          select.value = cell.team;


          // RUANG EDIT NAMA ANGGOTA

          const inp = make('textarea');

          inp.rows = 2;

          inp.maxLength = 300;

          inp.placeholder =
            'Kosong = ikut nama pasukan';

          inp.value = cell.names;

          inp.setAttribute(
            'aria-label',
            r.date + ' ' + k + ' nama khas'
          );

          select.onchange = () => {

            cell.team = select.value;

            s.dirty = true;

            team.textContent =
              'TEAM ' + cell.team;

            team.className =
              'ds-cell-team ds-team-' +
              cell.team;

            refreshButtons(s);

          };

          inp.oninput = () => {

            cell.names = inp.value;

            s.dirty = true;

            refreshButtons(s);

          };

          td.append(
            team,
            select,
            inp
          );

        } else {

          td.append(

            team,

            make(
              'div',
              cell.names || data.teams[cell.team],
              'ds-names'
            )

          );

        }

        row.append(td);

      }

      body.append(row);

    }

    table.append(body);

    return table;

  }


  // ==================================================
  // BACA REKOD FIREBASE
  // ==================================================

  function readDocument(s, payload) {

    const data = validate(
      payload,
      s.period
    );

    if (

      !Number.isInteger(payload.revision) ||

      payload.revision < 1

    ) {

      throw Error(
        'Versi jadual tidak sah.'
      );

    }

    return {

      data,

      revision: payload.revision

    };

  }


  // ==================================================
  // MUATKAN JADUAL FIREBASE
  // ==================================================

  async function load(s, period) {

    if (

      !valid(s) ||

      s.busy ||

      s.editing ||

      !periodOK(period)

    ) {

      return;

    }

    const ticket = ++serial;

    s.unsub?.();

    s.unsub = null;

    s.period = period;

    s.busy = true;

    s.loaded = false;

    s.data = null;

    s.draft = null;

    s.published = null;

    s.revision = 0;

    s.dirty = false;

    s.editing = false;

    s.mode = s.admin
      ? 'draft'
      : 'published';

    el('month').value = period;

    draw(s);

    msg(s, 'Memuatkan jadual Firebase...');

    try {

      s.sdk ??= await import(SDK);

      if (

        !valid(s) ||

        serial !== ticket

      ) {

        return;

      }


      // BACA DRAF DAN TERBITAN ADMIN

      if (s.admin) {

        const [draft, pub] = await Promise.all([

          s.sdk.getDocFromServer(

            ref(
              s,
              'duty_schedule_drafts',
              period
            )

          ),

          s.sdk.getDocFromServer(

            ref(
              s,
              'duty_schedules',
              period
            )

          )

        ]);

        if (

          !valid(s) ||

          serial !== ticket

        ) {

          return;

        }

        if (pub.exists()) {

          s.published = readDocument(
            s,
            pub.data()
          );

        }

        if (draft.exists()) {

          const d = readDocument(
            s,
            draft.data()
          );

          s.draft = d.data;

          s.revision = d.revision;

          s.data = clone(d.data);

        } else if (s.published) {

          s.mode = 'published';

          s.data = clone(
            s.published.data
          );

        }

        s.loaded = true;

        msg(

          s,

          s.data

            ? (

                s.mode === 'draft'

                  ? 'Draf dimuatkan. STAFF hanya melihat versi diterbitkan.'

                  : 'Versi diterbitkan dimuatkan.'

              )

            : 'Belum ada jadual bulan ini.'

        );

      } else {


        // STAFF BACA JADUAL RASMI SECARA REALTIME

        s.unsub = s.sdk.onSnapshot(

          ref(
            s,
            'duty_schedules',
            period
          ),

          {
            includeMetadataChanges: true
          },

          snap => {

            if (

              !valid(s) ||

              serial !== ticket

            ) {

              return;

            }

            try {

              s.published = snap.exists()

                ? readDocument(
                    s,
                    snap.data()
                  )

                : null;

              s.data = s.published

                ? clone(s.published.data)

                : null;

              s.loaded =
                !snap.metadata.fromCache;

              s.busy = false;

              msg(

                s,

                snap.metadata.fromCache

                  ? 'Menunggu pengesahan sambungan Firebase...'

                  : s.data

                    ? 'Jadual rasmi terkini daripada ADMIN.'

                    : 'ADMIN belum menerbitkan jadual bulan ini.'

              );

              draw(s);

            } catch (e) {

              s.data = null;

              s.published = null;

              s.busy = false;

              draw(s);

              msg(
                s,
                e.message,
                'error'
              );

            }

          },

          e => {

            if (

              valid(s) &&

              serial === ticket

            ) {

              s.busy = false;

              s.data = null;

              s.published = null;

              draw(s);

              msg(
                s,
                'Gagal membaca jadual: ' +
                e.message,
                'error'
              );

            }

          }

        );

      }

    } catch (e) {

      if (

        valid(s) &&

        serial === ticket

      ) {

        msg(
          s,
          'Gagal memuatkan jadual: ' +
          e.message,
          'error'
        );

      }

    } finally {

      if (

        valid(s) &&

        serial === ticket

      ) {

        s.busy = false;

        draw(s);

      }

    }

  }


  // ==================================================
  // JANA JADUAL BULAN BAHARU
  // ==================================================

  async function newDraft(s) {

    if (

      !admin(s) ||

      s.busy ||

      !s.loaded ||

      s.revision ||

      s.published

    ) {

      return;

    }

    s.busy = true;

    refreshButtons(s);

    try {

      let teams = defaults;

      const prev = previousPeriod(
        s.period
      );


      // AMBIL NAMA PASUKAN BULAN SEBELUMNYA

      if (periodOK(prev)) {

        const old =
          await s.sdk.getDocFromServer(

            ref(
              s,
              'duty_schedule_drafts',
              prev
            )

          );

        if (!valid(s)) {
          return;
        }

        if (old.exists()) {

          teams = validate(
            old.data(),
            prev
          ).teams;

        }

      }

      if (!valid(s)) {
        return;
      }

      s.data = generate(
        s.period,
        teams
      );

      s.mode = 'draft';

      s.editing = true;

      s.before = null;

      s.dirty = true;

      el('filter').value = '';

      msg(

        s,

        'Jadual telah dijana. Semak nama, syif dan pertindihan sebelum SAVE.'

      );

    } catch (e) {

      if (valid(s)) {

        msg(
          s,
          'Jana gagal: ' + e.message,
          'error'
        );

      }

    } finally {

      if (valid(s)) {

        s.busy = false;

        draw(s);

      }

    }

  }


  // ==================================================
  // SAVE DRAF KE FIREBASE
  // ==================================================

  async function save(s) {

    if (

      !admin(s) ||

      s.busy ||

      !s.editing ||

      !s.dirty

    ) {

      return;

    }

    let data;

    try {

      data = validate(
        s.data,
        s.period
      );

    } catch (e) {

      msg(
        s,
        e.message,
        'error'
      );

      return;

    }

    s.busy = true;

    refreshButtons(s);

    try {

      const expected = s.revision;

      const next = expected + 1;

      const r = ref(

        s,

        'duty_schedule_drafts',

        s.period

      );

      await s.sdk.runTransaction(

        db(),

        async tx => {

          if (!admin(s)) {

            throw Error(
              'Sesi ADMIN tamat.'
            );

          }

          const old = await tx.get(r);

          if (

            (
              old.exists()
                ? old.data().revision
                : 0
            ) !== expected

          ) {

            throw Error(

              'Draf diubah oleh ADMIN lain. Batal edit, muat semula dan semak perubahan.'

            );

          }

          tx.set(r, {

            ...data,

            revision: next,

            updated_by_uid: s.uid,

            updated_at:
              s.sdk.serverTimestamp()

          });

        }

      );

      if (!valid(s)) {
        return;
      }

      s.revision = next;

      s.draft = clone(data);

      s.data = clone(data);

      s.dirty = false;

      s.editing = false;

      s.before = null;

      msg(

        s,

        'Draf disimpan. Tekan Terbit kepada STAFF untuk mengongsikan versi ini.',

        'success'

      );

    } catch (e) {

      if (valid(s)) {

        msg(
          s,
          'SAVE gagal: ' + e.message,
          'error'
        );

      }

    } finally {

      if (valid(s)) {

        s.busy = false;

        draw(s);

      }

    }

  }


  // ==================================================
  // TERBITKAN JADUAL KEPADA SEMUA STAFF
  // ==================================================

  async function publish(s) {

    if (

      !admin(s) ||

      s.busy ||

      s.editing ||

      s.dirty ||

      s.mode !== 'draft' ||

      !s.revision

    ) {

      return;

    }

    if (

      !confirm(

        'Terbitkan jadual ' +

        monthLabel(s.period) +

        ' kepada semua STAFF? Pastikan semua syif telah disemak.'

      )

    ) {

      return;

    }

    s.busy = true;

    refreshButtons(s);

    try {

      const expected = s.revision;

      const draft = ref(

        s,

        'duty_schedule_drafts',

        s.period

      );

      const pub = ref(

        s,

        'duty_schedules',

        s.period

      );

      let publishedData;

      await s.sdk.runTransaction(

        db(),

        async tx => {

          if (!admin(s)) {

            throw Error(
              'Sesi ADMIN tamat.'
            );

          }

          const d = await tx.get(draft);

          const p = await tx.get(pub);

          if (

            !d.exists() ||

            d.data().revision !== expected ||

            (

              p.exists() &&

              p.data().revision > expected

            )

          ) {

            throw Error(
              'Versi berubah. Muat semula.'
            );

          }

          const data = validate(
            d.data(),
            s.period
          );

          tx.set(pub, {

            ...data,

            revision: expected,

            published_by_uid: s.uid,

            published_at:
              s.sdk.serverTimestamp()

          });

          publishedData = data;

        }

      );

      if (!valid(s)) {
        return;
      }

      s.published = {

        data: clone(publishedData),

        revision: expected

      };

      s.mode = 'published';

      s.data = clone(publishedData);

      msg(

        s,

        'Jadual telah diterbitkan kepada semua STAFF. Boleh dikongsi melalui WhatsApp.',

        'success'

      );

    } catch (e) {

      if (valid(s)) {

        msg(
          s,
          'Terbit gagal: ' + e.message,
          'error'
        );

      }

    } finally {

      if (valid(s)) {

        s.busy = false;

        draw(s);

      }

    }

  }

// ==================================================
// PADAM JADUAL BERTUGAS BULANAN - ADMIN SAHAJA
// ==================================================

async function deleteSchedule(s) {

  // SEMAK AKSES ADMIN

  if (

    !admin(s) ||
    s.busy ||
    s.editing ||
    s.dirty ||
    !s.loaded ||
    (!s.revision && !s.published)

  ) return;


  const period = s.period;

  const expectedDraft = s.revision || 0;

  const expectedPublished =
    s.published?.revision || 0;


  // MESEJ PENGESAHAN

  const warning = expectedPublished

    ? 'Draf dan jadual rasmi akan dipadam.\n' +
      'STAFF tidak lagi dapat melihat jadual ini.'

    : 'Draf jadual bulan ini akan dipadam.';


  const confirmed = confirm(

    'PADAM JADUAL BERTUGAS\n\n' +

    'Bulan: ' + monthLabel(period) + '\n\n' +

    warning + '\n\n' +

    'Jadual bulan lain tidak akan terjejas.\n\n' +

    'Tindakan ini tidak boleh dibatalkan.\n\n' +

    'Adakah anda pasti mahu memadam jadual ini?'

  );


  if (!confirmed) return;


  s.busy = true;

  refreshButtons(s);


  try {

    // RUJUKAN DRAF JADUAL

    const draftRef = ref(

      s,
      'duty_schedule_drafts',
      period

    );


    // RUJUKAN JADUAL TERBITAN STAFF

    const publishedRef = ref(

      s,
      'duty_schedules',
      period

    );


    // PADAM MELALUI TRANSAKSI FIREBASE

    await s.sdk.runTransaction(

      db(),

      async transaction => {

        if (!admin(s)) {

          throw new Error(
            'Sesi ADMIN telah tamat.'
          );

        }


        const draftSnap =
          await transaction.get(draftRef);

        const publishedSnap =
          await transaction.get(publishedRef);


        // SEMAK JIKA REKOD TELAH BERUBAH

        const draftRevision = draftSnap.exists()

          ? draftSnap.data().revision
          : 0;


        const publishedRevision =
          publishedSnap.exists()

          ? publishedSnap.data().revision
          : 0;


        if (

          draftRevision !== expectedDraft ||

          publishedRevision !== expectedPublished

        ) {

          throw new Error(

            'Jadual telah berubah. ' +
            'Sila muat semula sebelum memadam.'

          );

        }


        if (!admin(s)) {

          throw new Error(
            'Sesi ADMIN telah tamat.'
          );

        }


        // PADAM DRAF BULAN DIPILIH

        if (draftSnap.exists()) {

          transaction.delete(draftRef);

        }


        // PADAM JADUAL TERBITAN BULAN DIPILIH

        if (publishedSnap.exists()) {

          transaction.delete(publishedRef);

        }

      }

    );


    if (!valid(s)) return;


    // KOSONGKAN PAPARAN SELEPAS BERJAYA

    s.data = null;

    s.draft = null;

    s.published = null;

    s.revision = 0;

    s.editing = false;

    s.dirty = false;

    s.before = null;

    s.mode = 'draft';

    s.loaded = true;


    msg(

      s,

      'Jadual ' + monthLabel(period) +

      ' berjaya dipadam. ' +

      'Tekan Jana automatik untuk membina jadual baharu.',

      'success'

    );


  } catch (err) {

    console.error(
      'Ralat padam jadual:', err
    );


    if (valid(s)) {

      msg(

        s,

        'Gagal memadam jadual: ' + err.message,

        'error'

      );

    }


  } finally {

    if (valid(s)) {

      s.busy = false;

      draw(s);

    }

  }

}

// ==================================================
// TAMAT FUNGSI PADAM JADUAL BERTUGAS
// ==================================================
  // ==================================================
  // SHARE JADUAL MELALUI WHATSAPP
  // ==================================================

  function share(s) {

    if (

      !valid(s) ||

      !s.published ||

      s.busy ||

      s.editing

    ) {

      return;

    }

    const link = new URL(

      location.pathname,

      location.origin

    );

    link.searchParams.set(

      'jadual',

      s.period

    );

    const text =

      'ST JOHN AMBULANS MALAYSIA — PROGRAM HOTSPOT 999\n' +

      'Jadual Bertugas ' +

      monthLabel(s.period) +

      '\nVersi rasmi ' +

      s.published.revision +

      '\n\nLihat jadual penuh dalam STAFF HRMS (log masuk diperlukan):\n' +

      link.href;

    const url =

      'https://wa.me/?text=' +

      encodeURIComponent(text);

    window.open(

      url,

      '_blank',

      'noopener,noreferrer'

    );

    msg(

      s,

      'Pilih penerima dalam WhatsApp dan tekan Hantar. Jadual PDF boleh disimpan melalui Cetak / PDF.'

    );

  }


  // ==================================================
  // CETAK JADUAL / SIMPAN PDF A4 LANDSCAPE
  // ==================================================

  function printSchedule(s) {

    if (

      !valid(s) ||

      s.busy ||

      s.editing ||

      s.dirty ||

      !s.data

    ) {

      return;

    }

    const w = window.open(
      '',
      '_blank'
    );

    if (!w) {

      msg(

        s,

        'Benarkan pop-up untuk cetak jadual.',

        'error'

      );

      return;

    }

    try {

      const d = w.document;

      d.open();

      d.write(`

        <!doctype html>

        <html lang="ms">

        <head>

          <meta charset="utf-8">

          <title>
            Jadual Bertugas SJAM
          </title>

          <style>

            @page {
              size: A4 landscape;
              margin: 8mm;
            }

            * {
              box-sizing: border-box;
            }

            body {
              font: 10px Arial, sans-serif;
              color: #111;
            }

            h1, h2, p {
              text-align: center;
              margin: 4px 0;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
            }

            th, td {
              border: 1px solid #333;
              text-align: center;
              vertical-align: top;
              padding: 3px;
              white-space: pre-line;
              overflow-wrap: anywhere;
            }

            th {
              background: #ddd;
            }

            thead {
              display: table-header-group;
            }

            tr {
              break-inside: avoid;
              page-break-inside: avoid;
            }

            th:first-child,
            th:nth-child(2) {
              width: 10%;
            }

            .ds-cell-team {
              font-weight: bold;
              padding: 3px;
            }

            .ds-team-A {
              background: #ffc4c4;
            }

            .ds-team-B {
              background: #ffd95c;
            }

            .ds-team-C {
              background: #a9df82;
            }

            .ds-team-D {
              background: #79d5f7;
            }

            .ds-names {
              white-space: pre-line;
              padding: 3px;
            }

            * {
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }

          </style>

        </head>

        <body></body>

        </html>

      `);

      d.close();

      const add = (tag, text) => {

        const n = d.createElement(tag);

        n.textContent = text;

        d.body.append(n);

      };

      add(

        'h1',

        'ST JOHN AMBULANS MALAYSIA — PROGRAM HOTSPOT 999'

      );

      add(

        'h2',

        'JADUAL BERTUGAS 24 JAM — ' +

        monthLabel(s.period).toUpperCase()

      );

      add(

        'p',

        s.mode === 'published'

          ? 'JADUAL RASMI — Versi ' +
            s.published.revision

          : 'DRAF ADMIN — BELUM MESTI DITERBITKAN'

      );

      d.body.append(

        d.importNode(

          buildTable(s.data, null),

          true

        )

      );

      add(

        'p',

        'Syif malam berakhir pada 08:00 hari berikutnya.'

      );

      w.focus();

      setTimeout(
        () => w.print(),
        250
      );

    } catch (e) {

      w.close();

      msg(

        s,

        'Cetak gagal: ' + e.message,

        'error'

      );

    }

  }


  // ==================================================
  // HENTIKAN MODUL SELEPAS LOGOUT
  // ==================================================

  function stop() {

    serial++;

    const old = state;

    state = null;

    old?.unsub?.();

    if (root()) {

      root().replaceChildren();

    }

    const menu = document.getElementById(
      'menu-duty-schedule'
    );

    if (menu) {

      menu.hidden = true;

    }

  }


  // ==================================================
  // AKTIFKAN MODUL ADMIN DAN STAFF
  // ==================================================

  function init() {

    stop();

    const u = user();

    const uid = auth()?.uid;

    if (

      !u ||

      !uid ||

      u.id !== uid ||

      ![
        'ADMIN',
        'STAFF',
        'SUPERVISOR'
      ].includes(u.role) ||

      !root()

    ) {

      return;

    }

    const menu = document.getElementById(
      'menu-duty-schedule'
    );

    if (menu) {

      menu.hidden = false;

    }

    const p = new URLSearchParams(

      location.search

    ).get('jadual');

    state = {

      uid,

      admin: u.role === 'ADMIN',

      period: periodOK(p)

        ? p

        : currentPeriod(),

      mode: 'draft',

      sdk: null,

      busy: false,

      editing: false,

      dirty: false,

      loaded: false,

      data: null,

      draft: null,

      published: null,

      revision: 0,

      unsub: null

    };


    // BUKA JADUAL TERUS DARIPADA PAUTAN WHATSAPP

    if (

      periodOK(p) &&

      typeof navigateTab === 'function'

    ) {

      navigateTab('duty-schedule');

    }

  }


  // ==================================================
  // BUKA HALAMAN JADUAL
  // ==================================================

  function open() {

    const s = state;

    if (

      !s ||

      !valid(s) ||

      !root()

    ) {

      return;

    }

    if (!el('month')) {

      ui(s);

      load(s, s.period);

    }

  }


  // ==================================================
  // SAMBUNG MODUL KEPADA INDEX.HTML
  // ==================================================

  window.DutySchedule = {

    init,

    open,

    stop

  };

})();

// ==================================================
// TAMAT MODUL JADUAL BERTUGAS DIGITAL SJAM
// ==================================================
