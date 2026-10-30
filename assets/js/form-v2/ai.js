// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// MOCK of the AI suggestion backend (which does not exist yet). The contract the
// real endpoint should follow: `suggest(kind, formData) -> Promise<value>`, where
// `value` has the same shape as the field's value in the form data.

const DELAY_MS = 900;

const text = (formData) =>
  [formData?.metadata?.title, formData?.metadata?.description]
    .filter(Boolean)
    .join(" ")
    .replace(/<[^>]+>/g, " ");

const SUGGESTERS = {
  title: (formData) => {
    const current = formData?.metadata?.title;
    return current
      ? `${current.replace(/\s+/g, " ").trim()}: measurement and analysis`
      : "Search for new physics in proton-proton collisions at 13 TeV";
  },
  creators: () => [
    {
      person_or_org: {
        type: "personal",
        given_name: "Ada",
        family_name: "Lovelace",
        name: "Lovelace, Ada",
      },
      affiliations: [{ name: "CERN" }],
    },
  ],
  publication_date: () => new Date().toISOString().slice(0, 10),
  description: (formData) => {
    const title = formData?.metadata?.title || "this work";
    return `<p>This record presents ${title}. It describes the data, the methodology and the main results, and is intended to be reusable by other researchers.</p>`;
  },
  experiments: (formData) => {
    const haystack = text(formData).toLowerCase();
    const known = ["ATLAS", "CMS", "ALICE", "LHCb"];
    const found = known.filter((name) => haystack.includes(name.toLowerCase()));
    return (found.length ? found : ["ATLAS"]).map((id) => ({ id, title_l10n: { en: id } }));
  },
};

export const suggest = (kind, formData) =>
  new Promise((resolve, reject) => {
    const fn = SUGGESTERS[kind];
    setTimeout(() => (fn ? resolve(fn(formData)) : reject(new Error(`No suggester: ${kind}`))), DELAY_MS);
  });

/** Short human preview of a suggested value. */
export const describeSuggestion = (value) => {
  if (typeof value === "string") return value.replace(/<[^>]+>/g, "");
  if (Array.isArray(value)) {
    return value
      .map((v) => v.person_or_org?.name || v.title_l10n?.en || v.id || JSON.stringify(v))
      .join("; ");
  }
  return JSON.stringify(value);
};
