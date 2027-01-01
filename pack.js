// Checks a still pack and identifies its exact files. A plain script: a page loads it with <script>, Node with import.
// It says nothing about who made a picture. People decide that.
(() => {
  const MiB = 1024 * 1024, LIMITS = { files: 12, width: 1920, height: 1080, fileBytes: 10 * MiB, packBytes: 40 * MiB };
  const must = (ok, message) => { if (!ok) throw Error(message); };
  const text = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));

  const crcs = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  function crc(b, from, to) { let c = ~0; for (let i = from; i < to; i++) c = crcs[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; }

  // Camera data (TIFF): says whether it holds a place, and whether the picture is stored turned.
  function camera(b, notes) {
    notes.add('camera details');
    if (b.length < 8) return;
    const v = new DataView(b.buffer, b.byteOffset, b.length), little = text(b, 0, 2) === 'II', at = v.getUint32(4, little);
    if (at + 2 > b.length) return;
    for (let i = 0, n = v.getUint16(at, little); i < n && at + 14 + i * 12 <= b.length; i++) {
      const entry = at + 2 + i * 12, tag = v.getUint16(entry, little);
      if (tag === 0x8825) notes.add('location');
      if (tag === 0x013b) notes.add('author name');
      if (tag === 0x0112) must(v.getUint16(entry + 8, little) <= 1, 'Save this picture upright. It relies on a camera rotation setting.');
    }
  }

  function png(b, v, notes) {
    let at = 8, size, pixels = false;
    while (at + 12 <= b.length) {
      const n = v.getUint32(at), type = text(b, at + 4, 4), data = at + 8, end = data + n;
      must(end + 4 <= b.length, 'This PNG is cut off.');
      must(crc(b, at + 4, end) === v.getUint32(end), 'This PNG is damaged.');
      if (!size) { must(type === 'IHDR' && n === 13, 'This PNG is damaged.'); size = [v.getUint32(data), v.getUint32(data + 4)]; }
      must(type !== 'acTL', 'Animated pictures are outside a still pack.');
      if (type === 'IDAT') pixels = true;
      if (type === 'eXIf') camera(b.subarray(data, end), notes);
      if (/^[tiz][TE]Xt$/.test(type)) notes.add('written notes');
      at = end + 4;
      if (type === 'IEND') { must(pixels, 'This PNG holds no picture.'); if (at < b.length) notes.add('extra data after the picture'); return size; }
    }
    throw Error('This PNG is cut off.');
  }

  function jpeg(b, v, notes) {
    let at = 2, size, pixels = false;
    while (at + 2 <= b.length) {
      must(b[at] === 255, 'This JPEG is damaged.');
      const tag = b[at + 1];
      if (tag === 255) { at++; continue; }
      if (tag === 0xd9) { must(size && pixels, 'This JPEG holds no picture.'); if (at + 2 < b.length) notes.add('extra data after the picture'); return size; }
      must(at + 4 <= b.length, 'This JPEG is cut off.');
      const n = v.getUint16(at + 2), data = at + 4, end = at + 2 + n;
      must(n >= 2 && end <= b.length, 'This JPEG is cut off.');
      if (tag >= 0xc0 && tag <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(tag)) { must(n >= 8, 'This JPEG is damaged.'); size = [v.getUint16(data + 3), v.getUint16(data + 1)]; }
      if (tag === 0xe1) text(b, data, 6) === 'Exif\0\0' ? camera(b.subarray(data + 6, end), notes) : notes.add('editing details');
      if (tag === 0xed) notes.add('editing details');
      if (tag === 0xfe) notes.add('written notes');
      at = end;
      if (tag === 0xda) { pixels = true; while (at + 1 < b.length && !(b[at] === 255 && b[at + 1] !== 0 && (b[at + 1] < 0xd0 || b[at + 1] > 0xd7))) at++; }
    }
    throw Error('This JPEG is cut off.');
  }

  // One picture's bytes → { format, width, height, bytes, sha256, holds }. `holds` lists details people may not know are inside.
  async function look(bytes) {
    must(bytes.length > 0 && bytes.length <= LIMITS.fileBytes, 'Choose a picture up to 10 MiB.');
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), notes = new Set();
    const isPng = [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n), isJpeg = bytes[0] === 255 && bytes[1] === 216;
    must(isPng || isJpeg, 'Only PNG or JPEG stills qualify.');
    const [width, height] = isPng ? png(bytes, v, notes) : jpeg(bytes, v, notes);
    must(width === LIMITS.width && height === LIMITS.height, 'Use 1920 × 1080 pixels.');
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return { format: isPng ? 'png' : 'jpeg', width, height, bytes: bytes.length, sha256: [...hash].map(n => n.toString(16).padStart(2, '0')).join(''), holds: [...notes].sort() };
  }

  // files: [{ name, bytes: Uint8Array }]. Names appear only in messages, never in the result.
  async function check(files) {
    must(files.length >= 1 && files.length <= LIMITS.files, 'Choose 1–12 stills.');
    must(files.reduce((sum, f) => sum + f.bytes.length, 0) <= LIMITS.packBytes, 'Pack exceeds 40 MiB.');
    const items = [], seen = new Map();
    for (const f of files) {
      let item;
      try { item = await look(f.bytes); } catch (e) { throw Error(`${f.name}: ${e.message}`); }
      must((item.format === 'png' ? /\.png$/i : /\.jpe?g$/i).test(f.name), `${f.name}: the name should end in ${item.format === 'png' ? '.png' : '.jpg'}.`);
      must(!seen.has(item.sha256), `${f.name} and ${seen.get(item.sha256)} are the same picture.`);
      seen.set(item.sha256, f.name); items.push(item);
    }
    return items;
  }

  // Are these the files the draft describes? Any change at all, even to hidden details, counts as a different file.
  async function compare(draft, files) {
    const wanted = draft?.items;
    must(Array.isArray(wanted) && wanted.length && wanted.every(x => /^[0-9a-f]{64}$/.test(x?.sha256)), 'This draft does not identify its files. Ask the artist to check the pack again and save a new draft.');
    const items = await check(files), had = new Set(wanted.map(x => x.sha256)), got = new Set(items.map(x => x.sha256));
    const extra = files.filter((_, i) => !had.has(items[i].sha256)).map(f => f.name), missing = wanted.flatMap((x, i) => got.has(x.sha256) ? [] : [i + 1]);
    return { same: !extra.length && !missing.length && wanted.length === items.length, extra, missing };
  }
  globalThis.PaxPack = { LIMITS, look, check, compare };
})();
