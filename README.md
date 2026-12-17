# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![make.fun rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Guntursap/makefun-json-flattener2/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![make.fun reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/Guntursap/makefun-json-flattener2/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Flattens a JSON array of objects into dotted-column CSV, as fast as plain
Node allows. Nested plain objects become dot-separated columns
(`user.addr.city`), arrays are emitted as compact JSON strings, `null` and
missing keys become empty cells, the header lists every unique column sorted
lexicographically, row order is preserved, and quoting follows RFC 4180.

## Usage

File mode (the bounty harness): every `/input/<id>.in` is converted to
`/output/<id>.out`.

```sh
node main.mjs
```

Pipe mode: with no input files present, JSON is read from stdin and CSV is
written to stdout.

```sh
echo '[{"id":1,"user":{"name":"Ada","age":30}},{"id":2,"user":{"name":"Bob, Jr."},"active":true}]' | node main.mjs
```

```csv
active,id,user.age,user.name
,1,30,Ada
true,2,,"Bob, Jr."
```

`main.ts` is the same implementation in erasable TypeScript (Node 22+ type
stripping, zero dependencies); either entry point works:

```sh
node main.ts < input.json > output.csv
```

Input/output directories can be overridden with `MAKEFUN_INPUT_DIR` and
`MAKEFUN_OUTPUT_DIR` (defaults `/input` and `/output`).

## Speed notes

- Single pass over the parsed input; no intermediate flattened objects.
- Column names are interned once in a `Map`; each row is stored as a flat
  `[columnIndex, value, ...]` list, so emitting needs no per-row `Map`,
  object, or regex.
- Columns are sorted once; every row is then scattered into one reused
  pre-sized cell array by final column position and joined.
- Quoting is decided with native `indexOf` scans, and output is assembled
  with a single `join`.
- Local check: 200,000 nested rows (~31 MB JSON) convert in ~1.25 s
  including Node startup and `JSON.parse`.
