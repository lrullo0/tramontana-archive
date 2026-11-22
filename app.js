// Papa Parse se carga con <script> en index.html (variable global Papa)

// Columnas visibles: se buscan por el inicio de la cabecera real del TSV
const COLUMNS = [
  { label: 'Signature', prefix: 'Signature' },
  { label: 'Tipo', prefix: 'Document Type' },
  { label: 'Título', prefix: 'Title' },
  { label: 'Municipio', prefix: 'Municipality' },
  { label: 'Lugar', prefix: 'Place' },
  { label: 'Fecha', prefix: 'Year / Date' },
  { label: 'Tema', prefix: 'Subject / Theme' },
];

// Grupos de campos para el detalle
const DETAIL_GROUPS = [
  { name: 'Identificación', prefixes: ['Partner', 'Signature', 'Document Type', 'Title'] },
  { name: 'Descripción', prefixes: ['Description', 'Subject / Theme', 'Second Subject', 'Note'] },
  { name: 'Lugar y fecha', prefixes: ['Municipality', 'Place', 'Geolocation', 'Year / Date'] },
  { name: 'Personas', prefixes: ['Creator', 'Contributor', 'Publisher', 'Interviewee'] },
  { name: 'Derechos y acceso', prefixes: ['Ownership', 'Public', 'License'] },
  { name: 'Formato y archivo', prefixes: ['Language', 'Digital Format', 'Document Location'] }
];

let records = [];
let cols = [];
let sortKey = null;
let sortAsc = true;
let query = '';
let filters = {};

// Lee data/index.json y rellena el selector de ficheros
async function loadIndex() {
  const res = await fetch('data/index.json');
  const files = await res.json();
  const select = document.getElementById('file-select');
  files.forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.file;
    opt.textContent = f.label;
    select.appendChild(opt);
  });
  select.addEventListener('change', () => loadFile(select.value));
  if (files.length) loadFile(files[0].file);
}

// Carga y parsea un fichero de data/
async function loadFile(file) {
  try {
    const res = await fetch('data/' + encodeURIComponent(file));
    if (!res.ok) throw new Error('HTTP ' + res.status + ' al cargar ' + file);
    const text = await res.text();
    const parsed = Papa.parse(text, {
      header: true,
      skipEmptyLines: true,
      delimiter: file.endsWith('.tsv') ? '\t' : ''
    });
    records = parsed.data;
    const headers = parsed.meta.fields;
    cols = COLUMNS
      .map(c => ({ label: c.label, key: headers.find(h => h.startsWith(c.prefix)) }))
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
    if (['Tipo', 'Tema', 'Municipio'].includes(c.label)) {
      const select = document.createElement('select');
      select.id = c.key + '-filter';
      select.addEventListener('change', () => {
        filters[c.key] = select.value;
        renderTable();
      });
      const optAll = document.createElement('option');
      optAll.value = '';
      optAll.textContent = 'Todos';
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
      tr.insertCell().textContent = row[c.key] || '';
    });
    tr.addEventListener('click', () => showDetail(row));
  });

  document.getElementById('count').textContent = filteredRecords.length + ' registros';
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

// Conecta el evento 'click' del botón Limpiar filtros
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
    return 'Específicos del tipo';
  }

  for (const group of DETAIL_GROUPS) {
    if (group.prefixes.some(prefix => key.startsWith(prefix))) {
      return group.name;
    }
  }

  return 'Otros campos';
}

// Muestra el detalle de un registro
function showDetail(row) {
  const aside = document.getElementById('detail');
  aside.innerHTML = '';

  const closeBtn = document.createElement('button');
  closeBtn.id = 'close-detail';
  closeBtn.textContent = 'Cerrar';
  closeBtn.addEventListener('click', () => {
    aside.hidden = true;
  });
  aside.appendChild(closeBtn);

  const titleKey = cols.find(c => c.key.startsWith('Title'))?.key;
  const title = titleKey ? row[titleKey] : '';
  const h2 = document.createElement('h2');
  h2.textContent = title || '(sin título)';
  aside.appendChild(h2);

  const dl = document.createElement('dl');
  
  // Prefijos que indican campos multivalor a separar por ';'
  const multiValuePrefixes = ['Creator', 'Contributor', 'Interviewee', 'Interpreter', 'Direction', 'Registration'];

  // Recopilar campos por grupo
  const groups = {};
  for (const key of Object.keys(row)) {
    const value = row[key];
    if (value && value.trim() !== '') {
      const groupName = groupOf(key);
      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      groups[groupName].push({ key, value });
    }
  }

  // Orden de renderizado: DETAIL_GROUPS primero, luego 'Específicos del tipo' y 'Otros campos'
  const renderOrder = [
    ...DETAIL_GROUPS.map(g => g.name),
    'Específicos del tipo',
    'Otros campos'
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
        a.textContent = 'Abrir documento';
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


document.addEventListener("DOMContentLoaded", loadIndex);
