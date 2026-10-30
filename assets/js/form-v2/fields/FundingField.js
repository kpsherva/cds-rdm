// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import Form from "@rjsf/core";
import validator from "@rjsf/validator-ajv8";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Button, Dropdown, Header, Input, Label, List, Modal } from "semantic-ui-react";
import { pruneEmpty } from "../serialization";
import { useDeposit } from "../state";
import { fields } from "../theme/fields";
import { templates } from "../theme/templates";
import { widgets } from "../theme/widgets";
import { l10n, useRemoteSearch } from "./helpers";
import { ModalArrayField } from "./ModalArrayField";
import { SearchResults } from "./SearchResults";

const PAGE_SIZE = 10;

const funderOption = (f) => ({
  key: f.id,
  value: f.id,
  text: f.name || f.title?.en || f.id,
  description: f.country_name || f.country,
});

/** Funder picker over `/api/funders`; value is `{id, name}`. */
const FunderSelect = ({ value, onChange, error, clearable }) => {
  const { hits, loading, search } = useRemoteSearch("/api/funders", { size: 20 });
  useEffect(() => search(""), [search]);

  const options = useMemo(() => {
    const byId = new Map();
    if (value?.id) byId.set(value.id, funderOption(value));
    hits.forEach((h) => byId.set(h.id, funderOption(h)));
    return [...byId.values()];
  }, [value, hits]);

  return (
    <div className={`field ${error ? "error" : ""}`}>
      <Dropdown
        fluid
        selection
        search={(list) => list}
        clearable={clearable}
        loading={loading}
        placeholder={i18next.t("Search for a funder by name")}
        options={options}
        value={value?.id || ""}
        onSearchChange={(e, { searchQuery }) => search(searchQuery)}
        onChange={(e, { value: id }) => {
          const hit = hits.find((h) => h.id === id);
          onChange(id ? { id, name: hit?.name || value?.name } : undefined);
        }}
      />
      {error && (
        <Label pointing prompt role="alert">
          {error}
        </Label>
      )}
    </div>
  );
};

FunderSelect.propTypes = {
  value: PropTypes.object,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
  clearable: PropTypes.bool,
};

FunderSelect.defaultProps = { clearable: true };

function StandardFundingEditor({ onSubmit, onCancel, locale }) {
  const [funder, setFunder] = useState();
  const [query, setQuery] = useState("");
  const [size, setSize] = useState(PAGE_SIZE);
  const { hits, total, loading, searched, search } = useRemoteSearch("/api/awards");

  useEffect(() => {
    search(query, { size, ...(funder && { funders: funder.id }) });
  }, [query, funder, size, search]);

  const selectAward = (hit) =>
    onSubmit(
      pruneEmpty({
        funder: { id: hit.funder?.id, name: hit.funder?.name },
        // Display data; the payload carries just the ids.
        award: {
          id: hit.id,
          title: l10n(hit.title, locale),
          number: hit.number,
          acronym: hit.acronym,
        },
      })
    );

  return (
    <>
      <Modal.Content>
        <div className="ui form">
          <Header as="h5">{i18next.t("Funder")}</Header>
          <FunderSelect value={funder} onChange={setFunder} />
          <Header as="h5">{i18next.t("Award/Grant")}</Header>
          <Input
            fluid
            icon="search"
            placeholder={i18next.t("Search for awards/grants")}
            value={query}
            onChange={(e, { value }) => {
              setQuery(value);
              setSize(PAGE_SIZE);
            }}
          />
        </div>
        <SearchResults
          searched={searched}
          loading={loading}
          count={hits.length}
          emptyMessage={i18next.t("No awards found. You can add a custom award instead.")}
        >
          <List divided relaxed>
            {hits.map((hit) => (
              <List.Item key={hit.id}>
                <List.Content floated="right">
                  <Button type="button" size="tiny" primary onClick={() => selectAward(hit)}>
                    {i18next.t("Select")}
                  </Button>
                </List.Content>
                <List.Content>
                  <List.Header>
                    {hit.acronym ? `${hit.acronym} — ` : ""}
                    {l10n(hit.title, locale)}
                  </List.Header>
                  <List.Description>
                    {[hit.funder?.name, hit.number].filter(Boolean).join(" · ")}
                  </List.Description>
                </List.Content>
              </List.Item>
            ))}
          </List>
        </SearchResults>
        {hits.length < total && (
          <Button
            type="button"
            fluid
            basic
            loading={loading}
            onClick={() => setSize(size + PAGE_SIZE)}
            content={i18next.t("Show more")}
          />
        )}
      </Modal.Content>
      <Modal.Actions>
        <Button type="button" onClick={onCancel} content={i18next.t("Cancel")} />
        <Button
          type="button"
          primary
          disabled={!funder}
          onClick={() => onSubmit({ funder })}
          content={i18next.t("Add funder only")}
        />
      </Modal.Actions>
    </>
  );
}

StandardFundingEditor.propTypes = {
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  locale: PropTypes.string.isRequired,
};

const customSchema = {
  type: "object",
  title: "",
  properties: {
    number: { type: "string", title: i18next.t("Number") },
    title: { type: "string", title: i18next.t("Title") },
    url: { type: "string", title: i18next.t("URL") },
  },
};

const customUiSchema = {
  "ui:grid": [
    { field: "number", width: 6 },
    { field: "title", width: 10 },
    { field: "url", width: 16 },
  ],
  number: { "ui:options": { required: true } },
  title: { "ui:options": { required: true } },
  url: { "ui:placeholder": "https://" },
};

function CustomFundingEditor({ initialValue, isEdit, onSubmit, onCancel, locale }) {
  const initialAward = initialValue?.award || {};
  const [funder, setFunder] = useState(initialValue?.funder);
  const [draft, setDraft] = useState({
    number: initialAward.number,
    title: l10n(initialAward.title, locale),
    url:
      initialAward.url ||
      (initialAward.identifiers || []).find((i) => i.scheme === "url")?.identifier,
  });
  const [errors, setErrors] = useState({});
  const [funderError, setFunderError] = useState();

  const submit = () => {
    const required = i18next.t("This field is required.");
    const found = {};
    if (!draft.number) found.number = { __errors: [required] };
    if (!draft.title) found.title = { __errors: [required] };
    setErrors(found);
    setFunderError(funder ? undefined : i18next.t("Funder is a required field."));
    if (!funder || Object.keys(found).length) return;
    onSubmit(
      pruneEmpty({
        funder: { id: funder.id, name: funder.name },
        award: {
          number: draft.number,
          title: draft.title,
          // API shape: the url is an identifier of scheme "url".
          identifiers: draft.url ? [{ scheme: "url", identifier: draft.url }] : undefined,
        },
      })
    );
  };

  return (
    <>
      <Modal.Content>
        <div className="ui form">
          <Header as="h5">{i18next.t("Funder")}</Header>
          <FunderSelect value={funder} onChange={setFunder} error={funderError} />
        </div>
        <Form
          tagName="div"
          className="ui form"
          schema={customSchema}
          uiSchema={customUiSchema}
          validator={validator}
          formData={draft}
          extraErrors={errors}
          noValidate
          showErrorList={false}
          experimental_defaultFormStateBehavior={{ emptyObjectFields: "skipDefaults" }}
          onChange={({ formData }) => setDraft(formData || {})}
          {...{ widgets, templates, fields }}
        />
      </Modal.Content>
      <Modal.Actions>
        <Button type="button" onClick={onCancel} content={i18next.t("Cancel")} />
        <Button
          type="button"
          primary
          onClick={submit}
          content={isEdit ? i18next.t("Save") : i18next.t("Add custom award")}
        />
      </Modal.Actions>
    </>
  );
}

CustomFundingEditor.propTypes = {
  initialValue: PropTypes.object,
  isEdit: PropTypes.bool,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  locale: PropTypes.string.isRequired,
};

function FundingEditor({ mode, isEdit, initialValue, onSubmit, onCancel }) {
  const { config } = useDeposit();
  const locale = config?.current_locale || "en";
  // A custom award has no id; standard awards and funder-only entries re-open
  // the search.
  const custom = isEdit ? !!initialValue?.award && !initialValue.award.id : mode === "custom";
  const Editor = custom ? CustomFundingEditor : StandardFundingEditor;
  return (
    <Editor
      isEdit={isEdit}
      initialValue={initialValue}
      onSubmit={onSubmit}
      onCancel={onCancel}
      locale={locale}
    />
  );
}

FundingEditor.propTypes = {
  mode: PropTypes.string,
  isEdit: PropTypes.bool,
  initialValue: PropTypes.object,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export const FundingField = (props) => {
  const { config } = useDeposit();
  const locale = config?.current_locale || "en";

  // Same wording as the stock funding item.
  const renderItem = ({ funder, award }) => {
    const funderName = funder?.name || funder?.title?.en || funder?.id || "";
    if (award) {
      const title = l10n(award.title, locale);
      return {
        icon: "money bill alternate outline",
        header: award.acronym ? `${award.acronym} — ${title}` : title || award.number,
        description: funderName,
      };
    }
    return { icon: "money bill alternate outline", header: funderName };
  };

  return (
    <ModalArrayField
      {...props}
      renderItem={renderItem}
      Editor={FundingEditor}
      addButtons={[
        { key: "standard", icon: "add", mode: "standard", label: i18next.t("Add award") },
        { key: "custom", icon: "add", mode: "custom", label: i18next.t("Add custom") },
      ]}
      modalTitle={(mode, isEdit) =>
        isEdit
          ? i18next.t("Edit funding")
          : mode === "custom"
          ? i18next.t("Add custom award")
          : i18next.t("Add standard award/grant")
      }
    />
  );
};
