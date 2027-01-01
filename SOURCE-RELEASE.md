# Pack check

**This is unfinished work that Pax has never released.** It checks a folder of still pictures: format, size, fingerprint and hidden details such as a location. It can’t tell who made a picture.

It's here so anyone can read, run and change it. There's no support, no promise of a release, and it may change or stop.

Made on 1 January 2027 from our private history at `228368d56012b843037781ccdbec5936d33e12f1`. That history stays private.

## Run or build it

Nothing to build. In a page, load `pack.js`. To compare a folder with a draft: `node compare.mjs draft.json folder`.

## Check it

`node --test pack.test.mjs`. Result: 6 passed, none failed.

## Left out or changed

- `make-blank.mjs`
- `site/creators.js`
- `site/make.py`

The script that made the blank picture and a page for a marketplace that doesn’t exist yet were left out. The changed files are: `README.md`.

`SOURCE-RELEASE.md`, `.gitattributes` and `LICENSE` are new.

## Licence

MIT: see `LICENSE`. The names Pax and of its apps, the dove, and the logos and icons aren't part of that permission. Give a changed version its own name and picture. Parts made by others keep their own licences, which are in this source.
