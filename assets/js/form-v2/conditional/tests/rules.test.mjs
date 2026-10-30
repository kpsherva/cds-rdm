import test from "node:test";
import assert from "node:assert/strict";
import {
  activeRules,
  applyLayout,
  markRequired,
  missingRequired,
  prefillsFor,
} from "../rules.js";

const ctx = (type, community) => ({ formData: { metadata: { resource_type: { id: type } } }, community });
const sections = [
  { id: "basic", paths: ["metadata.title"] },
  { id: "cern", paths: ["custom_fields.cern:experiments"] },
  { id: "publishing", paths: ["custom_fields.journal:journal"] },
  { id: "conference", paths: ["custom_fields.meeting:meeting"] },
  { id: "recommended", paths: ["metadata.contributors"] },
];
const ids = (list) => list.map((s) => s.id);

test("no rule applies to a dataset", () => {
  assert.deepEqual(activeRules(ctx("dataset")), []);
  assert.deepEqual(ids(applyLayout(sections, [])), ids(sections));
});

test("journal article: publishing before CERN, DOI external, mandatory fields", () => {
  const active = activeRules(ctx("publication-article"));
  assert.deepEqual(active.map((r) => r.id), ["journal-article"]);
  assert.deepEqual(ids(applyLayout(sections, active)), ["basic", "publishing", "cern", "conference", "recommended"]);
  assert.deepEqual(prefillsFor(active, ctx("x").formData), [
    { path: "pids.doi", value: { identifier: "", provider: "external" } },
  ]);
  assert.deepEqual(missingRequired({}, active).map((m) => m.label), ["DOI", "Journal title"]);
  const filled = {
    pids: { doi: { identifier: "10.1/x", provider: "external" } },
    custom_fields: { "journal:journal": { title: "Phys. Lett." } },
  };
  assert.deepEqual(missingRequired(filled, active), []);
  // An existing DOI is never overwritten.
  assert.deepEqual(prefillsFor(active, filled), []);
});

test("conference paper: section right after basic information, mandatory", () => {
  const active = activeRules(ctx("publication-conferencepaper"));
  const out = applyLayout(sections, active);
  assert.deepEqual(ids(out), ["basic", "conference", "cern", "publishing", "recommended"]);
  assert.equal(out[1].required, true);
  assert.deepEqual(prefillsFor(active, {}), [{ path: "custom_fields.meeting:meeting", value: [{}] }]);
  assert.deepEqual(prefillsFor(active, { custom_fields: { "meeting:meeting": [{ title: "x" }] } }), []);
  assert.equal(missingRequired({}, active).length, 1);
  assert.equal(
    missingRequired({ custom_fields: { "meeting:meeting": [{ title: "CHEP" }] } }, active).length,
    0
  );
});

test("aleph community prefills experiments and accelerators once, if empty", () => {
  const active = activeRules(ctx("dataset", { slug: "aleph" }));
  const fills = prefillsFor(active, {});
  assert.deepEqual(fills.map((f) => f.path), ["custom_fields.cern:experiments", "custom_fields.cern:accelerators"]);
  assert.equal(fills[0].value[0].id, "ALEPH");
  assert.equal(fills[1].value[0].id, "CERN LEP");
  const have = { custom_fields: { "cern:experiments": [{ id: "CMS" }] } };
  assert.deepEqual(prefillsFor(active, have).map((f) => f.path), ["custom_fields.cern:accelerators"]);
});

test("markRequired sets ui options without mutating the model", () => {
  const model = { ui: { "pids.doi": {}, "custom_fields.journal:journal": { title: { "ui:widget": "text" } } } };
  const out = markRequired(model, activeRules(ctx("publication-article")));
  assert.equal(out.ui["pids.doi"]["ui:options"].required, true);
  assert.equal(out.ui["custom_fields.journal:journal"].title["ui:options"].required, true);
  assert.equal(out.ui["custom_fields.journal:journal"].title["ui:widget"], "text");
  assert.equal(model.ui["pids.doi"]["ui:options"], undefined);
});
