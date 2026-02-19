/* ============================================================
   SISTEMA DE CONTROL DE ASISTENCIA ESTUDIANTIL
   app.js — Lógica completa (localStorage)
   ============================================================ */

'use strict';

/* ────────────────────────────────────────────────────────────
   DB — Capa de datos (localStorage)
   ──────────────────────────────────────────────────────────── */
const DB = (() => {
  const KEY = { cursos: 'ase_cursos', estudiantes: 'ase_estudiantes', asistencia: 'ase_asistencia' };

  const load  = k => JSON.parse(localStorage.getItem(k) || '[]');
  const save  = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const newId = arr => arr.length ? Math.max(...arr.map(x => x.id)) + 1 : 1;

  /* ── Cursos ── */
  const getCursos   = () => load(KEY.cursos);
  const saveCursos  = v  => save(KEY.cursos, v);

  const addCurso = ({ nombre, descripcion }) => {
    const arr = getCursos();
    if (arr.find(c => c.nombre.toLowerCase() === nombre.toLowerCase()))
      throw new Error('Ya existe un curso con ese nombre.');
    const c = { id: newId(arr), nombre: nombre.trim(), descripcion: (descripcion || '').trim(), creado_en: new Date().toISOString() };
    arr.push(c); saveCursos(arr); return c;
  };

  const updateCurso = (id, { nombre, descripcion }) => {
    const arr = getCursos();
    const idx = arr.findIndex(c => c.id === id);
    if (idx === -1) throw new Error('Curso no encontrado.');
    if (arr.find(c => c.id !== id && c.nombre.toLowerCase() === nombre.toLowerCase()))
      throw new Error('Ya existe un curso con ese nombre.');
    arr[idx] = { ...arr[idx], nombre: nombre.trim(), descripcion: (descripcion || '').trim() };
    saveCursos(arr); return arr[idx];
  };

  const deleteCurso = id => {
    const est = getEstudiantes().filter(e => e.curso_id === id);
    if (est.length) throw new Error(`No se puede eliminar: tiene ${est.length} estudiante(s) asignado(s).`);
    saveCursos(getCursos().filter(c => c.id !== id));
  };

  /* ── Estudiantes ── */
  const getEstudiantes  = () => load(KEY.estudiantes);
  const saveEstudiantes = v  => save(KEY.estudiantes, v);

  const addEstudiante = ({ apellidos, nombres, curso_id }) => {
    const arr = getEstudiantes();
    const e = { id: newId(arr), apellidos: apellidos.trim(), nombres: nombres.trim(), curso_id: Number(curso_id), creado_en: new Date().toISOString() };
    arr.push(e); saveEstudiantes(arr); return e;
  };

  const addEstudiantesLote = (lista) => {
    const arr = getEstudiantes();
    let base = arr.length ? Math.max(...arr.map(x => x.id)) : 0;
    const nuevos = lista.map(({ apellidos, nombres, curso_id }) => ({
      id: ++base,
      apellidos: apellidos.trim(),
      nombres: nombres.trim(),
      curso_id: Number(curso_id),
      creado_en: new Date().toISOString()
    }));
    saveEstudiantes([...arr, ...nuevos]);
    return nuevos.length;
  };

  const updateEstudiante = (id, { apellidos, nombres, curso_id }) => {
    const arr = getEstudiantes();
    const idx = arr.findIndex(e => e.id === id);
    if (idx === -1) throw new Error('Estudiante no encontrado.');
    arr[idx] = { ...arr[idx], apellidos: apellidos.trim(), nombres: nombres.trim(), curso_id: Number(curso_id) };
    saveEstudiantes(arr); return arr[idx];
  };

  const deleteEstudiante = id => {
    saveEstudiantes(getEstudiantes().filter(e => e.id !== id));
    save(KEY.asistencia, load(KEY.asistencia).filter(a => a.estudiante_id !== id));
  };

  /* ── Asistencia ── */
  const getAsistencia  = () => load(KEY.asistencia);
  const saveAsistencia = v  => save(KEY.asistencia, v);

  const getAsistenciaPorCursoFecha = (curso_id, fecha) =>
    getAsistencia().filter(a => a.curso_id === Number(curso_id) && a.fecha === fecha);

  const saveAsistenciaDiaria = (curso_id, fecha, registros) => {
    const all = getAsistencia().filter(a => !(a.curso_id === Number(curso_id) && a.fecha === fecha));
    const nuevos = registros.map(r => ({
      id: 0, // will be recalculated
      estudiante_id: r.estudiante_id,
      curso_id: Number(curso_id),
      fecha,
      estado: r.estado,
      comentario: r.comentario || '',
      registrado_en: new Date().toISOString()
    }));
    const merged = [...all, ...nuevos];
    let base = merged.length ? Math.max(...merged.filter(x => x.id).map(x => x.id), 0) : 0;
    nuevos.forEach(n => n.id = ++base);
    saveAsistencia(merged);
  };

  const getAsistenciaRango = (desde, hasta, curso_id) => {
    return getAsistencia().filter(a => {
      const ok_fecha = a.fecha >= desde && a.fecha <= hasta;
      const ok_curso = !curso_id || a.curso_id === Number(curso_id);
      return ok_fecha && ok_curso;
    });
  };

  return {
    getCursos, addCurso, updateCurso, deleteCurso,
    getEstudiantes, addEstudiante, addEstudiantesLote, updateEstudiante, deleteEstudiante,
    getAsistencia, getAsistenciaPorCursoFecha, saveAsistenciaDiaria, getAsistenciaRango
  };
})();

/* ────────────────────────────────────────────────────────────
   App — Navegación, toasts, confirm dialog
   ──────────────────────────────────────────────────────────── */
const App = (() => {
  let _confirmCb = null;

  const navigate = (view) => {
    document.querySelectorAll('.view').forEach(v => { v.style.display = 'none'; v.classList.remove('active'); });
    document.querySelectorAll('.nav-btn').forEach(b => { b.classList.remove('active'); b.removeAttribute('aria-current'); });
    const el = document.getElementById(`view-${view}`);
    if (el) { el.style.display = ''; el.classList.add('active'); }
    const btn = document.getElementById(`nav-${view}`);
    if (btn) { btn.classList.add('active'); btn.setAttribute('aria-current', 'page'); }
    // Close mobile menu
    document.querySelector('.app-nav')?.classList.remove('open');
    // Refresh views
    if (view === 'estudiantes') StudentManager.render();
    if (view === 'cursos')      CourseManager.render();
    if (view === 'reportes')    ReportsView.init();
    if (view === 'asistencia')  AttendanceView.init();
  };

  const toggleMenu = () => document.querySelector('.app-nav')?.classList.toggle('open');

  const toast = (msg, type = 'success', duration = 3500) => {
    const c = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.innerHTML = msg;
    c.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, duration);
  };

  const confirm = (msg, cb) => {
    _confirmCb = cb;
    document.getElementById('confirm-msg').textContent = msg;
    document.getElementById('modal-confirm').style.display = 'flex';
  };

  const closeConfirm = (e) => {
    if (e && e.target !== document.getElementById('modal-confirm')) return;
    document.getElementById('modal-confirm').style.display = 'none';
    _confirmCb = null;
  };

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-confirm-delete').onclick = () => {
      if (_confirmCb) _confirmCb();
      document.getElementById('modal-confirm').style.display = 'none';
      _confirmCb = null;
    };
    // Set today's date on inputs
    const today = new Date().toISOString().split('T')[0];
    const attFecha = document.getElementById('att-fecha');
    const repFecha = document.getElementById('rep-fecha');
    if (attFecha) attFecha.value = today;
    if (repFecha) repFecha.value = today;

    CourseManager.render();
    StudentManager.render();
    AttendanceView.init();
    _populateCourseSelects();
  });

  const _populateCourseSelects = () => {
    const cursos = DB.getCursos();
    const selects = ['att-curso', 'rep-curso', 'stu-filter-curso', 'stu-curso', 'bulk-curso'];
    selects.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      const val = el.value;
      const isFilter = ['rep-curso', 'stu-filter-curso'].includes(id);
      el.innerHTML = isFilter
        ? '<option value="">— Todos los cursos —</option>'
        : '<option value="">— Seleccionar curso —</option>';
      cursos.forEach(c => {
        const o = document.createElement('option');
        o.value = c.id; o.textContent = c.nombre;
        el.appendChild(o);
      });
      if (val) el.value = val;
    });
  };

  return { navigate, toggleMenu, toast, confirm, closeConfirm, populateCourseSelects: _populateCourseSelects };
})();

/* ────────────────────────────────────────────────────────────
   CourseManager
   ──────────────────────────────────────────────────────────── */
const CourseManager = (() => {
  const render = () => {
    const cursos = DB.getCursos();
    const grid   = document.getElementById('cur-grid');
    const empty  = document.getElementById('cur-empty');
    if (!cursos.length) {
      grid.innerHTML = ''; empty.style.display = '';
      return;
    }
    empty.style.display = 'none';
    const estudiantes = DB.getEstudiantes();
    grid.innerHTML = cursos.map(c => {
      const count = estudiantes.filter(e => e.curso_id === c.id).length;
      return `
        <div class="course-card glass-card">
          <div class="course-card-header">
            <span class="course-icon">📚</span>
            <div class="course-card-actions">
              <button class="icon-btn" onclick="CourseManager.openModal(${c.id})" title="Editar" aria-label="Editar curso">✏️</button>
              <button class="icon-btn icon-btn-danger" onclick="CourseManager.delete(${c.id})" title="Eliminar" aria-label="Eliminar curso">🗑️</button>
            </div>
          </div>
          <h3 class="course-name">${esc(c.nombre)}</h3>
          ${c.descripcion ? `<p class="course-desc">${esc(c.descripcion)}</p>` : ''}
          <div class="course-meta">
            <span class="course-badge">${count} estudiante${count !== 1 ? 's' : ''}</span>
          </div>
        </div>`;
    }).join('');
  };

  const openModal = (id) => {
    const modal = document.getElementById('modal-curso');
    const title = document.getElementById('modal-curso-title');
    document.getElementById('cur-id').value = id || '';
    if (id) {
      const c = DB.getCursos().find(x => x.id === id);
      document.getElementById('cur-nombre').value = c?.nombre || '';
      document.getElementById('cur-desc').value   = c?.descripcion || '';
      title.textContent = 'Editar Curso';
    } else {
      document.getElementById('cur-nombre').value = '';
      document.getElementById('cur-desc').value   = '';
      title.textContent = 'Nuevo Curso';
    }
    modal.style.display = 'flex';
    document.getElementById('cur-nombre').focus();
  };

  const closeModal = (e) => {
    if (e && e.target !== document.getElementById('modal-curso')) return;
    document.getElementById('modal-curso').style.display = 'none';
  };

  const save = () => {
    const id     = document.getElementById('cur-id').value;
    const nombre = document.getElementById('cur-nombre').value.trim();
    const desc   = document.getElementById('cur-desc').value.trim();
    if (!nombre) { App.toast('⚠️ El nombre del curso es obligatorio.', 'warning'); return; }
    try {
      if (id) DB.updateCurso(Number(id), { nombre, descripcion: desc });
      else    DB.addCurso({ nombre, descripcion: desc });
      document.getElementById('modal-curso').style.display = 'none';
      render();
      App.populateCourseSelects();
      App.toast(id ? '✅ Curso actualizado.' : '✅ Curso creado correctamente.');
    } catch (err) { App.toast(`⚠️ ${err.message}`, 'warning'); }
  };

  const del = (id) => {
    const c = DB.getCursos().find(x => x.id === id);
    App.confirm(`¿Eliminar el curso "${c?.nombre}"? Esta acción no se puede deshacer.`, () => {
      try {
        DB.deleteCurso(id);
        render();
        App.populateCourseSelects();
        App.toast('🗑️ Curso eliminado.');
      } catch (err) { App.toast(`⚠️ ${err.message}`, 'warning'); }
    });
  };

  return { render, openModal, closeModal, save, delete: del };
})();

/* ────────────────────────────────────────────────────────────
   StudentManager
   ──────────────────────────────────────────────────────────── */
const StudentManager = (() => {
  const render = () => {
    const cursoFilter  = document.getElementById('stu-filter-curso')?.value;
    const searchVal    = (document.getElementById('stu-search')?.value || '').toLowerCase();
    const estudiantes  = DB.getEstudiantes();
    const cursos       = DB.getCursos();
    const cursoMap     = Object.fromEntries(cursos.map(c => [c.id, c.nombre]));

    let list = estudiantes;
    if (cursoFilter) list = list.filter(e => e.curso_id === Number(cursoFilter));
    if (searchVal)   list = list.filter(e =>
      `${e.apellidos} ${e.nombres}`.toLowerCase().includes(searchVal));

    const tbody = document.getElementById('stu-tbody');
    const empty = document.getElementById('stu-empty');
    const table = document.getElementById('stu-list');

    if (!list.length) {
      table.style.display = 'none'; empty.style.display = '';
      tbody.innerHTML = ''; return;
    }
    empty.style.display = 'none'; table.style.display = '';
    tbody.innerHTML = list.map((e, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${esc(e.apellidos)}</td>
        <td>${esc(e.nombres)}</td>
        <td><span class="badge-curso">${esc(cursoMap[e.curso_id] || '—')}</span></td>
        <td class="actions-cell">
          <button class="icon-btn" onclick="StudentManager.openModal(${e.id})" title="Editar" aria-label="Editar estudiante">✏️</button>
          <button class="icon-btn icon-btn-danger" onclick="StudentManager.delete(${e.id})" title="Eliminar" aria-label="Eliminar estudiante">🗑️</button>
        </td>
      </tr>`).join('');
  };

  const openModal = (id) => {
    App.populateCourseSelects();
    const modal = document.getElementById('modal-estudiante');
    const title = document.getElementById('modal-stu-title');
    document.getElementById('stu-id').value = id || '';
    if (id) {
      const e = DB.getEstudiantes().find(x => x.id === id);
      document.getElementById('stu-apellidos').value = e?.apellidos || '';
      document.getElementById('stu-nombres').value   = e?.nombres   || '';
      document.getElementById('stu-curso').value     = e?.curso_id  || '';
      title.textContent = 'Editar Estudiante';
    } else {
      document.getElementById('stu-apellidos').value = '';
      document.getElementById('stu-nombres').value   = '';
      document.getElementById('stu-curso').value     = '';
      title.textContent = 'Nuevo Estudiante';
    }
    modal.style.display = 'flex';
    document.getElementById('stu-apellidos').focus();
  };

  const closeModal = (e) => {
    if (e && e.target !== document.getElementById('modal-estudiante')) return;
    document.getElementById('modal-estudiante').style.display = 'none';
  };

  const save = () => {
    const id       = document.getElementById('stu-id').value;
    const apellidos = document.getElementById('stu-apellidos').value.trim();
    const nombres   = document.getElementById('stu-nombres').value.trim();
    const curso_id  = document.getElementById('stu-curso').value;
    if (!apellidos || !nombres) { App.toast('⚠️ Apellidos y nombres son obligatorios.', 'warning'); return; }
    if (!curso_id)              { App.toast('⚠️ Selecciona un curso.', 'warning'); return; }
    try {
      if (id) DB.updateEstudiante(Number(id), { apellidos, nombres, curso_id });
      else    DB.addEstudiante({ apellidos, nombres, curso_id });
      document.getElementById('modal-estudiante').style.display = 'none';
      render();
      App.toast(id ? '✅ Estudiante actualizado.' : '✅ Estudiante agregado correctamente.');
    } catch (err) { App.toast(`⚠️ ${err.message}`, 'warning'); }
  };

  const del = (id) => {
    const e = DB.getEstudiantes().find(x => x.id === id);
    App.confirm(`¿Eliminar a "${e?.apellidos} ${e?.nombres}"?`, () => {
      DB.deleteEstudiante(id);
      render();
      App.toast('🗑️ Estudiante eliminado.');
    });
  };

  return { render, openModal, closeModal, save, delete: del };
})();

/* ────────────────────────────────────────────────────────────
   BulkImport — Importación masiva de estudiantes
   ──────────────────────────────────────────────────────────── */
const BulkImport = (() => {
  let _parsedRows = [];

  const openModal = () => {
    App.populateCourseSelects();
    _parsedRows = [];
    document.getElementById('bulk-file').value = '';
    document.getElementById('bulk-curso').value = '';
    document.getElementById('bulk-preview').innerHTML = '';
    document.getElementById('bulk-preview-section').style.display = 'none';
    document.getElementById('bulk-error').textContent = '';
    document.getElementById('btn-confirm-import').disabled = true;
    document.getElementById('modal-bulk').style.display = 'flex';
  };

  const closeModal = (e) => {
    if (e && e.target !== document.getElementById('modal-bulk')) return;
    document.getElementById('modal-bulk').style.display = 'none';
  };

  const onFileChange = (input) => {
    const file = input.files[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['csv', 'xlsx', 'xls'].includes(ext)) {
      _showError('Formato no soportado. Usa CSV, XLSX o XLS.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        let rows;
        if (ext === 'csv') {
          rows = _parseCSV(ev.target.result);
        } else {
          if (typeof XLSX === 'undefined') {
            _showError('La librería XLSX no está disponible. Verifica tu conexión a internet.');
            return;
          }
          const wb = XLSX.read(ev.target.result, { type: 'binary' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        }
        _processRows(rows);
      } catch (err) {
        _showError('Error al leer el archivo: ' + err.message);
      }
    };
    if (ext === 'csv') reader.readAsText(file, 'UTF-8');
    else               reader.readAsBinaryString(file);
  };

  const _parseCSV = (text) => {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim());
    if (!lines.length) return [];
    const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
    return lines.slice(1).map(line => {
      const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
      return Object.fromEntries(headers.map((h, i) => [h, vals[i] || '']));
    });
  };

  const _normalizeKey = (obj, ...keys) => {
    for (const k of keys) {
      for (const prop of Object.keys(obj)) {
        if (prop.toLowerCase().replace(/\s/g, '') === k.toLowerCase().replace(/\s/g, ''))
          return obj[prop];
      }
    }
    return '';
  };

  const _processRows = (rows) => {
    _parsedRows = [];
    const errEl = document.getElementById('bulk-error');
    errEl.textContent = '';

    if (!rows.length) { _showError('El archivo está vacío.'); return; }

    // Detect columns (flexible: Apellidos/Apellido, Nombres/Nombre)
    const sample = rows[0];
    const hasApellidos = Object.keys(sample).some(k => /apellido/i.test(k));
    const hasNombres   = Object.keys(sample).some(k => /nombre/i.test(k));

    if (!hasApellidos || !hasNombres) {
      _showError('El archivo debe tener columnas "Apellidos" y "Nombres". Descarga la plantilla de ejemplo.');
      return;
    }

    const valid = [], invalid = [];
    rows.forEach((r, i) => {
      const apellidos = _normalizeKey(r, 'Apellidos', 'Apellido').trim();
      const nombres   = _normalizeKey(r, 'Nombres', 'Nombre').trim();
      if (!apellidos || !nombres) invalid.push(i + 2);
      else valid.push({ apellidos, nombres });
    });

    _parsedRows = valid;
    _renderPreview(valid, invalid);
  };

  const _renderPreview = (valid, invalid) => {
    const section = document.getElementById('bulk-preview-section');
    const preview = document.getElementById('bulk-preview');
    const btn     = document.getElementById('btn-confirm-import');

    section.style.display = '';
    if (!valid.length) {
      preview.innerHTML = '<p class="bulk-no-data">No se encontraron filas válidas.</p>';
      btn.disabled = true;
      return;
    }

    const shown = valid.slice(0, 50);
    preview.innerHTML = `
      <div class="bulk-stats">
        <span class="bulk-stat-ok">✅ ${valid.length} fila${valid.length !== 1 ? 's' : ''} válida${valid.length !== 1 ? 's' : ''}</span>
        ${invalid.length ? `<span class="bulk-stat-err">⚠️ ${invalid.length} fila${invalid.length !== 1 ? 's' : ''} con errores (fila${invalid.length !== 1 ? 's' : ''} ${invalid.join(', ')})</span>` : ''}
      </div>
      <div class="table-responsive">
        <table class="data-table bulk-preview-table">
          <thead><tr><th>#</th><th>Apellidos</th><th>Nombres</th></tr></thead>
          <tbody>
            ${shown.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.apellidos)}</td><td>${esc(r.nombres)}</td></tr>`).join('')}
            ${valid.length > 50 ? `<tr><td colspan="3" class="bulk-more">... y ${valid.length - 50} más</td></tr>` : ''}
          </tbody>
        </table>
      </div>`;
    btn.disabled = false;
    btn.textContent = `📥 Importar ${valid.length} estudiante${valid.length !== 1 ? 's' : ''}`;
  };

  const confirmImport = () => {
    const curso_id = document.getElementById('bulk-curso').value;
    if (!curso_id) { App.toast('⚠️ Selecciona un curso antes de importar.', 'warning'); return; }
    if (!_parsedRows.length) { App.toast('⚠️ No hay datos para importar.', 'warning'); return; }

    const lista = _parsedRows.map(r => ({ ...r, curso_id }));
    const count = DB.addEstudiantesLote(lista);
    document.getElementById('modal-bulk').style.display = 'none';
    StudentManager.render();
    App.toast(`✅ ${count} estudiante${count !== 1 ? 's' : ''} importado${count !== 1 ? 's' : ''} correctamente.`);
  };

  const downloadTemplate = () => {
    const csv = 'Apellidos,Nombres\nGarcía López,María José\nMartínez Ruiz,Carlos Andrés\nRodríguez Peña,Ana Sofía\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = 'plantilla_estudiantes.csv';
    a.click(); URL.revokeObjectURL(url);
  };

  const _showError = (msg) => {
    document.getElementById('bulk-error').textContent = msg;
    document.getElementById('bulk-preview-section').style.display = 'none';
    document.getElementById('btn-confirm-import').disabled = true;
    _parsedRows = [];
  };

  return { openModal, closeModal, onFileChange, confirmImport, downloadTemplate };
})();

/* ────────────────────────────────────────────────────────────
   AttendanceView
   ──────────────────────────────────────────────────────────── */
const AttendanceView = (() => {
  const ESTADOS = ['Asistio', 'Atrasado', 'Falta'];
  const LABELS  = { Asistio: '✅ Asistió', Atrasado: '⏰ Atrasado', Falta: '❌ Falta' };

  const init = () => {
    App.populateCourseSelects();
    load();
  };

  const load = () => {
    const curso_id = document.getElementById('att-curso')?.value;
    const fecha    = document.getElementById('att-fecha')?.value;

    const wrapper  = document.getElementById('att-table-wrapper');
    const empty    = document.getElementById('att-empty');
    const noStu    = document.getElementById('att-no-students');

    if (!curso_id || !fecha) {
      wrapper.style.display = 'none'; noStu.style.display = 'none'; empty.style.display = '';
      return;
    }

    const estudiantes = DB.getEstudiantes().filter(e => e.curso_id === Number(curso_id));
    if (!estudiantes.length) {
      wrapper.style.display = 'none'; empty.style.display = 'none'; noStu.style.display = '';
      return;
    }

    empty.style.display = 'none'; noStu.style.display = 'none'; wrapper.style.display = '';

    const existentes = DB.getAsistenciaPorCursoFecha(curso_id, fecha);
    const existMap   = Object.fromEntries(existentes.map(a => [a.estudiante_id, a]));

    const curso = DB.getCursos().find(c => c.id === Number(curso_id));
    document.getElementById('att-course-label').textContent = curso?.nombre || '';
    document.getElementById('att-date-label').textContent   = formatDate(fecha);

    const tbody = document.getElementById('att-tbody');
    tbody.innerHTML = estudiantes.map((e, i) => {
      const prev = existMap[e.id];
      const estadoActual = prev?.estado || 'Asistio';
      const comentario   = prev?.comentario || '';
      return `
        <tr id="att-row-${e.id}">
          <td class="col-num">${i + 1}</td>
          <td class="col-name"><strong>${esc(e.apellidos)}</strong>, ${esc(e.nombres)}</td>
          <td class="col-status">
            <div class="status-btns" role="group" aria-label="Estado de ${esc(e.apellidos)}">
              ${ESTADOS.map(st => `
                <button class="status-btn status-${st.toLowerCase()} ${estadoActual === st ? 'active' : ''}"
                  onclick="AttendanceView.setStatus(${e.id}, '${st}')"
                  data-stu="${e.id}" data-estado="${st}"
                  aria-pressed="${estadoActual === st}">
                  ${LABELS[st]}
                </button>`).join('')}
            </div>
          </td>
          <td class="col-comment">
            <input type="text" class="comment-input" id="comment-${e.id}"
              value="${esc(comentario)}" placeholder="Observación..." maxlength="200" />
          </td>
        </tr>`;
    }).join('');
  };

  const setStatus = (stuId, estado) => {
    const row = document.getElementById(`att-row-${stuId}`);
    if (!row) return;
    row.querySelectorAll('.status-btn').forEach(b => {
      const active = b.dataset.estado === estado;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active);
    });
  };

  const markAll = (estado) => {
    document.querySelectorAll('.status-btn').forEach(b => {
      const active = b.dataset.estado === estado;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active);
    });
  };

  const save = () => {
    const curso_id = document.getElementById('att-curso')?.value;
    const fecha    = document.getElementById('att-fecha')?.value;
    if (!curso_id || !fecha) { App.toast('⚠️ Selecciona curso y fecha.', 'warning'); return; }

    const estudiantes = DB.getEstudiantes().filter(e => e.curso_id === Number(curso_id));
    const registros = estudiantes.map(e => {
      const activeBtn = document.querySelector(`.status-btn.active[data-stu="${e.id}"]`);
      const estado    = activeBtn?.dataset.estado || 'Asistio';
      const comentario = document.getElementById(`comment-${e.id}`)?.value || '';
      return { estudiante_id: e.id, estado, comentario };
    });

    DB.saveAsistenciaDiaria(curso_id, fecha, registros);
    const statusEl = document.getElementById('att-save-status');
    statusEl.textContent = `✅ Guardado a las ${new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`;
    setTimeout(() => statusEl.textContent = '', 4000);
    App.toast('💾 Asistencia guardada correctamente.');
  };

  return { init, load, setStatus, markAll, save };
})();

/* ────────────────────────────────────────────────────────────
   ReportsView
   ──────────────────────────────────────────────────────────── */
const ReportsView = (() => {
  let _period = 'dia';

  const init = () => {
    App.populateCourseSelects();
    render();
  };

  const setPeriod = (p) => {
    _period = p;
    document.querySelectorAll('.period-tab').forEach(b => {
      const active = b.id === `tab-${p}`;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active);
    });
    render();
  };

  const _getRange = (fecha) => {
    const d = new Date(fecha + 'T00:00:00');
    if (_period === 'dia') {
      return { desde: fecha, hasta: fecha };
    } else if (_period === 'semana') {
      const day = d.getDay(); // 0=Sun
      const diff = day === 0 ? -6 : 1 - day;
      const lun = new Date(d); lun.setDate(d.getDate() + diff);
      const vie = new Date(lun); vie.setDate(lun.getDate() + 6);
      return { desde: toISO(lun), hasta: toISO(vie) };
    } else {
      const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
      const last  = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      return { desde, hasta: toISO(last) };
    }
  };

  const render = () => {
    const fecha    = document.getElementById('rep-fecha')?.value;
    const curso_id = document.getElementById('rep-curso')?.value;
    const content  = document.getElementById('rep-content');
    const empty    = document.getElementById('rep-empty');
    const statsRow = document.getElementById('rep-stats');

    if (!fecha) { content.innerHTML = ''; empty.style.display = ''; statsRow.style.display = 'none'; return; }

    const { desde, hasta } = _getRange(fecha);
    const registros = DB.getAsistenciaRango(desde, hasta, curso_id);

    if (!registros.length) {
      content.innerHTML = ''; empty.style.display = ''; statsRow.style.display = 'none'; return;
    }

    empty.style.display = 'none'; statsRow.style.display = '';

    const estudiantes = DB.getEstudiantes();
    const cursos      = DB.getCursos();
    const stuMap      = Object.fromEntries(estudiantes.map(e => [e.id, e]));
    const cursoMap    = Object.fromEntries(cursos.map(c => [c.id, c.nombre]));

    // Stats
    const total    = registros.length;
    const asistio  = registros.filter(r => r.estado === 'Asistio').length;
    const atrasado = registros.filter(r => r.estado === 'Atrasado').length;
    const falta    = registros.filter(r => r.estado === 'Falta').length;
    document.getElementById('stat-total').textContent    = total;
    document.getElementById('stat-asistio').textContent  = asistio;
    document.getElementById('stat-atrasado').textContent = atrasado;
    document.getElementById('stat-falta').textContent    = falta;

    // Group by course
    const byCurso = {};
    registros.forEach(r => {
      const cn = cursoMap[r.curso_id] || `Curso ${r.curso_id}`;
      if (!byCurso[cn]) byCurso[cn] = [];
      byCurso[cn].push(r);
    });

    content.innerHTML = Object.entries(byCurso).sort(([a], [b]) => a.localeCompare(b)).map(([cn, regs]) => {
      const sorted = regs.slice().sort((a, b) => {
        const sa = stuMap[a.estudiante_id], sb = stuMap[b.estudiante_id];
        return (sa?.apellidos || '').localeCompare(sb?.apellidos || '');
      });
      return `
        <div class="glass-card table-card rep-group">
          <div class="table-header-row">
            <span class="table-course-label">📚 ${esc(cn)}</span>
            <span class="table-date-label">${formatDate(desde)}${desde !== hasta ? ' – ' + formatDate(hasta) : ''}</span>
          </div>
          <div class="table-responsive">
            <table class="data-table" aria-label="Asistencia ${esc(cn)}">
              <thead><tr><th>#</th><th>Apellidos y Nombres</th><th>Fecha</th><th>Estado</th><th>Comentario</th></tr></thead>
              <tbody>
                ${sorted.map((r, i) => {
                  const e = stuMap[r.estudiante_id];
                  const nombre = e ? `${e.apellidos}, ${e.nombres}` : `ID ${r.estudiante_id}`;
                  return `<tr>
                    <td>${i + 1}</td>
                    <td>${esc(nombre)}</td>
                    <td>${formatDate(r.fecha)}</td>
                    <td><span class="badge-estado badge-${r.estado.toLowerCase()}">${r.estado}</span></td>
                    <td>${esc(r.comentario || '—')}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }).join('');
  };

  const exportCSV = () => {
    const fecha    = document.getElementById('rep-fecha')?.value;
    const curso_id = document.getElementById('rep-curso')?.value;
    if (!fecha) { App.toast('⚠️ Selecciona una fecha de referencia.', 'warning'); return; }

    const { desde, hasta } = _getRange(fecha);
    const registros = DB.getAsistenciaRango(desde, hasta, curso_id);
    if (!registros.length) { App.toast('⚠️ No hay datos para exportar.', 'warning'); return; }

    const estudiantes = DB.getEstudiantes();
    const cursos      = DB.getCursos();
    const stuMap      = Object.fromEntries(estudiantes.map(e => [e.id, e]));
    const cursoMap    = Object.fromEntries(cursos.map(c => [c.id, c.nombre]));

    const rows = [['Fecha', 'Curso', 'Apellidos', 'Nombres', 'Estado', 'Comentario']];
    registros.forEach(r => {
      const e = stuMap[r.estudiante_id];
      rows.push([r.fecha, cursoMap[r.curso_id] || '', e?.apellidos || '', e?.nombres || '', r.estado, r.comentario || '']);
    });

    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `asistencia_${desde}_${hasta}.csv`;
    a.click(); URL.revokeObjectURL(url);
    App.toast('📥 CSV exportado correctamente.');
  };

  return { init, setPeriod, render, exportCSV };
})();

/* ────────────────────────────────────────────────────────────
   PDFExport — Generación de PDF con jsPDF + AutoTable
   ──────────────────────────────────────────────────────────── */
const PDFExport = (() => {
  const _checkLib = () => {
    if (typeof window.jspdf === 'undefined' && typeof jsPDF === 'undefined') {
      App.toast('⚠️ La librería jsPDF no está disponible. Verifica tu conexión a internet.', 'warning', 5000);
      return false;
    }
    return true;
  };

  const _getJsPDF = () => {
    if (typeof window.jspdf !== 'undefined') return window.jspdf.jsPDF;
    if (typeof jsPDF !== 'undefined') return jsPDF;
    return null;
  };

  /* ── PDF de Reporte de Asistencia ── */
  const exportReport = () => {
    if (!_checkLib()) return;

    const fecha    = document.getElementById('rep-fecha')?.value;
    const curso_id = document.getElementById('rep-curso')?.value;
    if (!fecha) { App.toast('⚠️ Selecciona una fecha de referencia.', 'warning'); return; }

    const period = document.querySelector('.period-tab.active')?.textContent?.trim() || '';
    const periodos = { 'Día': 'dia', 'Semana': 'semana', 'Mes': 'mes' };
    const p = periodos[period] || 'dia';

    const d = new Date(fecha + 'T00:00:00');
    let desde = fecha, hasta = fecha;
    if (p === 'semana') {
      const day = d.getDay();
      const diff = day === 0 ? -6 : 1 - day;
      const lun = new Date(d); lun.setDate(d.getDate() + diff);
      const vie = new Date(lun); vie.setDate(lun.getDate() + 6);
      desde = toISO(lun); hasta = toISO(vie);
    } else if (p === 'mes') {
      desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      hasta = toISO(last);
    }

    const registros = DB.getAsistenciaRango(desde, hasta, curso_id);
    if (!registros.length) { App.toast('⚠️ No hay datos para generar el PDF.', 'warning'); return; }

    const estudiantes = DB.getEstudiantes();
    const cursos      = DB.getCursos();
    const stuMap      = Object.fromEntries(estudiantes.map(e => [e.id, e]));
    const cursoMap    = Object.fromEntries(cursos.map(c => [c.id, c.nombre]));

    const JsPDF = _getJsPDF();
    const doc   = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    // Header
    doc.setFillColor(67, 56, 202);
    doc.rect(0, 0, 297, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16); doc.setFont('helvetica', 'bold');
    doc.text('AsistenciaEdu — Reporte de Asistencia', 14, 10);
    doc.setFontSize(9); doc.setFont('helvetica', 'normal');
    const periodoLabel = desde === hasta ? formatDate(desde) : `${formatDate(desde)} al ${formatDate(hasta)}`;
    doc.text(`Período: ${periodoLabel}   |   Generado: ${new Date().toLocaleString('es')}`, 14, 17);

    // Stats
    const total    = registros.length;
    const asistio  = registros.filter(r => r.estado === 'Asistio').length;
    const atrasado = registros.filter(r => r.estado === 'Atrasado').length;
    const falta    = registros.filter(r => r.estado === 'Falta').length;

    doc.setTextColor(30, 30, 30);
    doc.setFontSize(9); doc.setFont('helvetica', 'bold');
    doc.text(`Total: ${total}   Asistieron: ${asistio}   Atrasados: ${atrasado}   Faltas: ${falta}`, 14, 30);

    // Table
    const rows = registros.map(r => {
      const e = stuMap[r.estudiante_id];
      return [
        r.fecha,
        cursoMap[r.curso_id] || '',
        e ? `${e.apellidos}, ${e.nombres}` : `ID ${r.estudiante_id}`,
        r.estado,
        r.comentario || ''
      ];
    });

    doc.autoTable({
      startY: 34,
      head: [['Fecha', 'Curso', 'Apellidos y Nombres', 'Estado', 'Comentario']],
      body: rows,
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [67, 56, 202], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 245, 255] },
      columnStyles: { 3: { fontStyle: 'bold' } },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 3) {
          const v = data.cell.raw;
          if (v === 'Asistio')  data.cell.styles.textColor = [22, 163, 74];
          if (v === 'Atrasado') data.cell.styles.textColor = [202, 138, 4];
          if (v === 'Falta')    data.cell.styles.textColor = [220, 38, 38];
        }
      },
      didDrawPage: (data) => {
        const pageCount = doc.internal.getNumberOfPages();
        doc.setFontSize(7); doc.setTextColor(150);
        doc.text(`Página ${data.pageNumber} de ${pageCount}`, data.settings.margin.left, doc.internal.pageSize.height - 5);
      }
    });

    doc.save(`reporte_asistencia_${desde}_${hasta}.pdf`);
    App.toast('📄 PDF generado correctamente.');
  };

  /* ── PDF de Lista de Estudiantes ── */
  const exportStudentList = () => {
    if (!_checkLib()) return;

    const cursoFilter = document.getElementById('stu-filter-curso')?.value;
    const searchVal   = (document.getElementById('stu-search')?.value || '').toLowerCase();
    const cursos      = DB.getCursos();
    const cursoMap    = Object.fromEntries(cursos.map(c => [c.id, c.nombre]));

    let lista = DB.getEstudiantes();
    if (cursoFilter) lista = lista.filter(e => e.curso_id === Number(cursoFilter));
    if (searchVal)   lista = lista.filter(e => `${e.apellidos} ${e.nombres}`.toLowerCase().includes(searchVal));

    if (!lista.length) { App.toast('⚠️ No hay estudiantes para exportar.', 'warning'); return; }

    const JsPDF = _getJsPDF();
    const doc   = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    // Header
    doc.setFillColor(67, 56, 202);
    doc.rect(0, 0, 210, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16); doc.setFont('helvetica', 'bold');
    doc.text('AsistenciaEdu — Lista de Estudiantes', 14, 10);
    doc.setFontSize(9); doc.setFont('helvetica', 'normal');
    const cursoLabel = cursoFilter ? (cursoMap[Number(cursoFilter)] || 'Curso') : 'Todos los cursos';
    doc.text(`${cursoLabel}   |   Total: ${lista.length} estudiante${lista.length !== 1 ? 's' : ''}   |   ${new Date().toLocaleDateString('es')}`, 14, 17);

    // Group by course
    const byCurso = {};
    lista.forEach(e => {
      const cn = cursoMap[e.curso_id] || `Curso ${e.curso_id}`;
      if (!byCurso[cn]) byCurso[cn] = [];
      byCurso[cn].push(e);
    });

    let startY = 28;
    Object.entries(byCurso).sort(([a], [b]) => a.localeCompare(b)).forEach(([cn, students]) => {
      const sorted = students.slice().sort((a, b) => a.apellidos.localeCompare(b.apellidos));
      doc.autoTable({
        startY,
        head: [[{ content: `📚 ${cn}`, colSpan: 3, styles: { fillColor: [99, 102, 241], textColor: 255, fontStyle: 'bold', fontSize: 10 } }],
               ['#', 'Apellidos', 'Nombres']],
        body: sorted.map((e, i) => [i + 1, e.apellidos, e.nombres]),
        styles: { fontSize: 9, cellPadding: 2.5 },
        headStyles: { fillColor: [67, 56, 202], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [245, 245, 255] },
        margin: { top: 28 },
        didDrawPage: (data) => {
          const pageCount = doc.internal.getNumberOfPages();
          doc.setFontSize(7); doc.setTextColor(150);
          doc.text(`Página ${data.pageNumber} de ${pageCount}`, data.settings.margin.left, doc.internal.pageSize.height - 5);
        }
      });
      startY = doc.lastAutoTable.finalY + 8;
    });

    doc.save(`lista_estudiantes_${new Date().toISOString().split('T')[0]}.pdf`);
    App.toast('📄 Lista PDF generada correctamente.');
  };

  return { exportReport, exportStudentList };
})();

/* ────────────────────────────────────────────────────────────
   Helpers
   ──────────────────────────────────────────────────────────── */
const esc = (str) => String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const toISO = (d) => d.toISOString().split('T')[0];
const formatDate = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};
