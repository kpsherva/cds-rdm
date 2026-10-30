// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// Pure helpers of the two-step form (no React, unit tested).
//   Step 1: the essentials: DOI, resource type, title, publication date,
//           creators, license (+ files, restrictions and community, which are
//           not schema sections).
//   Step 2: all the other metadata.

export const ESSENTIAL_PATHS = [
  "metadata.resource_type",
  "metadata.title",
  "metadata.publication_date",
  "metadata.creators",
  "metadata.rights",
];

export const isEssential = (path) => path.startsWith("pids.") || ESSENTIAL_PATHS.includes(path);

/** Splits the sections of the model into the sections of step 1 and of step 2. */
export const splitSections = (sections, { restLabel = "More basic information" } = {}) => {
  const basic = sections.find((s) => s.id === "basic-information-section");
  const others = sections.filter((s) => s !== basic);
  if (!basic) return [[], others];
  const essential = {
    ...basic,
    id: "essentials-section",
    paths: basic.paths.filter(isEssential),
  };
  const restPaths = basic.paths.filter((p) => !isEssential(p));
  const rest = restPaths.length
    ? [{ ...basic, id: "basic-information-more-section", label: restLabel, paths: restPaths, open: true }]
    : [];
  return [[essential], [...rest, ...others]];
};

const filled = (value) =>
  Array.isArray(value) ? value.length > 0 : typeof value === "string" ? value.trim() !== "" : value != null;

// What step 1 needs before the user can go on. The backend only validates on
// save, so this is what makes "Next" wait.
const REQUIRED = [
  { path: "metadata.resource_type", label: "Resource type", get: (d) => d.metadata?.resource_type?.id },
  { path: "metadata.title", label: "Title", get: (d) => d.metadata?.title },
  { path: "metadata.publication_date", label: "Publication date", get: (d) => d.metadata?.publication_date },
  { path: "metadata.creators", label: "Authors/Creators", get: (d) => d.metadata?.creators },
];

/** The required fields of step 1 that are still empty: `[{ path, label }]`. */
export const missingEssentials = (formData = {}, t = (s) => s) =>
  REQUIRED.filter(({ get }) => !filled(get(formData))).map(({ path, label }) => ({
    path,
    label: t(label),
  }));

/** The step (index) that holds `field` (a dotted path of the form data). */
export const stepOfField = (field, steps) => {
  const index = steps.findIndex((step) =>
    step.paths.some((p) => field === p || field.startsWith(`${p}.`))
  );
  return index < 0 ? 0 : index;
};

const holds = (paths, field) => paths.some((p) => field === p || field.startsWith(`${p}.`));

/**
 * Where a form field (dotted path of the form data, e.g. an error's `field`)
 * lives: `{ step, sectionId, anchorPath }`. `steps` is null in the one-page form,
 * where `sections` is the whole list. `sectionId` is null for fields outside
 * the sections (files, access); `anchorPath` is the first two segments of the
 * field (`metadata.creators.0.name` -> `metadata.creators`), the path whose
 * wrapper carries the anchor.
 */
export const locate = (field, steps, sections) => {
  const all = steps ? steps.flatMap((s) => s.sections) : sections;
  const section = all.find((s) => holds(s.paths, field));
  return {
    step: steps ? stepOfField(field, steps) : 0,
    sectionId: section ? section.id : null,
    anchorPath: section ? field.split(".").slice(0, 2).join(".") : null,
  };
};
