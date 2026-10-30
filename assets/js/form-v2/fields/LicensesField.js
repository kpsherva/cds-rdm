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
import { Button, Input, List, Menu, Modal } from "semantic-ui-react";
import { pruneEmpty } from "../serialization";
import { useDeposit } from "../state";
import { fields } from "../theme/fields";
import { templates } from "../theme/templates";
import { widgets } from "../theme/widgets";
import { l10n, useRemoteSearch } from "./helpers";
import { ModalArrayField } from "./ModalArrayField";
import { SearchResults } from "./SearchResults";

const PAGE_SIZE = 10;

// `tags` filter values of the licenses vocabulary, as in the stock modal.
const TABS = [
  { key: "recommended", label: () => i18next.t("Recommended") },
  { key: "all", label: () => i18next.t("All") },
  { key: "data", label: () => i18next.t("Data") },
  { key: "software", label: () => i18next.t("Software") },
];

function StandardLicenseEditor({ onSubmit, onCancel, locale }) {
  const [tab, setTab] = useState("recommended");
  const [query, setQuery] = useState("");
  const [size, setSize] = useState(PAGE_SIZE);
  const { hits, total, loading, searched, search } = useRemoteSearch(
    "/api/vocabularies/licenses"
  );

  useEffect(() => {
    search(query, { size, ...(tab !== "all" && { tags: tab }) });
  }, [query, tab, size, search]);

  const select = (hit) =>
    onSubmit(
      pruneEmpty({
        id: hit.id,
        // Display data only; the payload carries just the id.
        title: l10n(hit.title, locale) || hit.title_l10n,
        description: l10n(hit.description, locale) || hit.description_l10n,
        link: hit.props?.url,
      })
    );

  return (
    <>
      <Modal.Content>
        <Input
          fluid
          icon="search"
          autoFocus
          placeholder={i18next.t("Search for licenses")}
          value={query}
          onChange={(e, { value }) => {
            setQuery(value);
            setSize(PAGE_SIZE);
          }}
        />
        <Menu secondary pointing className="mt-10">
          {TABS.map(({ key, label }) => (
            <Menu.Item
              key={key}
              active={tab === key}
              onClick={() => {
                setTab(key);
                setSize(PAGE_SIZE);
              }}
              content={label()}
            />
          ))}
        </Menu>
        <SearchResults
          searched={searched}
          loading={loading}
          count={hits.length}
          emptyMessage={i18next.t("No licenses found. You can add a custom license instead.")}
        >
          <List divided relaxed>
            {hits.map((hit) => (
              <List.Item key={hit.id}>
                <List.Content floated="right">
                  <Button type="button" size="tiny" primary onClick={() => select(hit)}>
                    {i18next.t("Select")}
                  </Button>
                </List.Content>
                <List.Content>
                  <List.Header>{l10n(hit.title, locale) || hit.title_l10n}</List.Header>
                  <List.Description>
                    {l10n(hit.description, locale) || hit.description_l10n}{" "}
                    {hit.props?.url && (
                      <a href={hit.props.url} target="_blank" rel="noopener noreferrer">
                        {i18next.t("Read more")}
                      </a>
                    )}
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
      </Modal.Actions>
    </>
  );
}

StandardLicenseEditor.propTypes = {
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  locale: PropTypes.string.isRequired,
};

const customSchema = () => ({
  type: "object",
  title: "",
  properties: {
    title: { type: "string", title: i18next.t("Title") },
    description: { type: "string", title: i18next.t("Description") },
    link: { type: "string", title: i18next.t("Link") },
  },
});

const customUiSchema = {
  title: { "ui:options": { required: true } },
  description: { "ui:widget": "textarea", "ui:options": { rows: 3 } },
  link: { "ui:placeholder": "https://" },
};

function CustomLicenseEditor({ initialValue, isEdit, onSubmit, onCancel, locale }) {
  const [draft, setDraft] = useState({
    title: l10n(initialValue?.title, locale),
    description: l10n(initialValue?.description, locale),
    link: initialValue?.link,
  });
  const [errors, setErrors] = useState({});
  const schema = useMemo(customSchema, []);

  const submit = () => {
    const found = {};
    if (!draft.title) found.title = { __errors: [i18next.t("Title is a required field.")] };
    if (draft.link && !/^https?:\/\/\S+$/.test(draft.link)) {
      found.link = { __errors: [i18next.t("Link must be a valid URL")] };
    }
    setErrors(found);
    if (!Object.keys(found).length) onSubmit(pruneEmpty(draft));
  };

  return (
    <>
      <Modal.Content>
        <Form
          tagName="div"
          className="ui form"
          schema={schema}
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
          content={isEdit ? i18next.t("Save") : i18next.t("Add custom license")}
        />
      </Modal.Actions>
    </>
  );
}

CustomLicenseEditor.propTypes = {
  initialValue: PropTypes.object,
  isEdit: PropTypes.bool,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  locale: PropTypes.string.isRequired,
};

function LicenseEditor({ mode, isEdit, initialValue, onSubmit, onCancel }) {
  const { config } = useDeposit();
  const locale = config?.current_locale || "en";
  // Editing a vocabulary license re-opens the search, a custom one its form.
  const custom = isEdit ? !initialValue?.id : mode === "custom";
  const Editor = custom ? CustomLicenseEditor : StandardLicenseEditor;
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

LicenseEditor.propTypes = {
  mode: PropTypes.string,
  isEdit: PropTypes.bool,
  initialValue: PropTypes.object,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export const LicensesField = (props) => {
  const { config } = useDeposit();
  const locale = config?.current_locale || "en";

  const renderItem = (right) => {
    const link = right.link || right.props?.url;
    return {
      icon: right.id ? "certificate" : "pencil",
      header: l10n(right.title, locale) || right.id,
      description: (
        <>
          {l10n(right.description, locale)}{" "}
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer">
              {i18next.t("Read more")}
            </a>
          )}
        </>
      ),
    };
  };

  return (
    <ModalArrayField
      {...props}
      renderItem={renderItem}
      Editor={LicenseEditor}
      addButtons={[
        { key: "standard", icon: "add", mode: "standard", label: i18next.t("Add standard") },
        { key: "custom", icon: "add", mode: "custom", label: i18next.t("Add custom") },
      ]}
      modalTitle={(mode, isEdit) =>
        isEdit
          ? i18next.t("Edit license")
          : mode === "custom"
          ? i18next.t("Add custom license")
          : i18next.t("Add standard license")
      }
    />
  );
};
