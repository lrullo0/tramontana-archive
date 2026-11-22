import Papa from 'vendor/papaparse.min.js';

const dataFile = 'data/Tramontana_Metadata_Binaural_Nodar_80.tsv';
const indexFile = 'data/index.json';

let data = [];
let headers = [];

async function loadData() {
    try {
        const indexResponse = await fetch(indexFile);
        const indexData = await indexResponse.json();
        const file = indexData[0].file;
        const response = await fetch(file);
        const tsvData = await response.text();
        headers = Papa.parse(tsvData, { header: true }).meta.fields;
        data = Papa.parse(tsvData, { header: true }).data;
        renderTable();
    } catch (error) {
        console.error('Error loading data:', error);
    }
}

function renderTable() {
    const table = document.getElementById('data-table');
    table.innerHTML = '';

    // Create table header
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    headers.forEach(header => {
        const th = document.createElement('th');
        th.textContent = header;
        th.addEventListener('click', () => sortTable(header));
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // Create table body
    const tbody = document.createElement('tbody');
    data.forEach(row => {
        const tr = document.createElement('tr');
        headers.forEach(header => {
            const td = document.createElement('td');
            td.textContent = row[header] || '';
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
}

function sortTable(header) {
    data.sort((a, b) => {
        if (header === 'Fecha') {
            return a[header].localeCompare(b[header], 'es', { numeric: true });
        } else {
            return a[header].localeCompare(b[header], 'es', { sensitivity: 'base' });
        }
    });
    renderTable();
}

document.addEventListener('DOMContentLoaded', loadData);
