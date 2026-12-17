// Fastest Nested JSON Flattener to Dotted CSV
// Reads a JSON array of objects, flattens nested plain objects into
// dot-separated columns, and emits RFC 4180 CSV.
//
// File mode:  /input/<id>.in  ->  /output/<id>.out   (for every *.in file)
// Pipe mode:  stdin           ->  stdout              (when no input files)
//
// Speed notes: single pass over the parsed input. Column names are interned
// once in a Map; each row is kept as a flat [columnIndex, value, ...] list,
// so the emit phase needs no per-row Map or regex. Columns are sorted once,
// then every row is scattered into a pre-sized array by final position.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

function quote(s) {
  if (
    s.indexOf(',') === -1 &&
    s.indexOf('"') === -1 &&
    s.indexOf('\n') === -1 &&
    s.indexOf('\r') === -1
  ) {
    return s;
  }
  return '"' + s.replaceAll('"', '""') + '"';
}

function flatten(obj, prefix, colMap, cols, row) {
  for (const key in obj) {
    const name = prefix === '' ? key : prefix + '.' + key;
    const v = obj[key];
    if (v === null || v === undefined) {
      let idx = colMap.get(name);
      if (idx === undefined) {
        idx = cols.length;
        colMap.set(name, idx);
        cols.push(name);
      }
      row.push(idx, '');
    } else if (typeof v === 'object') {
      if (Array.isArray(v)) {
        let idx = colMap.get(name);
        if (idx === undefined) {
          idx = cols.length;
          colMap.set(name, idx);
          cols.push(name);
        }
        row.push(idx, JSON.stringify(v));
      } else {
        flatten(v, name, colMap, cols, row);
      }
    } else {
      let idx = colMap.get(name);
      if (idx === undefined) {
        idx = cols.length;
        colMap.set(name, idx);
        cols.push(name);
      }
      row.push(idx, typeof v === 'string' ? v : String(v));
    }
  }
}

function convert(text) {
  if (text.trim() === '') return '';
  const data = JSON.parse(text);
  if (!Array.isArray(data) || data.length === 0) return '';

  const colMap = new Map();
  const cols = [];
  const rows = new Array(data.length);

  for (let i = 0; i < data.length; i++) {
    const row = [];
    const item = data[i];
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      flatten(item, '', colMap, cols, row);
    }
    rows[i] = row;
  }

  const n = cols.length;
  if (n === 0) {
    // Rows exist but carry no columns (e.g. [{} , {}]): one empty line each.
    return new Array(rows.length).join('\n');
  }

  // Final position of every interned column after lexicographic sort.
  const order = new Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((a, b) => (cols[a] < cols[b] ? -1 : cols[a] > cols[b] ? 1 : 0));
  const pos = new Array(n);
  const header = new Array(n);
  for (let i = 0; i < n; i++) {
    pos[order[i]] = i;
    header[i] = quote(cols[order[i]]);
  }

  const parts = [header.join(',')];
  const cells = new Array(n);
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    cells.fill('');
    for (let i = 0; i < row.length; i += 2) {
      cells[pos[row[i]]] = quote(row[i + 1]);
    }
    parts.push(cells.join(','));
  }
  return parts.join('\n');
}

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

let files = [];
try {
  files = readdirSync(inputDir).filter((f) => f.endsWith('.in'));
} catch {
  files = [];
}

if (files.length > 0) {
  mkdirSync(outputDir, { recursive: true });
  for (const file of files) {
    const text = readFileSync(inputDir + '/' + file, 'utf8');
    writeFileSync(outputDir + '/' + file.slice(0, -3) + '.out', convert(text));
  }
} else {
  const text = readFileSync(0, 'utf8');
  process.stdout.write(convert(text));
}
