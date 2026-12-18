// Papa Parse se carga con <script> en index.html (variable global Papa)

// Columnas visibles: se buscan por el inicio de la cabecera real del TSV
const COLUMNS = [
  { label: 'Country', prefix: 'Country' },
  { label: 'Signature', prefix: 'Signature' },
  { label: 'Type', prefix: 'Document Type' },
  { label: 'Title', prefix: 'Title' },
  { label: 'Municipality', prefix: 'Municipality' },
  { label: 'Place', prefix: 'Place' },
  { label: 'Date', prefix: 'Year / Date' },
  { label: 'Theme', prefix: 'Subject / Theme' },
];

// Grupos de campos para el detalle
const DETAIL_GROUPS = [
  { name: 'Identification', prefixes: ['Partner', 'Signature', 'Document Type', 'Title'] },
  { name: 'Description', prefixes: ['Description', 'Subject / Theme', 'Second Subject', 'Note'] },
  { name: 'Place and date', prefixes: ['Municipality', 'Place', 'Geolocation', 'Year / Date'] },
  { name: 'People', prefixes: ['Creator', 'Contributor', 'Publisher', 'Interviewee'] },
  { name: 'Rights and access', prefixes: ['Ownership', 'Public', 'License'] },
  { name: 'Format and file', prefixes: ['Language', 'Digital Format', 'Document Location'] }
];

let records = [];
let cols = [];
let sortKey = null;
let sortAsc = true;
let query = '';
let filters = {};
let lang = 'Original';
let geocache = {};
const ALL = '__all__';
let availableFiles = [];
let allHeaders = [];

// Devuelve el valor de la primera clave que empiece por base y contenga la palabra de lang
function getField(row, base) {
  const keys = Object.keys(row).filter(k => k.startsWith(base));
  // 1. el idioma elegido, si tiene valor
  const wanted = keys.find(k => k.includes(lang) && (row[k] || '').trim());
  if (wanted) return row[wanted].trim();
  // 2. si no, el primero que tenga valor (el original)
  const fallback = keys.find(k => (row[k] || '').trim());
  return fallback ? row[fallback].trim() : '';
}

// Lee data/index.json y rellena el selector de ficheros
async function loadIndex() {
  try {
    const g = await fetch('data/geocache.json');
    if (g.ok) geocache = await g.json();
  } catch (e) { /* sin caché: solo se usan coordenadas del TSV */ }
  const res = await fetch('data/index.json');
  const files = await res.json();
  const select = document.getElementById('file-select');
  availableFiles = files;
  const optAll = document.createElement('option');
  optAll.value = ALL;
  optAll.textContent = 'All';
  select.appendChild(optAll);
  files.forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.file;
    opt.textContent = f.label;
    select.appendChild(opt);
  });
  select.addEventListener('change', () => loadFile(select.value));
  select.value = ALL;
  loadFile(ALL);
}

// Descarga y parsea un TSV de data/
async function fetchRecords(file) {
  const res = await fetch('data/' + encodeURIComponent(file));
  if (!res.ok) throw new Error('HTTP ' + res.status + ' al cargar ' + file);
  const text = await res.text();
  const parsed = Papa.parse(text, {
    header: true,
    skipEmptyLines: true,
    delimiter: file.endsWith('.tsv') ? '\t' : ''
  });
  return { rows: parsed.data, headers: parsed.meta.fields };
}

// Carga un fichero, o todos si file === ALL
async function loadFile(file) {
  try {
    const names = file === ALL ? availableFiles.map(f => f.file) : [file];
    const results = await Promise.all(names.map(fetchRecords));

    records = results.flatMap(r => r.rows);
    allHeaders = [...new Set(results.flatMap(r => r.headers))];

    cols = COLUMNS
      .map(c => ({ label: c.label, key: allHeaders.find(h => h.startsWith(c.prefix)) }))
      .filter(c => c.key);
    sortKey = null;
    buildFilters();
    renderTable();
  } catch (err) {
    console.error(err);
    document.getElementById('count').textContent = 'Error: ' + err.message;
  }
}

// Construye los filtros
function buildFilters() {
  const filtersDiv = document.getElementById('filters');
  filtersDiv.innerHTML = '';

  cols.forEach(c => {
    if (['Type', 'Theme', 'Municipality'].includes(c.label)) {
      const select = document.createElement('select');
      select.id = c.key + '-filter';
      select.addEventListener('change', () => {
        filters[c.key] = select.value;
        renderTable();
      });
      const optAll = document.createElement('option');
      optAll.value = '';
      optAll.textContent = 'All';
      select.appendChild(optAll);

      const uniqueValues = [...new Set(records.map(row => row[c.key]))].filter(v => v);
      uniqueValues.sort().forEach(v => {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = v;
        select.appendChild(opt);
      });

      filtersDiv.appendChild(select);
    }
  });
}

// Filtra los registros que contienen el texto de la consulta y cumplen los filtros activos
function getFilteredRecords() {
  return records.filter(row => {
    const text = Object.values(row).join(' ').toLowerCase();
    if (!text.includes(query.toLowerCase())) return false;

    for (const key in filters) {
      if (filters[key] && row[key] !== filters[key]) return false;
    }

    return true;
  });
}

// Dibuja la tabla
function renderTable() {
  const table = document.getElementById('data-table');
  table.innerHTML = '';

  const thead = table.createTHead();
  const headRow = thead.insertRow();
  cols.forEach(c => {
    const th = document.createElement('th');
    const arrow = sortKey === c.key ? (sortAsc ? ' ▲' : ' ▼') : '';
    th.textContent = c.label + arrow;
    th.addEventListener('click', () => sortBy(c.key));
    headRow.appendChild(th);
  });

  const tbody = table.createTBody();
  const filteredRecords = getFilteredRecords();
  filteredRecords.forEach(row => {
    const tr = tbody.insertRow();
    cols.forEach(c => {
      const cell = tr.insertCell();
      cell.dataset.label = c.label;
      cell.dataset.col = c.prefix;
      if (c.label === 'Title') {
        cell.textContent = getField(row, 'Title');
      } else {
        cell.textContent = row[c.key] || '';
      }
    });
    tr.addEventListener('click', () => showDetail(row));
  });

  syncSortSelect();
  document.getElementById('count').textContent = filteredRecords.length + ' records';

  if (currentView === 'map') renderMap();
}

// Ordena por una columna; segundo clic invierte el orden
function sortBy(key) {
  sortAsc = sortKey === key ? !sortAsc : true;
  sortKey = key;
  records.sort((a, b) => {
    const r = (a[key] || '').localeCompare(b[key] || '', 'es', { numeric: true, sensitivity: 'base' });
    return sortAsc ? r : -r;
  });
  renderTable();
}

// Conecta el evento 'input' del cuadro para actualizar `query` y llamar a renderTable()
document.getElementById('search-input').addEventListener('input', (e) => {
  query = e.target.value;
  renderTable();
});

// Conecta el evento 'click' del botón Clear filters
document.getElementById('clear-filters').addEventListener('click', () => {
  query = '';
  document.getElementById('search-input').value = '';
  filters = {};
  document.querySelectorAll('#filters select').forEach(s => s.selectedIndex = 0);
  renderTable();
});

// Determina el grupo al que pertenece una clave
function groupOf(key) {
  // Si la clave contiene sufijos de tipo, es un campo específico
  if (key.includes('[Audio]') || key.includes('[Video]') || key.includes('[Image]') || key.includes('[Text]')) {
    return 'Type-specific fields';
  }

  for (const group of DETAIL_GROUPS) {
    if (group.prefixes.some(prefix => key.startsWith(prefix))) {
      return group.name;
    }
  }

  return 'Other fields';
}


// Escapa los caracteres especiales de XML
function xmlEscape(text) {
  return String(text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// Campos cuyos valores separados por ';' son personas o términos distintos
const MULTI_PREFIXES = ['Creator', 'Contributor', 'Interviewee', 'Interpreter',
  'Direction', 'Registration', 'Second Subject', 'Subject'];

// Devuelve el nombre del elemento XML de una cabecera, o '' si no tiene
function xmlElementOf(key) {
  const m = key.match(/\((dcterms|dc):([A-Za-z.]+)/);
  if (m) {
    if (m[2] === 'coverage.spatial') return 'dcterms:spatial';
    return m[1] + ':' + m[2];
  }
  if (key.startsWith('Second Subject')) return 'dc:subject';
  if (key.startsWith('Document Location')) return 'dc:relation';
  return '';
}

// Construye el XML Dublin Core de un registro
// Devuelve el elemento <record> de un registro, sin cabecera de documento
function recordElement(row) {
  const lines = [];
  Object.keys(row).forEach(key => {
    const value = (row[key] || '').trim();
    const el = xmlElementOf(key);
    if (!value || !el) return;

    let attr = '';
    if (key.includes('English')) attr = ' xml:lang="en"';
    else if (key.includes('French')) attr = ' xml:lang="fr"';

    const isMulti = MULTI_PREFIXES.some(p => key.startsWith(p));
    const parts = isMulti ? value.split(';').map(s => s.trim()).filter(Boolean) : [value];
    parts.forEach(p => lines.push('    <' + el + attr + '>' + xmlEscape(p) + '</' + el + '>'));
  });
  return '  <record>\n' + lines.join('\n') + '\n  </record>';
}

const XML_NS = 'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"';

// XML de un solo registro (lo usa el botón del panel)
function recordToXml(row) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<records ' + XML_NS + '>\n' +
    recordElement(row) + '\n</records>\n';
}

// XML de varios registros
function recordsToXml(rows) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<records ' + XML_NS + '>\n' +
    rows.map(recordElement).join('\n') + '\n</records>\n';
}

// Descarga un texto como fichero
function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Exporta un registro a XML
function exportRecordXml(row) {
  const sigKey = Object.keys(row).find(k => k.startsWith('Signature'));
  const name = (sigKey && row[sigKey] ? row[sigKey] : 'record').replace(/[^\w.-]/g, '_');
  downloadText(name + '.xml', recordToXml(row), 'application/xml');
}

// Exporta los registros filtrados a CSV (UTF-8 con BOM para que Excel lea bien los acentos)
function exportSelectionCsv() {
  const rows = getFilteredRecords();
  if (!rows.length) return;
  const columns = allHeaders;
  const csv = Papa.unparse(rows, { columns: columns });
  downloadText('tramontana_seleccion.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8');
}

// Exporta los registros filtrados a un único XML
function exportSelectionXml() {
  const rows = getFilteredRecords();
  if (!rows.length) return;
  downloadText('tramontana_seleccion.xml', recordsToXml(rows), 'application/xml');
}

let currentView = 'table';
let leafletMap = null;
let markersLayer = null;

// Convierte "40.73, -8.17" en [lat, lng]; devuelve null si no es una coordenada válida
function parseCoords(text) {
  const m = (text || '').match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return [lat, lng];
}

// Cambia entre la vista de tabla y la de mapa
function setView(view) {
  currentView = view;
  document.querySelector('.table-wrap').hidden = (view !== 'table');
  document.getElementById('map').hidden = (view !== 'map');
  document.getElementById('map-info').hidden = (view !== 'map');
  document.getElementById('view-table').classList.toggle('active', view === 'table');
  document.getElementById('view-map').classList.toggle('active', view === 'map');
  if (view === 'map') renderMap();
}

// Dibuja en el mapa los registros filtrados, agrupados por coordenadas
function renderMap() {
  if (!leafletMap) {
    leafletMap = L.map('map');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; colaboradores de OpenStreetMap'
    }).addTo(leafletMap);
    markersLayer = L.layerGroup().addTo(leafletMap);
  }
  leafletMap.invalidateSize();   // el contenedor estaba oculto
  markersLayer.clearLayers();

  // Agrupa los registros por coordenadas
  const groups = new Map();
  let skipped = 0;
  getFilteredRecords().forEach(row => {
    const geoKey = Object.keys(row).find(k => /geolocation|map location|coverage\.spatial/i.test(k));
    const text = geoKey ? (row[geoKey] || '').trim() : '';
    let coords = parseCoords(text);
    if (!coords && geocache[text]) coords = [geocache[text][0], geocache[text][1]];
    if (!coords) { skipped++; return; }
    const id = coords.join(',');
    if (!groups.has(id)) groups.set(id, { coords: coords, rows: [] });
    groups.get(id).rows.push(row);
  });

  const bounds = [];
  groups.forEach(g => {
    const marker = L.marker(g.coords).addTo(markersLayer);
    const box = document.createElement('div');
    const head = document.createElement('strong');
    head.textContent = g.rows.length + (g.rows.length === 1 ? ' record' : ' records');
    box.appendChild(head);
    const list = document.createElement('div');
    list.className = 'popup-list';
    g.rows.forEach(row => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = getField(row, 'Title') || '(untitled)';
      b.addEventListener('click', () => showDetail(row));
      list.appendChild(b);
    });
    box.appendChild(list);
    marker.bindPopup(box);
    bounds.push(g.coords);
  });

  if (bounds.length) leafletMap.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
  else leafletMap.setView([20, 0], 2);

  const shown = getFilteredRecords().length - skipped;
  document.getElementById('map-info').textContent =
    shown + ' records on the map' + (skipped ? ' (' + skipped + ' without valid coordinates)' : '');
}

// Muestra el detalle de un registro
function showDetail(row) {
  const aside = document.getElementById('detail');
  aside.innerHTML = '';

  const closeBtn = document.createElement('button');
  closeBtn.id = 'close-detail';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => {
    aside.hidden = true;
  });
  aside.appendChild(closeBtn);

  const exportBtn = document.createElement('button');
  exportBtn.textContent = 'Export XML';
  exportBtn.addEventListener('click', () => exportRecordXml(row));
  aside.appendChild(exportBtn);

  const titleKey = cols.find(c => c.key.startsWith('Title'))?.key;
  const title = getField(row, 'Title');
  const h2 = document.createElement('h2');
  h2.textContent = title || '(untitled)';
  aside.appendChild(h2);

  const dl = document.createElement('dl');
  
  // Prefijos que indican campos multivalor a separar por ';'
  const multiValuePrefixes = ['Creator', 'Contributor', 'Interviewee', 'Interpreter', 'Direction', 'Registration'];

  // Obtener los valores de referencia para Title y Description
  const titleValue = getField(row, 'Title');
  const descriptionValue = getField(row, 'Description');

  // Recopilar campos por grupo
  const groups = {};
  for (const key of Object.keys(row)) {
    const value = row[key];
    
    // Omitir claves de Title o Description si su valor es distinto del seleccionado
    if ((key.startsWith('Title -') || key.startsWith('Title ')) && value !== titleValue) continue;
    if ((key.startsWith('Description -') || key.startsWith('Description ')) && value !== descriptionValue) continue;
    
    // No omitir 'Note'
    if (key.includes('Note')) {
      const groupName = groupOf(key);
      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      groups[groupName].push({ key, value });
      continue;
    }

    if (value && value.trim() !== '') {
      const groupName = groupOf(key);
      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      groups[groupName].push({ key, value });
    }
  }

  // Orden de renderizado: DETAIL_GROUPS primero, luego 'Type-specific fields' y 'Other fields'
  const renderOrder = [
    ...DETAIL_GROUPS.map(g => g.name),
    'Type-specific fields',
    'Other fields'
  ];

  for (const groupName of renderOrder) {
    const fields = groups[groupName];
    if (!fields || fields.length === 0) continue;

    const section = document.createElement('section');
    const h3 = document.createElement('h3');
    h3.textContent = groupName;
    section.appendChild(h3);

    const groupDl = document.createElement('dl');
    
    for (const { key, value } of fields) {
      const dt = document.createElement('dt');
      dt.textContent = key;
      const dd = document.createElement('dd');

      // Lógica para campos multivalor
      const isMultiValue = multiValuePrefixes.some(prefix => key.startsWith(prefix));
      if (isMultiValue && value.includes(';')) {
        const parts = value.split(';').map(p => p.trim()).filter(p => p !== '');
        const ul = document.createElement('ul');
        parts.forEach(part => {
          const li = document.createElement('li');
          li.textContent = part;
          ul.appendChild(li);
        });
        dd.appendChild(ul);
      } 
      // Lógica para enlace de documento
      else if (key.startsWith('Document Location') && typeof value === 'string' && value.startsWith('http')) {
        const a = document.createElement('a');
        a.href = value;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = 'Open document';
        dd.appendChild(a);
      } 
      // Caso por defecto: texto plano
      else {
        dd.textContent = value;
      }

      groupDl.appendChild(dt);
      groupDl.appendChild(dd);
    }
    section.appendChild(groupDl);
    aside.appendChild(section);
  }

  aside.hidden = false;
}

// Inicializa el selector de idioma
function initLangSelect() {
  const select = document.getElementById('lang-select');
  const options = ['Original', 'English', 'French'];
  options.forEach(opt => {
    const el = document.createElement('option');
    el.value = opt;
    el.textContent = opt === 'French' ? 'Français' : opt;
    select.appendChild(el);
  });
  select.addEventListener('change', (e) => {
    lang = e.target.value;
    renderTable();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById('export-csv').addEventListener('click', exportSelectionCsv);
  document.getElementById('export-xml').addEventListener('click', exportSelectionXml);
  document.getElementById('view-table').addEventListener('click', () => setView('table'));
  document.getElementById('view-map').addEventListener('click', () => setView('map'));
  loadIndex();
  initLangSelect();
});

// ---------- Modal de medios (vídeo, audio, imagen) ----------
const MEDIA_VIDEO = ['mov', 'mp4', 'm4v', 'webm', 'ogv'];
const MEDIA_AUDIO = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'flac'];
const MEDIA_IMAGE = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif'];

// Decide cómo mostrar una URL: { kind: 'video'|'audio'|'image'|'iframe'|'link', src }
function mediaInfo(url) {
  let u;
  try { u = new URL(url); } catch (e) { return { kind: 'link', src: url }; }
  const host = u.hostname.replace(/^www\./, '');

  // Dropbox: dl=0 es una página de vista previa; raw=1 sirve el fichero
  if (host.endsWith('dropbox.com')) {
    u.searchParams.delete('dl');
    u.searchParams.set('raw', '1');
  }

  // Vimeo
  let m = url.match(/vimeo\.com\/(?:video\/)?(\d+)(?:\/([a-f0-9]+))?/i);
  if (m) {
    const h = m[2] ? '?h=' + m[2] : '';
    return { kind: 'iframe', src: 'https://player.vimeo.com/video/' + m[1] + h };
  }
  // YouTube
  m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i);
  if (m) return { kind: 'iframe', src: 'https://www.youtube.com/embed/' + m[1] };
  // Google Drive
  m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/i);
  if (m) return { kind: 'iframe', src: 'https://drive.google.com/file/d/' + m[1] + '/preview' };

  // Fichero directo: se decide por la extensión
  const ext = ((decodeURIComponent(u.pathname).match(/\.([A-Za-z0-9]+)$/) || [])[1] || '').toLowerCase();
  if (MEDIA_VIDEO.includes(ext)) return { kind: 'video', src: u.href };
  if (MEDIA_AUDIO.includes(ext)) return { kind: 'audio', src: u.href };
  if (MEDIA_IMAGE.includes(ext)) return { kind: 'image', src: u.href };
  return { kind: 'link', src: url };
}

let mediaReturnFocus = null;

function closeMedia() {
  const modal = document.getElementById('media-modal');
  const body = document.getElementById('media-body');
  body.querySelectorAll('video, audio').forEach(el => el.pause());
  body.innerHTML = '';              // al quitar el elemento se detiene la reproducción
  modal.hidden = true;
  if (mediaReturnFocus) mediaReturnFocus.focus();
}

function mediaMessage(body, original) {
  body.innerHTML = '';
  const p = document.createElement('p');
  p.className = 'media-msg';
  p.append('This file cannot be played here (the browser may not support the format, or the link is not a direct file). ');
  const a = document.createElement('a');
  a.href = original; a.target = '_blank'; a.rel = 'noopener';
  a.textContent = 'Open it in a new tab';
  p.append(a, '.');
  body.appendChild(p);
}

function openMedia(url, title) {
  const modal = document.getElementById('media-modal');
  const body = document.getElementById('media-body');
  const info = mediaInfo(url);

  mediaReturnFocus = document.activeElement;
  document.getElementById('media-title').textContent = title || '';
  document.getElementById('media-open').href = url;
  body.innerHTML = '';

  let el = null;
  if (info.kind === 'video' || info.kind === 'audio') {
    el = document.createElement(info.kind);
    el.controls = true;
    el.preload = 'metadata';
    if (info.kind === 'video') el.playsInline = true;
    el.src = info.src;
    el.addEventListener('error', () => mediaMessage(body, url));
  } else if (info.kind === 'image') {
    el = document.createElement('img');
    el.alt = title || '';
    el.referrerPolicy = 'no-referrer';   // evita el bloqueo anti-hotlinking
    el.src = info.src;
    el.addEventListener('error', () => mediaMessage(body, url));
  } else if (info.kind === 'iframe') {
    el = document.createElement('iframe');
    el.referrerPolicy = 'strict-origin-when-cross-origin';   // YouTube lo necesita
    el.src = info.src;
    el.allow = 'autoplay; fullscreen; picture-in-picture';
    el.allowFullscreen = true;
  }

  if (el) body.appendChild(el); else mediaMessage(body, url);
  modal.hidden = false;
  document.getElementById('media-close').focus();
}

function initMediaModal() {
  const modal = document.getElementById('media-modal');
  document.getElementById('media-close').addEventListener('click', closeMedia);
  // Clic en el fondo oscuro (fuera de la caja) cierra
  modal.addEventListener('click', e => { if (e.target === modal) closeMedia(); });
  // Escape cierra
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeMedia(); });
  // Intercepta el enlace "Open document" del panel de detalle
  document.getElementById('detail').addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a || a.textContent.trim() !== 'Open document') return;
    e.preventDefault();
    const h2 = document.querySelector('#detail h2');
    openMedia(a.href, h2 ? h2.textContent : '');
  });
}
document.addEventListener('DOMContentLoaded', initMediaModal);


// ---------- Orden en móvil (la cabecera de la tabla se oculta) ----------
function syncSortSelect() {
  const sel = document.getElementById('sort-select');
  if (!sel) return;
  const sig = cols.map(c => c.key).join('|');
  if (sel.dataset.sig === sig) return;      // ya está construido para estas columnas
  sel.dataset.sig = sig;
  sel.innerHTML = '<option value="">Sort by...</option>';
  cols.forEach(c => ['asc', 'desc'].forEach(dir => {
    const o = document.createElement('option');
    o.value = c.key + '||' + dir;
    o.textContent = c.label + (dir === 'asc' ? ' \u2191' : ' \u2193');
    sel.appendChild(o);
  }));
}

document.addEventListener('DOMContentLoaded', () => {
  const sel = document.getElementById('sort-select');
  if (!sel) return;
  sel.addEventListener('change', () => {
    if (!sel.value) return;
    const [key, dir] = sel.value.split('||');
    sortKey = key;
    sortAsc = dir === 'asc';
    records.sort((a, b) => {
      const r = (a[key] || '').localeCompare(b[key] || '', 'es', { numeric: true, sensitivity: 'base' });
      return sortAsc ? r : -r;
    });
    renderTable();
  });
});
