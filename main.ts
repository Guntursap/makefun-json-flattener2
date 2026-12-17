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
// Erasable TypeScript only (Node 22+ type stripping), no dependencies.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';

type Row = (number | string)[];

function quote(s: string): string {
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

function flatten(
  obj: Record<string, unknown>,
  prefix: string,
  colMap: Map<string, number>,
  cols: string[],
  row: Row,
): void {
  for (const key in obj) {
    const name: string = prefix === '' ? key : prefix + '.' + key;
    const v: unknown = obj[key];
    if (v === null || v === undefined) {
      let idx: number | undefined = colMap.get(name);
      if (idx === undefined) {
        idx = cols.length;
        colMap.set(name, idx);
        cols.push(name);
      }
      row.push(idx, '');
    } else if (typeof v === 'object') {
      if (Array.isArray(v)) {
        let idx: number | undefined = colMap.get(name);
        if (idx === undefined) {
          idx = cols.length;
          colMap.set(name, idx);
          cols.push(name);
        }
        row.push(idx, JSON.stringify(v));
      } else {
        flatten(v as Record<string, unknown>, name, colMap, cols, row);
      }
    } else {
      let idx: number | undefined = colMap.get(name);
      if (idx === undefined) {
        idx = cols.length;
        colMap.set(name, idx);
        cols.push(name);
      }
      row.push(idx, typeof v === 'string' ? v : String(v));
    }
  }
}

function convert(text: string): string {
  if (text.trim() === '') return '';
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || data.length === 0) return '';

  const colMap: Map<string, number> = new Map();
  const cols: string[] = [];
  const rows: Row[] = new Array(data.length);

  for (let i = 0; i < data.length; i++) {
    const row: Row = [];
    const item: unknown = data[i];
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      flatten(item as Record<string, unknown>, '', colMap, cols, row);
    }
    rows[i] = row;
  }

  const n: number = cols.length;
  if (n === 0) {
    // Rows exist but carry no columns (e.g. [{} , {}]): one empty line each.
    return new Array(rows.length).join('\n');
  }

  // Final position of every interned column after lexicographic sort.
  const order: number[] = new Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((a: number, b: number): number =>
    cols[a] < cols[b] ? -1 : cols[a] > cols[b] ? 1 : 0,
  );
  const pos: number[] = new Array(n);
  const header: string[] = new Array(n);
  for (let i = 0; i < n; i++) {
    pos[order[i]] = i;
    header[i] = quote(cols[order[i]]);
  }

  const parts: string[] = [header.join(',')];
  const cells: string[] = new Array(n);
  for (let r = 0; r < rows.length; r++) {
    const row: Row = rows[r];
    cells.fill('');
    for (let i = 0; i < row.length; i += 2) {
      cells[pos[row[i] as number]] = quote(row[i + 1] as string);
    }
    parts.push(cells.join(','));
  }
  return parts.join('\n');
}

const inputDir: string = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir: string = process.env.MAKEFUN_OUTPUT_DIR || '/output';

let files: string[] = [];
try {
  files = readdirSync(inputDir).filter((f: string): boolean => f.endsWith('.in'));
} catch {
  files = [];
}

if (files.length > 0) {
  mkdirSync(outputDir, { recursive: true });
  for (const file of files) {
    const text: string = readFileSync(inputDir + '/' + file, 'utf8');
    writeFileSync(outputDir + '/' + file.slice(0, -3) + '.out', convert(text));
  }
} else {
  const text: string = readFileSync(0, 'utf8');
  process.stdout.write(convert(text));
}
