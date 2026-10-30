// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { createContext, useContext, useState } from "react";
import PropTypes from "prop-types";
import { Button, Icon, Message } from "semantic-ui-react";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { describeSuggestion, suggest } from "../ai";
import { setIn } from "../slices";
import { useDeposit } from "../state";

const SuggestionContext = createContext(null);

/**
 * The preview of the suggestion (accept / dismiss). Rendered right after the
 * field by default; a field that wants it elsewhere (e.g. between a list and its
 * "Add" buttons) sets `aiSuggest.inline` and renders this itself.
 */
export const AISuggestionPreview = () => {
  const ctx = useContext(SuggestionContext);
  if (!ctx) return null;
  const { state, accept, dismiss } = ctx;
  if (state.status === "ready") {
    return (
      <Message info size="small">
        <Message.Header>{i18next.t("AI suggestion")}</Message.Header>
        <p>{describeSuggestion(state.value)}</p>
        <Button type="button" size="mini" primary onClick={accept} content={i18next.t("Use suggestion")} />
        <Button type="button" size="mini" basic onClick={dismiss} content={i18next.t("Dismiss")} />
      </Message>
    );
  }
  if (state.status === "failed") {
    return (
      <Message negative size="small" onDismiss={dismiss}>
        {i18next.t("Could not get a suggestion.")}
      </Message>
    );
  }
  return null;
};

/**
 * Adds a "Suggest with AI" button to a field. Enabled per field in the uiSchema:
 *   "ui:options": { aiSuggest: { kind: "title", path: "metadata.title", inline?: true } }
 * Accepting writes the suggestion to `path` of the form data. The suggestions
 * come from the mocked service in ../ai.js. It renders inside the field's
 * `Form.Field` (which must be `position: relative`), so the markup around the
 * field, and the help text after it, stay as they are.
 */
export const AIEnhancedFieldTemplate = ({ kind, path, inline, children }) => {
  const { formData, setFormData } = useDeposit();
  const [state, setState] = useState({ status: "idle", value: undefined });

  const dismiss = () => setState({ status: "idle" });
  const ask = async () => {
    setState({ status: "loading" });
    try {
      setState({ status: "ready", value: await suggest(kind, formData) });
    } catch (error) {
      setState({ status: "failed" });
    }
  };
  const accept = () => {
    setFormData((current) => setIn(current, path, state.value));
    dismiss();
  };

  return (
    <SuggestionContext.Provider value={{ state, accept, dismiss }}>
      <Button
        type="button"
        size="mini"
        basic
        compact
        icon
        labelPosition="left"
        loading={state.status === "loading"}
        disabled={state.status === "loading"}
        onClick={ask}
        style={{ position: "absolute", top: 0, right: 0, zIndex: 1, margin: 0 }}
      >
        <Icon name="magic" />
        {i18next.t("Suggest with AI")}
      </Button>
      {children}
      {!inline && <AISuggestionPreview />}
    </SuggestionContext.Provider>
  );
};

AIEnhancedFieldTemplate.propTypes = {
  kind: PropTypes.string.isRequired,
  path: PropTypes.string.isRequired,
  inline: PropTypes.bool,
  children: PropTypes.node,
};
