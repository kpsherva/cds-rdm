// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// The same three demo rules as RULES in rules.js, written as data: `if` is a
// JSON Schema condition (checked with the form's own validator against
// { ...formData, community }) and the effects name paths and values. Nothing
// here is a function, so this list could be served by the backend as JSON.
// Try it with `?form=conditional&rules=schema`.
//
// What RJSF's own `if/then` could and could not do for these rules is in
// docs/RJSF-DEPOSIT-FORM.md (conditional rules): it covers `required` and
// `default`, but not the layout, the open sections or "prefill once".

const JOURNAL = "custom_fields.journal:journal";
const MEETING = "custom_fields.meeting:meeting";
const EXPERIMENTS = "custom_fields.cern:experiments";
const ACCELERATORS = "custom_fields.cern:accelerators";

// metadata.resource_type.id is one of `ids`
const resourceTypeIn = (...ids) => ({
  type: "object",
  required: ["metadata"],
  properties: {
    metadata: {
      type: "object",
      required: ["resource_type"],
      properties: {
        resource_type: {
          type: "object",
          required: ["id"],
          properties: { id: { enum: ids } },
        },
      },
    },
  },
});

const communityIs = (slug) => ({
  type: "object",
  required: ["community"],
  properties: { community: { type: "object", properties: { slug: { const: slug } }, required: ["slug"] } },
});

export const SCHEMA_RULES = [
  {
    id: "journal-article",
    if: resourceTypeIn("publication-article"),
    layout: { move: JOURNAL, before: EXPERIMENTS },
    open: [JOURNAL],
    prefill: [{ path: "pids.doi", value: { identifier: "", provider: "external" } }],
    required: [
      { path: "pids.doi", check: "identifier", label: "DOI" },
      { path: JOURNAL, sub: "title", label: "Journal title" },
    ],
  },
  {
    id: "conference-paper",
    if: resourceTypeIn("publication-conferencepaper", "publication-conferenceproceeding"),
    layout: { move: MEETING, after: "metadata.title", requiredSection: true },
    open: [MEETING],
    prefill: [{ path: MEETING, value: [{}] }],
    required: [{ path: MEETING, sub: "title", label: "Conference title" }],
  },
  {
    id: "aleph-community",
    if: communityIs("aleph"),
    prefill: [
      { path: EXPERIMENTS, value: [{ id: "ALEPH", title_l10n: "ALEPH" }] },
      { path: ACCELERATORS, value: [{ id: "CERN LEP", title_l10n: "CERN LEP" }] },
    ],
  },
];
