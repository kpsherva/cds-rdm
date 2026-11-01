// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import Form from "@rjsf/core";
import validator from "@rjsf/validator-ajv8";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { AffiliationsSuggestions } from "react-invenio-forms";
import { Button, Dropdown, Icon, Label, Message, Modal, Radio } from "semantic-ui-react";
import { pruneEmpty } from "../serialization";
import { useDeposit } from "../state";
import { fields as baseFields } from "../theme/fields";
import { templates } from "../theme/templates";
import { widgets } from "../theme/widgets";
import { l10n, makeChange, useRemoteSearch } from "./helpers";
import { parseCreatibutors } from "./creatibutorsImport";
import { ModalArrayField } from "./ModalArrayField";

// Same values the backend uses for `person_or_org.type`.
const TYPE = { PERSON: "personal", ORGANIZATION: "organizational" };
const ORCID = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

// ---------------------------------------------------------------------------
// Fields used inside the modal form
// ---------------------------------------------------------------------------

/** Identifiers as free tags; the backend detects the scheme from the value. */
const IdentifiersField = (props) => {
  const { formData, disabled, readonly } = props;
  const change = makeChange(props);
  const items = Array.isArray(formData) ? formData : [];
  const values = items.map((i) => i.identifier);
  return (
    <Dropdown
      fluid
      selection
      multiple
      search
      allowAdditions
      icon=""
      disabled={disabled || readonly}
      placeholder={i18next.t("e.g. ORCID, ISNI or GND.")}
      noResultsMessage={i18next.t("Type an identifier and press Enter.")}
      options={values.map((v) => ({ key: v, value: v, text: v }))}
      value={values}
      onAddItem={() => {}}
      onChange={(e, { value }) =>
        change(value.map((v) => items.find((i) => i.identifier === v) || { identifier: v }))
      }
    />
  );
};

/** Affiliations: pick from ROR-backed `/api/affiliations` or type free text. */
const AffiliationsField = (props) => {
  const { formData, disabled, readonly } = props;
  const change = makeChange(props);
  const items = Array.isArray(formData) ? formData : [];
  const { hits, loading, search } = useRemoteSearch("/api/affiliations", { size: 20 });
  const keyOf = (a) => a.id || a.name;

  const known = useMemo(() => {
    const byKey = new Map();
    items.forEach((a) => byKey.set(keyOf(a), a));
    hits.forEach((h) =>
      byKey.set(h.id, { id: h.id, name: h.name, ...(h.acronym && { acronym: h.acronym }) })
    );
    return byKey;
  }, [items, hits]);

  const options = [...known.entries()].map(([key, a]) => ({
    key,
    value: key,
    text: a.acronym ? `${a.name} (${a.acronym})` : a.name,
  }));

  return (
    <Dropdown
      fluid
      selection
      multiple
      search={(list) => list}
      allowAdditions
      additionLabel={i18next.t("Use as free text: ")}
      icon=""
      loading={loading}
      disabled={disabled || readonly}
      placeholder={i18next.t("Search or create affiliation...")}
      noResultsMessage={i18next.t("Start typing to search...")}
      options={options}
      value={items.map(keyOf)}
      onSearchChange={(e, { searchQuery }) => search(searchQuery)}
      onAddItem={() => {}}
      onChange={(e, { value }) =>
        change(value.map((key) => known.get(key) || { name: key }))
      }
    />
  );
};

const editorTheme = {
  widgets,
  templates,
  fields: { ...baseFields, identifiersField: IdentifiersField, affiliationsField: AffiliationsField },
};

/** Search of known people (`/api/names`) or organizations (`/api/affiliations`). */
const NamesSearch = ({ isOrganization, onSelect }) => {
  const { hits, loading, search } = useRemoteSearch(
    isOrganization ? "/api/affiliations" : "/api/names",
    { size: 20 }
  );
  // Reuses the stock suggestion rendering, including the CDS override of
  // `ReactInvenioForms.AffiliationsSuggestions.content`.
  const options = useMemo(
    () => AffiliationsSuggestions(hits.map((h) => ({ ...h })), isOrganization),
    [hits, isOrganization]
  );
  const placeholder = isOrganization
    ? i18next.t("Search for an organization by name, identifier, or affiliation...")
    : i18next.t("Search for persons by name, identifier, or affiliation...");
  return (
    <Dropdown
      fluid
      selection
      search={(list) => list}
      clearable
      className="mb-15"
      loading={loading}
      placeholder={placeholder}
      noResultsMessage={i18next.t("No results found.")}
      selectOnBlur={false}
      selectOnNavigation={false}
      options={options}
      value=""
      onSearchChange={(e, { searchQuery }) => search(searchQuery)}
      onChange={(e, { value }) => {
        const hit = options.find((o) => o.value === value)?.extra;
        if (hit) onSelect(hit);
      }}
    />
  );
};

NamesSearch.propTypes = {
  isOrganization: PropTypes.bool.isRequired,
  onSelect: PropTypes.func.isRequired,
};

// ---------------------------------------------------------------------------
// Editor (modal content)
// ---------------------------------------------------------------------------

const buildSchema = (type) => ({
  type: "object",
  title: "",
  properties: {
    person_or_org: {
      type: "object",
      title: "",
      properties:
        type === TYPE.PERSON
          ? {
              family_name: { type: "string", title: i18next.t("Family name") },
              given_name: { type: "string", title: i18next.t("Given names") },
              identifiers: { type: "array", title: i18next.t("Identifiers"), items: { type: "object" } },
            }
          : {
              name: { type: "string", title: i18next.t("Name") },
              identifiers: { type: "array", title: i18next.t("Identifiers"), items: { type: "object" } },
            },
    },
    affiliations: { type: "array", title: i18next.t("Affiliations"), items: { type: "object" } },
    role: { type: "object", title: i18next.t("Role"), properties: { id: { type: "string" } } },
  },
});

const buildUiSchema = (type, isCreator, roleOptions) => ({
  person_or_org: {
    "ui:grid":
      type === TYPE.PERSON
        ? [
            { field: "family_name", width: 8 },
            { field: "given_name", width: 8 },
            { field: "identifiers", width: 16 },
          ]
        : [
            { field: "name", width: 16 },
            { field: "identifiers", width: 16 },
          ],
    family_name: {
      "ui:placeholder": i18next.t("Family name"),
      "ui:options": { required: isCreator },
    },
    given_name: { "ui:placeholder": i18next.t("Given names") },
    name: {
      "ui:placeholder": i18next.t("Organization name"),
      "ui:options": { required: isCreator },
    },
    identifiers: { "ui:field": "identifiersField" },
  },
  affiliations: { "ui:field": "affiliationsField" },
  role: {
    "ui:field": "vocabularyField",
    "ui:options": { options: roleOptions, multiple: false, required: !isCreator },
  },
});

const validate = (draft, type, isCreator) => {
  const required = (message) => ({ __errors: [message] });
  const po = draft.person_or_org || {};
  const errors = {};
  if (isCreator && type === TYPE.PERSON && !po.family_name) {
    errors.person_or_org = { family_name: required(i18next.t("Family name is a required field.")) };
  }
  if (isCreator && type === TYPE.ORGANIZATION && !po.name) {
    errors.person_or_org = { name: required(i18next.t("Name is a required field.")) };
  }
  if (!isCreator && !draft.role?.id) {
    errors.role = required(i18next.t("Role is a required field."));
  }
  return errors;
};

const toDraft = (item) => ({
  person_or_org: { ...item?.person_or_org },
  affiliations: item?.affiliations,
  role: item?.role,
});

function CreatibutorEditor({ kind, roleOptions, isEdit, initialValue, onSubmit, onCancel }) {
  const isCreator = kind === "creators";
  const [type, setType] = useState(initialValue?.person_or_org?.type || TYPE.PERSON);
  const [draft, setDraft] = useState(toDraft(initialValue));
  const [errors, setErrors] = useState({});
  // Identifiers/affiliations are remembered per type, as in the stock modal.
  const memory = useRef({});

  const schema = useMemo(() => buildSchema(type), [type]);
  const uiSchema = useMemo(
    () => buildUiSchema(type, isCreator, roleOptions),
    [type, isCreator, roleOptions]
  );

  const switchType = (next) => {
    memory.current[type] = draft;
    setDraft({ ...(memory.current[next] || {}), role: draft.role });
    setType(next);
    setErrors({});
  };

  const applySuggestion = (hit) => {
    if (type === TYPE.PERSON) {
      setDraft({
        ...draft,
        person_or_org: {
          ...draft.person_or_org,
          family_name: hit.family_name ?? "",
          given_name: hit.given_name ?? "",
          identifiers: hit.identifiers || [],
        },
        affiliations: hit.affiliations || [],
      });
    } else {
      setDraft({
        ...draft,
        person_or_org: {
          ...draft.person_or_org,
          name: hit.name ?? "",
          // "grid" is not an accepted person/org scheme.
          identifiers: (hit.identifiers || []).filter((i) => i.scheme !== "grid"),
        },
        affiliations: [],
      });
    }
  };

  const submit = (keepOpen) => {
    const found = validate(draft, type, isCreator);
    setErrors(found);
    if (Object.keys(found).length) return;
    const po = draft.person_or_org || {};
    const identifiers = (po.identifiers || []).filter((i) => i?.identifier);
    const person_or_org =
      type === TYPE.PERSON
        ? { type, family_name: po.family_name, given_name: po.given_name, identifiers }
        : { type, name: po.name, identifiers };
    onSubmit(
      pruneEmpty({ person_or_org, affiliations: draft.affiliations, role: draft.role }) || {},
      { keepOpen }
    );
  };

  const label = isCreator ? i18next.t("authors list") : i18next.t("contributors list");
  return (
    <>
      <Modal.Content>
        <div className="ui form">
          <div className="inline fields">
            <Radio
              label={i18next.t("Person")}
              checked={type === TYPE.PERSON}
              onChange={() => switchType(TYPE.PERSON)}
              className="mr-15"
            />
            <Radio
              label={i18next.t("Organization")}
              checked={type === TYPE.ORGANIZATION}
              onChange={() => switchType(TYPE.ORGANIZATION)}
            />
          </div>
        </div>
        <NamesSearch isOrganization={type === TYPE.ORGANIZATION} onSelect={applySuggestion} />
        <Form
          tagName="div"
          className="ui form"
          schema={schema}
          uiSchema={uiSchema}
          validator={validator}
          formData={draft}
          extraErrors={errors}
          noValidate
          showErrorList={false}
          experimental_defaultFormStateBehavior={{ emptyObjectFields: "skipDefaults" }}
          onChange={({ formData }) => setDraft(formData || {})}
          {...editorTheme}
        />
      </Modal.Content>
      <Modal.Actions>
        <Button type="button" onClick={onCancel} content={i18next.t("Cancel")} />
        {!isEdit && (
          <Button
            type="button"
            color="green"
            onClick={() => submit(true)}
            content={i18next.t("Save and add another")}
          />
        )}
        <Button
          type="button"
          primary
          onClick={() => submit(false)}
          content={isEdit ? i18next.t("Save") : `${i18next.t("Add to")} ${label}`}
        />
      </Modal.Actions>
    </>
  );
}

CreatibutorEditor.propTypes = {
  kind: PropTypes.oneOf(["creators", "contributors"]).isRequired,
  roleOptions: PropTypes.array.isRequired,
  isEdit: PropTypes.bool,
  initialValue: PropTypes.object,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

// ---------------------------------------------------------------------------
// The field
// ---------------------------------------------------------------------------

const personName = (po = {}) =>
  po.type === TYPE.ORGANIZATION
    ? po.name
    : [po.family_name, po.given_name].filter(Boolean).join(", ") || po.name;

/** "Import from file": appends the entries of a CSV/JSON file to the list. */
const ImportButton = ({ items, commit, isCreator }) => {
  const input = useRef();
  const [message, setMessage] = useState(null);

  const read = async (file) => {
    try {
      const entries = parseCreatibutors(await file.text(), { fileName: file.name, isCreator });
      commit([...items, ...entries]);
      setMessage({ positive: true, text: i18next.t("{{count}} imported.", { count: entries.length }) });
    } catch (error) {
      setMessage({ positive: false, text: error.message });
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".csv,.json,text/csv,application/json"
        hidden
        onChange={(e) => {
          const [file] = e.target.files;
          // Selecting the same file again must trigger a change.
          e.target.value = "";
          if (file) read(file);
        }}
      />
      <Button type="button" icon labelPosition="left" onClick={() => input.current.click()}>
        <Icon name="upload" />
        {i18next.t("Import from file")}
      </Button>
      {message && (
        <Message
          size="small"
          positive={message.positive}
          negative={!message.positive}
          onDismiss={() => setMessage(null)}
          content={message.text}
        />
      )}
    </>
  );
};

ImportButton.propTypes = {
  items: PropTypes.array.isRequired,
  commit: PropTypes.func.isRequired,
  isCreator: PropTypes.bool.isRequired,
};

export const CreatibutorsField = (props) => {
  const { uiSchema } = props;
  const kind = uiSchema?.["ui:options"]?.kind || "creators";
  const { config } = useDeposit();
  const locale = config?.current_locale || "en";

  // Role options come from the deposit config as [{value, text}].
  const roleOptions = useMemo(
    () =>
      (config?.vocabularies?.[kind]?.role || []).map(({ value, text }) => ({
        id: value,
        title_l10n: text,
      })),
    [config, kind]
  );
  const roleLabels = useMemo(
    () => Object.fromEntries(roleOptions.map((r) => [r.id, r.title_l10n])),
    [roleOptions]
  );

  const renderItem = (item) => {
    const po = item.person_or_org || {};
    const orcid = (po.identifiers || []).find(
      (i) => i.scheme === "orcid" || ORCID.test(i.identifier || "")
    );
    const roleText = item.role?.id && (roleLabels[item.role.id] || l10n(item.role.title, locale));
    return {
      icon: po.type === TYPE.ORGANIZATION ? "building" : "user",
      header: (
        <>
          {personName(po)}
          {orcid && (
            <a
              href={`https://orcid.org/${orcid.identifier}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-5"
            >
              {orcid.identifier}
            </a>
          )}
          {roleText && (
            <Label size="tiny" className="ml-5">
              {roleText}
            </Label>
          )}
        </>
      ),
      description: (item.affiliations || []).map((a) => a.name).join(", "),
    };
  };

  const isCreator = kind === "creators";
  return (
    <ModalArrayField
      {...props}
      renderItem={renderItem}
      Editor={CreatibutorEditor}
      editorProps={{ kind, roleOptions }}
      filterLabel={isCreator ? i18next.t("Filter authors...") : i18next.t("Filter contributors...")}
      extraActions={(actions) => <ImportButton {...actions} isCreator={isCreator} />}
      addButtons={[
        {
          key: "add",
          icon: "add",
          mode: "add",
          label: isCreator ? i18next.t("Add author") : i18next.t("Add contributor"),
        },
      ]}
      modalTitle={(mode, isEdit) =>
        isEdit
          ? isCreator ? i18next.t("Edit author") : i18next.t("Edit contributor")
          : isCreator ? i18next.t("Add author") : i18next.t("Add contributor")
      }
    />
  );
};
