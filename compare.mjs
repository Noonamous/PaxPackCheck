// node compare.mjs draft.json folder — are these exactly the files in the approved draft? Exit 0 yes, 1 no, 2 could not check.
import fs from 'node:fs';
import path from 'node:path';
import './pack.js';
const [draft, folder] = process.argv.slice(2);
try {
  if (!draft || !folder) throw Error('Use: node compare.mjs draft.json folder');
  const entries = fs.readdirSync(folder, { withFileTypes: true }), odd = entries.find(x => !x.isFile());
  if (odd) throw Error(`${odd.name} is not a picture. Put only the delivered pictures in the folder.`);
  for (const x of entries) if (fs.statSync(path.join(folder, x.name)).size > PaxPack.LIMITS.fileBytes) throw Error(`${x.name}: over 10 MiB.`);
  const files = entries.map(x => ({ name: x.name, bytes: new Uint8Array(fs.readFileSync(path.join(folder, x.name))) }));
  const r = await PaxPack.compare(JSON.parse(fs.readFileSync(draft, 'utf8')), files);
  if (r.same) console.log(`Same pack. All ${files.length} files match the draft exactly. This does not show who made them.`);
  else {
    console.log('Not the pack in the draft. Hold it and review again.');
    if (r.extra.length) console.log('Not in the draft: ' + r.extra.join(', '));
    if (r.missing.length) console.log('In the draft but not delivered: item ' + r.missing.join(', '));
    process.exitCode = 1;
  }
} catch (e) { console.error(e instanceof SyntaxError ? 'The draft is not readable JSON.' : e.message); process.exitCode = 2; }
