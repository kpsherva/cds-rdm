// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// The form data IS the API payload (no form-only shapes), so this module only:
//  - prunes the null-filled template the backend sends for new drafts,
//  - strips read-only/expanded keys before saving,
//  - converts backend errors into RJSF `extraErrors`.
// Keep it free of imports so it can be unit tested without a webpack build.

// Top-level keys the API accepts back on PUT/POST (same list as stock RDM).
const WRITABLE_KEYS = [
  "access",
  "metadata",
  "id",
  "links",
  "files",
  "media_files",
  "pids",
  "parent",
  "custom_fields",
];

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Recursively drops null, undefined, "", empty arrays and empty objects.
 * Returns undefined when nothing is left.
 */
export const pruneEmpty = (value) => {
  if (value === null || value === undefined || value === "") return undefined;
  if (Array.isArray(value)) {
    const items = value.map(pruneEmpty).filter((v) => v !== undefined);
    return items.length ? items : undefined;
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const pruned = pruneEmpty(v);
      if (pruned !== undefined) out[k] = pruned;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value;
};

/**
 * Backend record -> RJSF formData.
 * `pids` is kept even if empty-ish (it is meaningful to the backend), `files`
 * is reduced to the `enabled` flag (file entries are handled by the file field).
 */
export const toFormData = (record = {}) => {
  const base = { ...record };
  const pids = base.pids;
  const pruned = pruneEmpty(WRITABLE_KEYS.reduce((acc, key) => {
    if (base[key] !== undefined) acc[key] = base[key];
    return acc;
  }, {})) || {};
  if (pids && Object.keys(pids).length) pruned.pids = pids;
  if (record.files && record.files.enabled !== undefined) {
    pruned.files = { ...(pruned.files || {}), enabled: record.files.enabled };
    // The uploaded files themselves live in the files API, not in the form.
    if (record.files.default_preview) {
      pruned.files.default_preview = record.files.default_preview;
    }
  }
  return pruned;
};

// Vocabulary values come back expanded ({id, title_l10n, ...}); the API only
// needs the id. Everything else stays untouched.
const stripExpandedVocab = (value) => {
  if (Array.isArray(value)) return value.map(stripExpandedVocab);
  if (isPlainObject(value)) {
    if (typeof value.id === "string" && ("title_l10n" in value || "title" in value) &&
        Object.keys(value).every((k) => ["id", "title_l10n", "title", "props", "icon", "description"].includes(k))) {
      return { id: value.id };
    }
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, stripExpandedVocab(v)])
    );
  }
  return value;
};

// The backend returns vocabulary-backed values expanded (`{id, title: ...}`)
// but only accepts the id back. Entries without an id are free text/custom.
const idOnly = (value) => (value?.id ? { id: value.id } : value);
const localized = (value, locale) =>
  typeof value === "string" ? { [locale]: value } : value;
const each = (list, fn) => (Array.isArray(list) ? list.map(fn) : list);

const creatibutorPayload = (c) => ({
  ...c,
  role: idOnly(c.role),
  affiliations: each(c.affiliations, (a) => (a?.id ? { id: a.id } : a?.name ? { name: a.name } : a)),
});

const rightPayload = (r, locale) =>
  r.id
    ? { id: r.id }
    : { ...r, title: localized(r.title, locale), description: localized(r.description, locale) };

const fundingPayload = (f, locale) => ({
  ...f,
  funder: idOnly(f.funder),
  award: f.award?.id
    ? { id: f.award.id }
    : f.award && { ...f.award, title: localized(f.award.title, locale) },
});

const metadataPayload = (metadata, locale) => ({
  ...metadata,
  creators: each(metadata.creators, creatibutorPayload),
  contributors: each(metadata.contributors, creatibutorPayload),
  rights: each(metadata.rights, (r) => rightPayload(r, locale)),
  funding: each(metadata.funding, (f) => fundingPayload(f, locale)),
  // Vocabulary subjects are sent as `{id}`, free-text ones as `{subject}`.
  subjects: each(metadata.subjects, (s) => (s?.id ? { id: s.id } : s)),
  languages: each(metadata.languages, idOnly),
  dates: each(metadata.dates, (d) => ({ ...d, type: idOnly(d.type) })),
  additional_titles: each(metadata.additional_titles, (r) => ({
    ...r,
    type: idOnly(r.type),
    lang: idOnly(r.lang),
  })),
  additional_descriptions: each(metadata.additional_descriptions, (r) => ({
    ...r,
    type: idOnly(r.type),
    lang: idOnly(r.lang),
  })),
  related_identifiers: each(metadata.related_identifiers, (r) => ({
    ...r,
    relation_type: idOnly(r.relation_type),
    resource_type: idOnly(r.resource_type),
  })),
});

/**
 * RJSF formData -> API payload.
 * Mirrors the stock serializer: keeps writable keys only, always sends `pids`,
 * sends vocabulary values as `{id}` and defaults `metadata` / `custom_fields`
 * so backend validation runs.
 */
export const toPayload = (formData = {}, { locale = "en" } = {}) => {
  const picked = {};
  for (const key of WRITABLE_KEYS) {
    if (formData[key] !== undefined) picked[key] = formData[key];
  }
  const pids = picked.pids || {};
  // `custom_fields` expanded vocabularies -> {id}; metadata is sent as edited.
  if (picked.custom_fields) picked.custom_fields = stripExpandedVocab(picked.custom_fields);
  if (picked.metadata) picked.metadata = metadataPayload(picked.metadata, locale);
  const payload = pruneEmpty(picked) || {};
  return { metadata: {}, custom_fields: {}, ...payload, pids };
};

const ensurePath = (target, path) => {
  let node = target;
  for (const key of path) {
    if (!isPlainObject(node[key])) node[key] = {};
    node = node[key];
  }
  return node;
};

// Backend paths look like "metadata.creators.0.person_or_org.name" or
// "custom_fields.cern:experiments". Only "." separates segments (a colon is
// part of a custom field name).
export const splitFieldPath = (field) => field.split(".");

/**
 * Backend errors [{field, messages, severity?, description?}] ->
 *   { extraErrors, issues }
 * `extraErrors` is the RJSF `{a: {b: {__errors: [..]}}}` tree (errors only;
 * warnings/info are not blocking so they are returned in `issues` instead).
 * `issues` is a flat list used by the feedback box and per-section counters.
 */
export const parseErrors = (errors = []) => {
  const extraErrors = {};
  const issues = [];
  for (const { field, messages = [], severity, description } of errors) {
    if (!field) continue;
    const level = severity || "error";
    issues.push({ field, messages, severity: level, description });
    if (level !== "error") continue;
    const path = splitFieldPath(field);
    const parent = ensurePath(extraErrors, path.slice(0, -1));
    const last = path[path.length - 1];
    const leaf = isPlainObject(parent[last]) ? parent[last] : {};
    leaf.__errors = [...(leaf.__errors || []), ...messages];
    parent[last] = leaf;
  }
  return { extraErrors, issues };
};

export const hasBlockingErrors = (issues = []) =>
  issues.some((i) => i.severity === "error");

/** Number of issues whose field path starts with any of the given prefixes. */
export const countIssues = (issues, paths) =>
  issues.filter((i) => paths.some((p) => i.field === p || i.field.startsWith(`${p}.`))).length;
