// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { createContext, useContext, useEffect, useMemo, useRef } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Message } from "semantic-ui-react";
import validator from "@rjsf/validator-ajv8";
import {
  RULES,
  activeRules,
  applyLayout,
  markRequired,
  missingRequired,
  opensFor,
  prefillsFor,
} from "./rules";
import { SCHEMA_RULES } from "./rules.schema";
import { fieldAnchor, jumpTo, openSection } from "../SectionMenu";
import { setIn } from "../slices";
import { useDeposit } from "../state";

/** `{ enabled, missing, sections }` of the conditional demo (`?form=conditional`). */
export const ConditionalContext = createContext(null);

const NONE = [];

// `if` of the data rules (SCHEMA_RULES) is checked with RJSF's own validator.
const isValid = (schema, data) => validator.isValid(schema, data, {});

/**
 * Applies the rules of conditional.js to the model: reorders the sections,
 * marks mandatory fields, and, when a rule starts to apply, prefills empty
 * fields and opens the sections it names. Returns the model to render with.
 */
export const useConditional = (model, enabled) => {
  // `enabled`: false | true (RULES, JS functions) | "schema" (SCHEMA_RULES, JSON data)
  const rules = enabled === "schema" ? SCHEMA_RULES : RULES;
  const { formData, setFormData, editor, record } = useDeposit();
  const community = editor.selectedCommunity;

  const current = enabled ? activeRules({ formData, community }, rules, isValid) : NONE;
  const key = current.map((r) => r.id).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const active = useMemo(() => current, [key]);

  const sections = useMemo(() => applyLayout(model.sections, active), [model, active]);
  const marked = useMemo(() => markRequired(model, active), [model, active]);
  const result = useMemo(() => ({ ...marked, sections }), [marked, sections]);
  const missing = enabled ? missingRequired(formData, active, (s) => i18next.t(s)) : NONE;

  // Rules act when they *start* to apply. On load only a new draft is prefilled:
  // an existing record is never changed behind the user's back.
  const seen = useRef(null);
  useEffect(() => {
    if (!enabled) return;
    const first = seen.current === null;
    const fresh = active.filter((r) => (first ? !record.id : !seen.current.has(r.id)));
    seen.current = new Set(active.map((r) => r.id));
    if (!fresh.length) return;
    setFormData((data) =>
      prefillsFor(fresh, data).reduce((next, { path, value }) => setIn(next, path, value), data)
    );
    const paths = opensFor(fresh);
    // Wait for the sections to be (re)ordered before asking them to open.
    setTimeout(
      () =>
        paths.forEach((p) => {
          const section = sections.find((s) => s.paths.includes(p));
          if (section) openSection(section.id);
        }),
      60
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const value = useMemo(() => ({ enabled, missing, sections }), [enabled, missing, sections]);
  return { model: result, value };
};

/** Lists the mandatory fields that are still empty, each a link to its field. */
export const ConditionalNotice = () => {
  const ctx = useContext(ConditionalContext);
  if (!ctx?.missing?.length) return null;
  const goto = ({ path, sub }) => {
    const section = ctx.sections.find((s) => s.paths.includes(path));
    jumpTo(section?.id, sub ? undefined : fieldAnchor(path));
  };
  return (
    <Message warning>
      <Message.Header>{i18next.t("Required for this resource type")}</Message.Header>
      <Message.List>
        {ctx.missing.map((m) => (
          <Message.Item key={`${m.path}.${m.sub || ""}`}>
            <a style={{ cursor: "pointer" }} onClick={() => goto(m)}>
              {m.label}
            </a>
          </Message.Item>
        ))}
      </Message.List>
    </Message>
  );
};

ConditionalNotice.propTypes = {};
