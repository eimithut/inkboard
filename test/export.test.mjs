import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {}, TextEncoder, Uint8Array };
vm.runInNewContext(fs.readFileSync('public/export.js', 'utf8'), sandbox);
const { plainLines, buildJpegPdf } = sandbox.window.InkExport;

test('macht aus Markdown lesbare Exportzeilen', () => {
  const lines = plainLines('# Titel\n\n**Fett** und `Code`\n- [ ] offen\n- [x] fertig\n[Link](https://example.com)');
  assert.deepEqual([...lines], ['Titel', '', 'Fett und Code', '☐ offen', '☑ fertig', 'Link']);
});

test('baut ein einseitiges PDF mit eingebettetem JPEG', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const pdf = buildJpegPdf(jpeg, 320, 200);
  const text = new TextDecoder('latin1').decode(pdf);
  assert.match(text, /^%PDF-1\.4/);
  assert.match(text, /\/DCTDecode/);
  assert.match(text, /\/Width 320/);
  assert.match(text, /\/Height 200/);
  assert.match(text, /startxref/);
  assert.match(text, /%%EOF/);
  const xref = text.match(/startxref\n(\d+)/);
  assert.ok(xref);
  const offset = Number(xref[1]);
  assert.equal(text.slice(offset, offset + 4), 'xref');
  for (let i = 1; i <= 5; i += 1) {
    const match = new RegExp(`(\\d{10}) 00000 n `, 'g');
    const entries = [...text.matchAll(match)];
    const at = Number(entries[i - 1][1]);
    assert.equal(text.slice(at, at + `${i} 0 obj`.length), `${i} 0 obj`);
  }
});
