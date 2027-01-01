// Blank grey pictures only. Nothing here is artwork.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import './pack.js';
const { look, check, compare } = PaxPack, here = import.meta.dirname;
const number = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([number(d.length), b, number(zlib.crc32(b))]); };
function png(shade = 128, extra = [], w = 1920, h = 1080) {
  const rows = Buffer.alloc((w + 1) * h, shade); for (let y = 0; y < h; y++) rows[y * (w + 1)] = 0;
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.concat([number(w), number(h), Buffer.from([8, 0, 0, 0, 0])])), ...extra, chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
}
const jpg = fs.readFileSync(path.join(here, 'blank.jpg'));
const into = (tag, body) => new Uint8Array(Buffer.concat([jpg.subarray(0, 2), Buffer.from([255, tag, (body.length + 2) >> 8, (body.length + 2) & 255]), body, jpg.subarray(2)]));
const tiff = (tag, value, little = true) => { const b = Buffer.alloc(26); b.write(little ? 'II' : 'MM'); const u16 = (n, at) => little ? b.writeUInt16LE(n, at) : b.writeUInt16BE(n, at), u32 = (n, at) => little ? b.writeUInt32LE(n, at) : b.writeUInt32BE(n, at);
  u16(42, 2); u32(8, 4); u16(1, 8); u16(tag, 10); u16(3, 12); u32(1, 14); u16(value, 18); return b; };
const exif = (...a) => into(0xe1, Buffer.concat([Buffer.from('Exif\0\0'), tiff(...a)]));

test('good pictures are described and identified', async () => {
  const a = await look(png()), b = await look(new Uint8Array(jpg));
  assert.deepEqual([a.format, a.width, a.height, a.holds], ['png', 1920, 1080, []]);
  assert.deepEqual([b.format, b.width, b.height, b.holds], ['jpeg', 1920, 1080, []]);
  assert.match(a.sha256, /^[0-9a-f]{64}$/); assert.notEqual(a.sha256, b.sha256);
});
test('hidden details are named', async () => {
  for (const little of [true, false]) assert.deepEqual((await look(exif(0x8825, 0, little))).holds, ['camera details', 'location']);
  assert.deepEqual((await look(exif(0x013b, 0))).holds, ['author name', 'camera details']);
  assert.deepEqual((await look(png(128, [chunk('eXIf', tiff(0x8825, 0))]))).holds, ['camera details', 'location']);
  for (const t of ['tEXt', 'iTXt', 'zTXt']) assert.deepEqual((await look(png(128, [chunk(t, Buffer.from('Author\0Somebody'))]))).holds, ['written notes']);
  assert.deepEqual((await look(into(0xfe, Buffer.from('a note')))).holds, ['written notes']);
  assert.deepEqual((await look(into(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x/>')))).holds, ['editing details']);
  for (const b of [png(), jpg]) assert.deepEqual((await look(new Uint8Array(Buffer.concat([b, Buffer.from('more')])))).holds, ['extra data after the picture']);
});
test('pictures that would not work are refused', async () => {
  const good = png(), bent = png(); bent[bent.length - 30] ^= 1;
  for (const [b, why] of [[new Uint8Array(), /up to 10/], [new Uint8Array(Buffer.from('words')), /Only PNG/], [png(128, [], 800, 600), /1920/], [good.subarray(0, good.length - 20), /cut off/], [bent, /damaged/],
    [new Uint8Array(jpg.subarray(0, jpg.length >> 1)), /cut off/], [png(128, [chunk('acTL', Buffer.alloc(8))]), /Animated/], [exif(0x0112, 6), /upright/]]) await assert.rejects(look(b), why);
});
test('every shortened or altered picture either reads or is refused plainly', async () => {
  for (const source of [exif(0x8825, 0), png(1)]) for (let i = 0; i < 600; i++) {
    const b = i % 2 ? new Uint8Array(source) : new Uint8Array(source.subarray(0, 1 + i * 2)); if (i % 2) b[i] ^= 255;
    await look(b).catch(e => assert.equal(e.constructor, Error, e.stack));
  }
});
test('a pack: limits, names and repeats', async () => {
  const a = { name: 'a.png', bytes: png(1) };
  await assert.rejects(check([]), /1–12/); await assert.rejects(check(Array(13).fill(a)), /1–12/);
  await assert.rejects(check([a, { name: 'b.png', bytes: png(1) }]), /b\.png and a\.png are the same/);
  await assert.rejects(check([{ name: 'a.jpg', bytes: png(1) }]), /end in \.png/);
  await assert.rejects(check(Array(5).fill({ name: 'a.png', bytes: new Uint8Array(9 << 20) })), /40 MiB/);
  assert.ok(!JSON.stringify(await check([a])).includes('a.png'));
});
test('the reviewer’s command tells the approved pack from a changed one', async t => {
  const dir = fs.mkdtempSync(path.join(here, '.test-')); t.after(() => fs.rmSync(dir, { recursive: true }));
  const pack = path.join(dir, 'pack'), draft = path.join(dir, 'draft.json'); fs.mkdirSync(pack);
  const put = (n, b) => fs.writeFileSync(path.join(pack, n), b), run = () => { const r = spawnSync(process.execPath, [path.join(here, 'compare.mjs'), draft, pack], { encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
  put('a.png', png(1)); put('b.png', png(2));
  fs.writeFileSync(draft, JSON.stringify({ items: await check([{ name: 'x.png', bytes: png(2) }, { name: 'y.png', bytes: png(1) }]) }));
  let [code, said] = run(); assert.equal(code, 0, said); assert.match(said, /All 2 files match/);
  put('b.png', png(2, [chunk('tEXt', Buffer.from('a\0b'))])); [code, said] = run(); assert.equal(code, 1); assert.match(said, /Not in the draft: b\.png\s+In the draft but not delivered: item 1/);
  put('b.png', png(2)); put('c.png', png(3)); [code, said] = run(); assert.equal(code, 1); assert.match(said, /c\.png/);
  put('c.png', 'words'); [code, said] = run(); assert.equal(code, 2); assert.match(said, /c\.png: Only PNG/);
  fs.writeFileSync(draft, JSON.stringify({ items: [{ format: 'png' }] })); [code, said] = run(); assert.equal(code, 2); assert.match(said, /does not identify/);
});
