# Pack check

Checks a still pack for the human-only marketplace and records exactly which files were checked.
Nothing is sent anywhere. It can't tell who made a picture; people decide that.

- `pack.js`: for the creator page and for Node. `PaxPack.check(files)` returns one entry per picture with format, size, dimensions, SHA-256, and `holds` (location, author name, camera or editing details, written notes, extra data).
- `compare.mjs`: for the reviewer. `node compare.mjs draft.json folder` says whether a folder holds exactly the pictures in a draft. Exit code 0 yes, 1 no, 2 could not check.

Test: `node --test pack.test.mjs`. The pictures in the tests are plain grey or black.

To use it in a page: load `pack.js`, then call `PaxPack.check(files)`.
Show each item's `holds` to whoever reviews it, and refuse drafts without `sha256`.

Limits: it reads the structure of a file and lists common hidden details, not every possible one. In a page it also opens each picture; `compare.mjs` doesn't.
No real artwork and no PaxCue import has been tried.
