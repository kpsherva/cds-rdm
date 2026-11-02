// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// Conditional behaviour of the form (`?form=conditional`): rules that react to
// what the user enters. Pure (no React), unit tested. The rules are a mocked
// config for the demo; nothing here comes from the backend.
//
// A rule: { id, when(ctx) | if, layout?, open?, required?, prefill? }, where
// ctx = { formData, community }
//   when:     a JS function of ctx (RULES below), or
//   if:       a JSON Schema condition, checked against { ...formData, community }
//             with the form's own validator (SCHEMA_RULES in rules.schema.js).
//             Such a rule is plain data: it could come from the backend.
//   layout:   { move: path, before?: path, after?: path }  move the section that
//             holds `move` before/after the section that holds the other path
//   open:     paths whose sections expand when the rule starts to apply
//   required: [{ path, sub?, check?, label, missing?(formData) }]  mandatory
//             fields; `sub` is a field inside a composite custom field (where
//             the required marker goes). Without `missing` the field is missing
//             when the value (or, for a list, every item's `check ?? sub`) is blank
//   prefill:  [{ path, value, isEmpty?(formData) }]  set once, when the rule
//             starts to apply, and only into empty fields. Without `isEmpty`
//             the value at `path` must be empty (no value, blank, [] or {})

// Explicit extension: the rules are unit tested with plain Node (ESM).
import { getIn } from "../slices.js";

const resourceType = ({ formData }) => formData?.metadata?.resource_type?.id;
const blank = (value) => value == null || (typeof value === "string" && value.trim() === "");

const JOURNAL = "custom_fields.journal:journal";
const MEETING = "custom_fields.meeting:meeting";
const EXPERIMENTS = "custom_fields.cern:experiments";
const ACCELERATORS = "custom_fields.cern:accelerators";
const CONFERENCE_TYPES = ["publication-conferencepaper", "publication-conferenceproceeding"];

export const RULES = [
  {
    id: "journal-article",
    when: (ctx) => resourceType(ctx) === "publication-article",
    // Journal details come right before the CERN section.
    layout: { move: JOURNAL, before: EXPERIMENTS },
    open: [JOURNAL],
    // The article was published elsewhere: it has a DOI already.
    prefill: [
      {
        path: "pids.doi",
        value: { identifier: "", provider: "external" },
        isEmpty: (d) => !d.pids?.doi?.identifier && !d.pids?.doi?.provider,
      },
    ],
    required: [
      {
        path: "pids.doi",
        label: "DOI",
        missing: (d) => blank(d.pids?.doi?.identifier),
      },
      {
        path: JOURNAL,
        sub: "title",
        label: "Journal title",
        missing: (d) => blank(getIn(d, JOURNAL)?.title),
      },
    ],
  },
  {
    id: "conference-paper",
    when: (ctx) => CONFERENCE_TYPES.includes(resourceType(ctx)),
    // The conference section follows the basic information.
    layout: { move: MEETING, after: "metadata.title", requiredSection: true },
    open: [MEETING],
    // One empty meeting is there to be filled in (empty entries are pruned on save).
    prefill: [{ path: MEETING, value: [{}], isEmpty: (d) => !(getIn(d, MEETING) || []).length }],
    required: [
      {
        path: MEETING,
        sub: "title",
        label: "Conference title",
        missing: (d) => !(getIn(d, MEETING) || []).some((m) => !blank(m?.title)),
      },
    ],
  },
  {
    id: "aleph-community",
    when: ({ community }) => community?.slug === "aleph",
    prefill: [
      {
        path: EXPERIMENTS,
        value: [{ id: "ALEPH", title_l10n: "ALEPH" }],
        isEmpty: (d) => !(getIn(d, EXPERIMENTS) || []).length,
      },
      {
        path: ACCELERATORS,
        value: [{ id: "CERN LEP", title_l10n: "CERN LEP" }],
        isEmpty: (d) => !(getIn(d, ACCELERATORS) || []).length,
      },
    ],
  },
];

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** No value, a blank string, an empty list, or an object holding only such values. */
export const isEmptyValue = (value) => {
  if (blank(value)) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (isObject(value)) return Object.values(value).every(isEmptyValue);
  return false;
};

/** Is this mandatory field of a rule still empty? */
export const isMissing = (field, formData) => {
  if (field.missing) return field.missing(formData);
  const value = getIn(formData, field.path);
  const key = field.check ?? field.sub;
  if (!key) return isEmptyValue(value);
  return !(Array.isArray(value) ? value : [value]).some((item) => !blank(item?.[key]));
};

/** Does the rule apply? `isValid(schema, data)` checks the `if` of data rules. */
const applies = (rule, ctx, isValid) =>
  rule.when
    ? rule.when(ctx)
    : isValid(rule.if, { ...ctx.formData, community: ctx.community });

/** The rules that apply to the current form data / community. */
export const activeRules = (ctx, rules = RULES, isValid) =>
  rules.filter((rule) => applies(rule, ctx, isValid));

const indexOfSection = (sections, path) => sections.findIndex((s) => s.paths.includes(path));

/** The sections reordered (and marked mandatory) by the active rules. */
export const applyLayout = (sections, active) => {
  let result = [...sections];
  active.forEach(({ layout }) => {
    if (!layout) return;
    const from = indexOfSection(result, layout.move);
    if (from < 0) return;
    let [section] = result.splice(from, 1);
    if (layout.requiredSection) section = { ...section, required: true };
    const refPath = layout.before || layout.after;
    const ref = indexOfSection(result, refPath);
    if (ref < 0) {
      result.splice(from, 0, section);
      return;
    }
    // Moving "after" a field means after the section that holds it.
    result.splice(layout.before ? ref : ref + 1, 0, section);
  });
  return result;
};

/** The mandatory fields of the active rules: `[{ path, sub?, label, missing }]`. */
export const requiredFields = (active) => active.flatMap((rule) => rule.required || []);

/** Those that are still empty. */
export const missingRequired = (formData, active, t = (s) => s) =>
  requiredFields(active)
    .filter((field) => isMissing(field, formData))
    .map(({ path, sub, label }) => ({ path, sub, label: t(label) }));

/** The model with the mandatory fields marked as required in its ui schema. */
export const markRequired = (model, active) => {
  const fields = requiredFields(active);
  if (!fields.length) return model;
  const ui = { ...model.ui };
  fields.forEach(({ path, sub }) => {
    const node = { ...(ui[path] || {}) };
    if (sub) {
      const holder = node.items ? { ...node.items } : node;
      holder[sub] = {
        ...(holder[sub] || {}),
        "ui:options": { ...(holder[sub]?.["ui:options"] || {}), required: true },
      };
      if (node.items) node.items = holder;
    } else {
      node["ui:options"] = { ...(node["ui:options"] || {}), required: true };
    }
    ui[path] = node;
  });
  return { ...model, ui };
};

/**
 * The prefills of `rules` that apply to `formData`: `[{ path, value }]`, only
 * for fields that are still empty.
 */
export const prefillsFor = (rules, formData) =>
  rules.flatMap((rule) =>
    (rule.prefill || [])
      .filter((p) => (p.isEmpty ? p.isEmpty(formData) : isEmptyValue(getIn(formData, p.path))))
      .map(({ path, value }) => ({ path, value }))
  );

/** The paths whose sections should open for `rules`. */
export const opensFor = (rules) => rules.flatMap((rule) => rule.open || []);
