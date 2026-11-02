# form-v2 tests

`serialization.js`, `schema.js` and `slices.js` have no imports, so their tests
run on plain Node without a webpack build:

```bash
nvm use 22
tmp=$(mktemp -d)
cp -r assets/js/form-v2 "$tmp"
echo '{"type":"module"}' > "$tmp/form-v2/package.json"
(cd "$tmp/form-v2" && LIBS=<instance node_modules>/ node --test tests/*.test.mjs)
```

`LIBS` is only needed by `conditional.test.mjs`, which checks the data rules
(`conditional/rules.schema.js`) with ajv; without it that test is skipped.

React components (`theme/`, `Section.js`, `Sidebar.js`) are not covered yet.
