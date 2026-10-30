# form-v2 tests

`serialization.js`, `schema.js` and `slices.js` have no imports, so their tests
run on plain Node without a webpack build:

```bash
nvm use 22
tmp=$(mktemp -d)
cp -r assets/js/form-v2/{serialization.js,schema.js,slices.js,tests} "$tmp"
echo '{"type":"module"}' > "$tmp/package.json"
(cd "$tmp" && node --test tests/core.test.mjs)
```

React components (`theme/`, `Section.js`, `Sidebar.js`) are not covered yet.
