import test from "node:test";
import assert from "node:assert/strict";
import { locate, missingEssentials, splitSections, stepOfField } from "../steps.js";

const sections = [
  {
    id: "basic-information-section",
    label: "Basic information",
    paths: [
      "pids.doi",
      "metadata.resource_type",
      "metadata.title",
      "metadata.additional_titles",
      "metadata.publication_date",
      "metadata.creators",
      "metadata.description",
      "metadata.rights",
      "metadata.copyright",
    ],
  },
  { id: "cern-section", paths: ["custom_fields.cern:experiments"] },
];

test("step 1 keeps the essentials, step 2 the rest", () => {
  const [one, two] = splitSections(sections);
  assert.deepEqual(one[0].paths, [
    "pids.doi",
    "metadata.resource_type",
    "metadata.title",
    "metadata.publication_date",
    "metadata.creators",
    "metadata.rights",
  ]);
  assert.deepEqual(two[0].paths, ["metadata.additional_titles", "metadata.description", "metadata.copyright"]);
  assert.equal(two[1].id, "cern-section");
});

test("missing essentials", () => {
  assert.equal(missingEssentials({}).length, 4);
  const done = {
    metadata: {
      resource_type: { id: "publication" },
      title: " x ",
      publication_date: "2026",
      creators: [{ person_or_org: { name: "A" } }],
    },
  };
  assert.deepEqual(missingEssentials(done), []);
  assert.deepEqual(
    missingEssentials({ metadata: { ...done.metadata, title: "  ", creators: [] } }).map((m) => m.path),
    ["metadata.title", "metadata.creators"]
  );
});

test("stepOfField", () => {
  const steps = [{ paths: ["metadata.title"] }, { paths: ["metadata.description"] }];
  assert.equal(stepOfField("metadata.title", steps), 0);
  assert.equal(stepOfField("metadata.description.x", steps), 1);
  assert.equal(stepOfField("unknown", steps), 0);
});

test("locate finds step, section and anchor", () => {
  const one = [{ id: "essentials", paths: ["metadata.title", "metadata.creators"] }];
  const two = [{ id: "more", paths: ["metadata.description"] }];
  const steps = [
    { paths: ["metadata.title", "metadata.creators", "files"], sections: one },
    { paths: ["metadata.description"], sections: two },
  ];
  assert.deepEqual(locate("metadata.creators.0.person_or_org.name", steps, null), {
    step: 0,
    sectionId: "essentials",
    anchorPath: "metadata.creators",
  });
  assert.equal(locate("metadata.description", steps, null).step, 1);
  // Outside the sections (files): no section.
  assert.deepEqual(locate("files.enabled", steps, null), { step: 0, sectionId: null, anchorPath: null });
  // One-page form: the sections list is used and the step is always 0.
  assert.equal(locate("metadata.title", null, one).sectionId, "essentials");
});
