// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// A section renders a *slice* of the global schema/formData: the fields listed
// in its `paths` (e.g. "metadata.title", "custom_fields.cern:programmes").
// Segments are split on "." only; ":" belongs to custom field names.

const split = (path) => path.split(".");
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const getIn = (obj, path) => split(path).reduce((o, k) => (o == null ? o : o[k]), obj);

const setIn = (obj, path, value) => {
  const keys = split(path);
  const root = { ...obj };
  let node = root;
  keys.slice(0, -1).forEach((k) => {
    node[k] = isObject(node[k]) ? { ...node[k] } : {};
    node = node[k];
  });
  const last = keys[keys.length - 1];
  if (value === undefined) delete node[last];
  else node[last] = value;
  return root;
};

const deleteEmptyParents = (obj, path) => {
  const keys = split(path).slice(0, -1);
  for (let i = keys.length; i > 0; i--) {
    const parentPath = keys.slice(0, i).join(".");
    const parent = getIn(obj, parentPath);
    if (isObject(parent) && Object.keys(parent).length === 0) {
      obj = setIn(obj, parentPath, undefined);
    } else break;
  }
  return obj;
};

/** Sub-schema with only the given field paths, same nesting as the record. */
export const pickSchema = (schema, paths) => {
  // `title: ""` stops RJSF from labelling pure containers with their key name.
  const out = { type: "object", title: "", properties: {} };
  for (const path of paths) {
    const keys = split(path);
    let src = schema;
    let dst = out;
    keys.forEach((k, i) => {
      src = src.properties[k];
      if (i === keys.length - 1) {
        dst.properties[k] = src;
      } else {
        dst.properties[k] = dst.properties[k] || {
          type: "object",
          title: "",
          properties: {},
        };
        dst = dst.properties[k];
      }
    });
  }
  return out;
};

/**
 * Nested uiSchema from the flat `path -> ui` map. `containerUi` adds options
 * to container objects of the slice, e.g. `{custom_fields: {"ui:grid": [...]}}`.
 */
export const pickUiSchema = (flatUi, paths, containerUi = {}) => {
  let out = {};
  for (const path of paths) {
    if (flatUi[path]) out = setIn(out, path, flatUi[path]);
  }
  for (const [key, ui] of Object.entries(containerUi)) {
    out = { ...out, [key]: { ...out[key], ...ui } };
  }
  return out;
};

/** The part of formData the section renders. Stable identity per leaf value. */
export const pickData = (formData, paths) => {
  let out = {};
  for (const path of paths) {
    const value = getIn(formData, path);
    if (value !== undefined) out = setIn(out, path, value);
  }
  return out;
};

/** Writes a section's edited slice back into the full formData (immutably). */
export const mergeSlice = (formData, paths, sliceData) => {
  let next = formData;
  for (const path of paths) {
    const value = getIn(sliceData, path);
    if (getIn(next, path) === value) continue;
    next = setIn(next, path, value);
    if (value === undefined) next = deleteEmptyParents(next, path);
  }
  return next;
};

export { getIn, setIn };
