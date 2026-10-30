// Run with Node >= 18 (`node --test`) from a directory whose package.json has
// {"type": "module"} -- see tests/README.md. Covers the import-free modules.
import test from "node:test";
import assert from "node:assert/strict";
import {
  pruneEmpty,
  toFormData,
  toPayload,
  parseErrors,
  hasBlockingErrors,
  countIssues,
} from "../serialization.js";
import { buildFormModel } from "../schema.js";
import { computeEditorState } from "../editorState.js";
import { pickSchema, pickUiSchema, pickData, mergeSlice } from "../slices.js";

const config = {
  vocabularies: {
    resource_type: [
      { id: "image", type_name: "Image", subtype_name: "" },
      { id: "publication-article", type_name: "Text", subtype_name: "Journal article" },
    ],
  },
  custom_fields: {
    ui: [
      {
        section: "CERN",
        ui_widget: "CERNFields",
        fields: [
          { field: "cern:administrative_unit", ui_widget: "Input", props: { label: "Administrative Unit" } },
          {
            field: "cern:programmes",
            ui_widget: "Dropdown",
            is_vocabulary: true,
            props: { label: "Programme", multiple: false, autocompleteFrom: "/api/vocabularies/programmes" },
          },
          { field: "foo:bar", ui_widget: "UnknownWidget", props: {} },
          {
            field: "journal:journal",
            ui_widget: "Journal",
            props: {
              label: "Journal",
              labelIcon: "newspaper outline",
              title: { label: "Title", placeholder: "Phys. Rev.", description: "Journal title" },
              issn: { label: "ISSN" },
              volume: { label: "Volume" },
            },
          },
        ],
      },
    ],
  },
};

test("pruneEmpty drops null/empty values recursively", () => {
  assert.deepEqual(
    pruneEmpty({ a: null, b: "", c: [], d: { e: null }, f: [{ g: null }, { h: 1 }], i: 0, j: false }),
    { f: [{ h: 1 }], i: 0, j: false }
  );
  assert.equal(pruneEmpty({ a: null }), undefined);
});

test("toFormData reduces the backend null template", () => {
  const record = {
    id: null,
    metadata: { title: null, creators: [], publication_date: "2026-10-29", resource_type: null },
    access: { record: null, files: null, embargo: { active: null } },
    files: { enabled: true },
    pids: {},
    custom_fields: {},
    stats: { views: 3 },
  };
  assert.deepEqual(toFormData(record), {
    metadata: { publication_date: "2026-10-29" },
    files: { enabled: true },
  });
});

test("toPayload strips expanded vocab values and always sends pids", () => {
  const payload = toPayload({
    metadata: { title: "T" },
    custom_fields: {
      "cern:programmes": { id: "p1", title_l10n: "Programme 1" },
      "cern:experiments": [{ id: "e1", title_l10n: "E1" }],
      "cern:projects": ["x"],
    },
    expanded: { junk: true },
    ui: { junk: true },
  });
  assert.deepEqual(payload, {
    metadata: { title: "T" },
    custom_fields: {
      "cern:programmes": { id: "p1" },
      "cern:experiments": [{ id: "e1" }],
      "cern:projects": ["x"],
    },
    pids: {},
  });
  assert.deepEqual(toPayload({}), { metadata: {}, custom_fields: {}, pids: {} });
});

test("toPayload sends id-only vocabulary values and localizes custom entries", () => {
  const { metadata } = toPayload({
    metadata: {
      creators: [
        {
          person_or_org: { type: "personal", family_name: "Doe" },
          role: { id: "editor", title: { en: "Editor" } },
          affiliations: [{ id: "cern", name: "CERN" }, { name: "Free text org" }],
        },
      ],
      rights: [
        { id: "cc-by-4.0", title: { en: "CC" }, link: "https://x" },
        { title: "My license", description: "d", link: "https://y" },
      ],
      funding: [
        { funder: { id: "00k4n6c32", name: "EC" }, award: { id: "award-1", title: { en: "A" } } },
        { funder: { id: "f2" }, award: { title: "Custom", number: "42" } },
        { funder: { id: "f3" } },
      ],
    },
  });
  assert.deepEqual(metadata.creators[0].role, { id: "editor" });
  assert.deepEqual(metadata.creators[0].affiliations, [{ id: "cern" }, { name: "Free text org" }]);
  assert.deepEqual(metadata.rights, [
    { id: "cc-by-4.0" },
    { title: { en: "My license" }, description: { en: "d" }, link: "https://y" },
  ]);
  assert.deepEqual(metadata.funding, [
    { funder: { id: "00k4n6c32" }, award: { id: "award-1" } },
    { funder: { id: "f2" }, award: { title: { en: "Custom" }, number: "42" } },
    { funder: { id: "f3" } },
  ]);
});

test("parseErrors builds extraErrors, keeps colon names and separates warnings", () => {
  const { extraErrors, issues } = parseErrors([
    { field: "metadata.title", messages: ["Missing data"] },
    { field: "metadata.creators.0.person_or_org.name", messages: ["Bad"], severity: "error" },
    { field: "custom_fields.cern:programmes", messages: ["Unknown"] },
    { field: "metadata.description", messages: ["Short"], severity: "warning" },
  ]);
  assert.deepEqual(extraErrors.metadata.title.__errors, ["Missing data"]);
  assert.deepEqual(
    extraErrors.metadata.creators["0"].person_or_org.name.__errors,
    ["Bad"]
  );
  assert.deepEqual(extraErrors.custom_fields["cern:programmes"].__errors, ["Unknown"]);
  assert.equal(extraErrors.metadata.description, undefined);
  assert.equal(issues.length, 4);
  assert.equal(hasBlockingErrors(issues), true);
  assert.equal(hasBlockingErrors(issues.filter((i) => i.severity === "warning")), false);
  assert.equal(countIssues(issues, ["metadata.title", "custom_fields.cern:programmes"]), 2);
});

test("buildFormModel maps custom fields and reports unsupported widgets", () => {
  const model = buildFormModel(config);
  const cf = model.schema.properties.custom_fields.properties;
  assert.equal(cf["cern:administrative_unit"].type, "string");
  assert.equal(cf["cern:programmes"].type, "object");
  assert.deepEqual(model.skipped, [{ field: "foo:bar", ui_widget: "UnknownWidget" }]);
  const journal = cf["journal:journal"];
  assert.deepEqual(Object.keys(journal.properties), ["title", "issn", "volume"]);
  const journalUi = model.ui["custom_fields.journal:journal"];
  assert.deepEqual(journalUi["ui:grid"], [
    { field: "title", width: 12 },
    { field: "issn", width: 4 },
    { field: "volume", width: 6 },
  ]);
  assert.equal(journalUi.title["ui:help"], "Journal title");
  assert.equal(journalUi["ui:options"].icon, "newspaper outline");
  const cern = model.sections.find((s) => s.id === "cern-section");
  assert.deepEqual(cern.paths, [
    "custom_fields.cern:administrative_unit",
    "custom_fields.cern:programmes",
    "custom_fields.journal:journal",
  ]);
  assert.equal(cern.containerUi.custom_fields["ui:grid"][0].field, "cern:departments");
  assert.equal(model.ui["custom_fields.cern:programmes"]["ui:field"], "vocabularyField");
  const rt = model.ui["metadata.resource_type"].id["ui:options"].choices;
  assert.equal(rt[1].label, "Text - Journal article");
  assert.equal(rt[0].label, "Image");
  // Choices live in the ui schema, not as `oneOf` (RJSF would match them all per render).
  assert.equal(model.schema.properties.metadata.properties.resource_type.properties.id.oneOf, undefined);
});

test("slices: pick and merge keep the data API-shaped", () => {
  const model = buildFormModel(config);
  const cern = model.sections.find((s) => s.id === "cern-section");
  const schema = pickSchema(model.schema, cern.paths);
  assert.deepEqual(Object.keys(schema.properties), ["custom_fields"]);
  assert.deepEqual(Object.keys(schema.properties.custom_fields.properties), [
    "cern:administrative_unit",
    "cern:programmes",
    "journal:journal",
  ]);
  const ui = pickUiSchema(model.ui, cern.paths, cern.containerUi);
  assert.equal(ui.custom_fields["cern:programmes"]["ui:field"], "vocabularyField");
  assert.equal(ui.custom_fields["ui:grid"][1].field, "cern:administrative_unit");

  const formData = { metadata: { title: "T" }, custom_fields: { "cern:administrative_unit": "A" } };
  const slice = pickData(formData, cern.paths);
  assert.deepEqual(slice, { custom_fields: { "cern:administrative_unit": "A" } });

  const edited = { custom_fields: { "cern:administrative_unit": "B", "cern:programmes": { id: "p" } } };
  const merged = mergeSlice(formData, cern.paths, edited);
  assert.deepEqual(merged.custom_fields, {
    "cern:administrative_unit": "B",
    "cern:programmes": { id: "p" },
  });
  assert.equal(merged.metadata, formData.metadata, "untouched slices keep identity");

  const cleared = mergeSlice(merged, cern.paths, {});
  assert.equal(cleared.custom_fields, undefined, "empty parents are removed");
  assert.equal(cleared.metadata.title, "T");
});

test("editor state: no community -> plain publish", () => {
  const ui = computeEditorState({ status: "draft", versions: { index: 1 }, parent: {} }).ui;
  assert.equal(ui.showSubmitForReviewButton, false);
  assert.equal(ui.showDirectPublishButton, false);
});

test("editor state: draft with a community review -> submit for review", () => {
  const community = { id: "c1", ui: { permissions: { can_include_directly: false } } };
  const record = {
    status: "draft_with_review",
    versions: { index: 1 },
    parent: { review: { receiver: { community: "c1" } } },
    expanded: { parent: { review: { receiver: community } } },
  };
  const { ui, actions } = computeEditorState(record);
  assert.equal(ui.showSubmitForReviewButton, true);
  assert.equal(ui.showDirectPublishButton, false);
  assert.equal(ui.disableSubmitForReviewButton, false);
  assert.equal(actions.shouldUpdateReview, false);
  community.ui.permissions.can_include_directly = true;
  assert.equal(computeEditorState(record).ui.showDirectPublishButton, true);
});

test("editor state: declined/expired review and published records", () => {
  const community = { id: "c1" };
  const declined = {
    status: "declined",
    versions: { index: 1 },
    parent: { review: { receiver: { community: "c1" } } },
    expanded: { parent: { review: { receiver: community } } },
  };
  const ui = computeEditorState(declined).ui;
  assert.equal(ui.showSubmitForReviewButton, false);
  assert.equal(ui.showChangeCommunityButton, true);

  const published = { status: "published", versions: { index: 1 }, parent: {} };
  assert.equal(computeEditorState(published).ui.showSubmitForReviewButton, false);
  assert.equal(computeEditorState(published).ui.showCommunityHeader, false);
  assert.equal(computeEditorState({ status: "draft", parent: {}, versions: { index: 1 } }, null).selectedCommunity, null);
});

test("editor state: new draft for a preselected community", () => {
  const community = { id: "c1", ui: { permissions: { can_include_directly: false } } };
  const draft = { status: "draft", versions: { index: 1 }, parent: {} };
  const { ui, actions, selectedCommunity } = computeEditorState(draft, community);
  assert.equal(selectedCommunity, community);
  assert.equal(ui.showSubmitForReviewButton, true);
  // saving creates the review request
  assert.equal(actions.shouldUpdateReview, true);
  assert.equal(actions.shouldDeleteReview, false);
  // once the review exists nothing is left to create
  const withReview = {
    ...draft,
    status: "draft_with_review",
    parent: { review: { receiver: { community: "c1" } } },
  };
  assert.equal(computeEditorState(withReview, community).actions.shouldUpdateReview, false);
  // clearing the community deletes it
  assert.equal(computeEditorState(withReview, null).actions.shouldDeleteReview, true);
});

test("pids: one pidField per configured scheme, first in the basic section", () => {
  const pid = {
    scheme: "doi",
    field_label: "Digital Object Identifier",
    can_be_managed: true,
    can_be_unmanaged: true,
  };
  const model = buildFormModel({ ...config, pids: [pid], is_doi_required: false });
  assert.deepEqual(Object.keys(model.schema.properties.pids.properties), ["doi"]);
  assert.equal(model.sections[0].paths[0], "pids.doi");
  const ui = model.ui["pids.doi"];
  assert.equal(ui["ui:field"], "pidField");
  assert.equal(ui["ui:options"].pid, pid);
  assert.equal(ui["ui:options"].required, false);
  // no PID config: nothing is rendered
  assert.equal(buildFormModel(config).sections[0].paths[0], "metadata.resource_type");
  // the empty `{identifier: "", provider: "external"}` the field sets while
  // typing must reach the backend unpruned, as the stock form does
  assert.deepEqual(
    toPayload({ pids: { doi: { identifier: "", provider: "external" } } }).pids,
    { doi: { identifier: "", provider: "external" } }
  );
});

test("editor state: community selection button rules", () => {
  const draft = { status: "draft", versions: { index: 1 }, parent: {} };
  let ui = computeEditorState(draft).ui;
  assert.equal(ui.showCommunitySelectionButton, true);
  assert.equal(ui.disableCommunitySelectionButton, false);
  assert.equal(ui.showCommunityHeader, true);

  // published records cannot be moved
  ui = computeEditorState({ ...draft, status: "published" }).ui;
  assert.equal(ui.showCommunitySelectionButton, false);

  // in review: the button shows but is disabled
  const community = { id: "c1" };
  const inReview = {
    ...draft,
    status: "in_review",
    parent: { review: { receiver: { community: "c1" } } },
    expanded: { parent: { review: { receiver: community } } },
  };
  ui = computeEditorState(inReview).ui;
  assert.equal(ui.showCommunitySelectionButton, true);
  assert.equal(ui.disableCommunitySelectionButton, true);
});

test("payload: subjects, languages and dates are sent in API shape", () => {
  const payload = toPayload({
    metadata: {
      subjects: [{ id: "a", subject: "A", scheme: "x" }, { subject: "free text" }],
      languages: [{ id: "eng", title_l10n: "English" }],
      dates: [{ date: "2020", type: { id: "issued", title_l10n: "Issued" } }],
    },
  });
  assert.deepEqual(payload.metadata.subjects, [{ id: "a" }, { subject: "free text" }]);
  assert.deepEqual(payload.metadata.languages, [{ id: "eng" }]);
  assert.deepEqual(payload.metadata.dates, [{ date: "2020", type: { id: "issued" } }]);
});

test("payload: repeatable rows send vocabulary columns as {id}", () => {
  const { metadata } = toPayload({
    metadata: {
      additional_titles: [{ title: "T", type: { id: "subtitle", title_l10n: "Subtitle" }, lang: { id: "eng" } }],
      related_identifiers: [
        {
          relation_type: { id: "cites", title_l10n: "Cites" },
          identifier: "10.1/x",
          scheme: "doi",
          resource_type: { id: "dataset", title: { en: "Dataset" } },
        },
      ],
      references: [{ reference: "Ref" }, {}],
    },
  });
  assert.deepEqual(metadata.additional_titles, [{ title: "T", type: { id: "subtitle" }, lang: { id: "eng" } }]);
  assert.deepEqual(metadata.related_identifiers[0].relation_type, { id: "cites" });
  assert.deepEqual(metadata.related_identifiers[0].resource_type, { id: "dataset" });
  assert.deepEqual(metadata.references, [{ reference: "Ref" }]);
});

test("custom fields: CDSMeeting is a list of meetings with nested identifiers", () => {
  const label = (l) => ({ label: l, placeholder: "", description: "" });
  const model = buildFormModel(
    {
      vocabularies: { related_identifiers: { scheme: [{ value: "doi", text: "DOI" }] } },
      custom_fields: {
        ui: [
          {
            section: "Conference",
            active: false,
            fields: [
              {
                field: "meeting:meeting",
                ui_widget: "CDSMeeting",
                props: { title: label("Title"), acronym: label("Acronym"), place: label("Place") },
              },
            ],
          },
        ],
      },
    },
    {}
  );
  assert.deepEqual(model.skipped, []);
  const schema = model.schema.properties.custom_fields.properties["meeting:meeting"];
  assert.equal(schema.type, "array");
  assert.deepEqual(Object.keys(schema.items.properties), ["title", "acronym", "place", "identifiers"]);
  const ui = model.ui["custom_fields.meeting:meeting"].items;
  assert.deepEqual(
    ui["ui:grid"].map((g) => g.field),
    ["title", "acronym", "place", "identifiers"]
  );
  assert.equal(ui.identifiers.items.scheme["ui:options"].choices[0].value, "doi");
});
