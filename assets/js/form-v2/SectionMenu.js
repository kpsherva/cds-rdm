// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Icon, Label } from "semantic-ui-react";
import { countIssues } from "./serialization";
import { useDeposit } from "./state";

export const OPEN_SECTION_EVENT = "form-v2:open-section";
export const FILES_SECTION_ID = "files-upload-section";

// The id RJSF gives the field at `path` ("root_" + path with "." -> "_"), which
// the FieldTemplate also puts on the field's wrapper as `field-<id>`.
export const fieldAnchor = (path) => `field-root_${path.replace(/\./g, "_")}`;

export const labelAt = (schema, path) => {
  const node = path
    .split(".")
    .reduce((n, key) => n?.properties?.[key], schema);
  return node?.title;
};

/** Asks the section `id` to expand (see `useOpenOnRequest`). */
export const openSection = (id) =>
  window.dispatchEvent(new CustomEvent(OPEN_SECTION_EVENT, { detail: id }));

/** Calls `onOpen` whenever `openSection(id)` is requested. */
export const useOpenOnRequest = (id, onOpen) => {
  const latest = useRef(onOpen);
  latest.current = onOpen;
  useEffect(() => {
    const handle = (event) => event.detail === id && latest.current();
    window.addEventListener(OPEN_SECTION_EVENT, handle);
    return () => window.removeEventListener(OPEN_SECTION_EVENT, handle);
  }, [id]);
};

/** Sections open themselves, then we scroll. */
export const jumpTo = (sectionId, anchor) => {
  openSection(sectionId);
  // Wait for the section to expand before measuring.
  setTimeout(() => {
    const target =
      (anchor && document.getElementById(anchor)) || document.getElementById(sectionId);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 60);
};

/** The section currently under the top of the viewport. */
const useActiveSection = (ids) => {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const onScroll = () => {
      let current = ids[0];
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 120) current = id;
      });
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [ids]);
  return active;
};

const itemStyle = (active) => ({
  display: "flex",
  alignItems: "center",
  padding: "0.4em 0.75em",
  cursor: "pointer",
  borderLeft: `3px solid ${active ? "#2185d0" : "transparent"}`,
  fontWeight: active ? 700 : 400,
  color: active ? "#2185d0" : "inherit",
});

/**
 * Left-hand navigation: one entry per section (with its issue count) and,
 * under the current one, an entry per field to jump to.
 */
export const SectionMenu = ({ model, includeFiles = true, before = [], after = [] }) => {
  const { issues } = useDeposit();
  const entries = useMemo(
    () => [
      ...before.map((e) => ({ fields: [], paths: [], ...e })),
      ...(includeFiles
        ? [{ id: FILES_SECTION_ID, label: i18next.t("Files"), fields: [], paths: ["files"] }]
        : []),
      ...after.map((e) => ({ fields: [], paths: [], ...e })),
      ...model.sections.map((section) => ({
        id: section.id,
        label: section.label,
        paths: section.paths,
        fields: section.paths
          .map((path) => ({ path, label: labelAt(model.schema, path) }))
          .filter((f) => f.label),
      })),
    ],
    [model, includeFiles, before, after]
  );
  // Entries with `track: false` live outside the scrolling column (e.g. in a
  // sticky side panel), so they never become the "current" section.
  const ids = useMemo(() => entries.filter((e) => e.track !== false).map((e) => e.id), [entries]);
  const active = useActiveSection(ids);

  return (
    <nav aria-label={i18next.t("Form sections")} style={{ fontSize: "0.95em" }}>
      {entries.map((entry) => {
        const count = countIssues(
          issues.filter((i) => i.severity === "error"),
          entry.paths
        );
        const isActive = entry.id === active;
        return (
          <div key={entry.id}>
            <div
              role="link"
              tabIndex={0}
              style={itemStyle(isActive)}
              onClick={() => jumpTo(entry.id)}
              onKeyDown={(e) => e.key === "Enter" && jumpTo(entry.id)}
            >
              <span style={{ flex: 1 }}>{entry.label}</span>
              {count > 0 && (
                <Label circular size="tiny" color="red">
                  {count}
                </Label>
              )}
            </div>
            {isActive &&
              entry.fields.map((field) => (
                <div
                  key={field.path}
                  role="link"
                  tabIndex={0}
                  style={{ ...itemStyle(false), paddingLeft: "1.75em", fontSize: "0.92em" }}
                  onClick={() => jumpTo(entry.id, fieldAnchor(field.path))}
                  onKeyDown={(e) =>
                    e.key === "Enter" && jumpTo(entry.id, fieldAnchor(field.path))
                  }
                >
                  <Icon name="angle right" size="small" />
                  {field.label}
                </div>
              ))}
          </div>
        );
      })}
    </nav>
  );
};

SectionMenu.propTypes = {
  model: PropTypes.object.isRequired,
  includeFiles: PropTypes.bool,
  // Extra entries `{ id, label, paths?, track? }` before the files / after them.
  before: PropTypes.array,
  after: PropTypes.array,
};
