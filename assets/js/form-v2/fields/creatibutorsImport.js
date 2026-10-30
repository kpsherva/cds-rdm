// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// Parses a file of authors/contributors into API-shaped entries. Pure (no
// React) so it can be unit tested.
//
// CSV: header row with any of `family_name`, `given_name`, `name`, `orcid`,
// `affiliation` (several separated by `;`), `role` (contributors), `type`
// ("personal" | "organizational"). Rows without given/family name are
// organisations. JSON: an array of entries already in the API shape.

const ORCID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

/** Minimal RFC 4180 reader: quoted cells, escaped quotes, CRLF. */
export const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^﻿/, "");
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && input[i + 1] === "\n") i += 1;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
};

const fromRecord = (rec, { isCreator }) => {
  const get = (key) => (rec[key] || "").trim();
  const given = get("given_name");
  const family = get("family_name");
  const orcid = get("orcid");
  const isPerson = get("type") ? get("type") === "personal" : !!(given || family);
  const personOrOrg = isPerson
    ? {
        type: "personal",
        given_name: given,
        family_name: family,
        name: [family, given].filter(Boolean).join(", "),
      }
    : { type: "organizational", name: get("name") || family || given };
  if (!personOrOrg.name) return null;
  if (orcid) {
    if (!ORCID.test(orcid)) throw new Error(`Invalid ORCID: ${orcid}`);
    personOrOrg.identifiers = [{ scheme: "orcid", identifier: orcid }];
  }
  const affiliations = get("affiliation")
    .split(";")
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({ name }));
  return {
    person_or_org: personOrOrg,
    ...(affiliations.length && { affiliations }),
    ...(!isCreator && get("role") && { role: { id: get("role") } }),
  };
};

/** Resolves to the entries of `text`; throws an Error with a readable message. */
export const parseCreatibutors = (text, { fileName = "", isCreator = true } = {}) => {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("The file is empty.");
  if (fileName.toLowerCase().endsWith(".json") || trimmed.startsWith("[")) {
    let data;
    try {
      data = JSON.parse(trimmed);
    } catch (e) {
      throw new Error("The file is not valid JSON.");
    }
    if (!Array.isArray(data) || data.some((d) => !d?.person_or_org?.name && !d?.person_or_org?.family_name)) {
      throw new Error("Expected a list of entries with a person_or_org.");
    }
    return data;
  }
  const [header, ...rows] = parseCsv(trimmed);
  const keys = header.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  if (!keys.some((k) => ["family_name", "given_name", "name"].includes(k))) {
    throw new Error("The first row must name the columns, e.g. family_name,given_name,orcid,affiliation.");
  }
  const entries = rows.map((cells, i) => {
    try {
      return fromRecord(Object.fromEntries(keys.map((k, c) => [k, cells[c] || ""])), { isCreator });
    } catch (e) {
      throw new Error(`Row ${i + 2}: ${e.message}`);
    }
  });
  const found = entries.filter(Boolean);
  if (!found.length) throw new Error("No entries found in the file.");
  return found;
};
