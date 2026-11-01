// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// Builds the JSON schema, the uiSchema and the section layout from the
// `deposits-config` payload. Keep it free of imports (unit testable). The
// schema is shaped exactly like the API record, see serialization.js.
//
// Layout is a list of sections; each section lists the *field paths* it
// renders. A section is rendered by its own <Form> over a slice of the schema
// and of the shared formData (see slices.js), which lets metadata and custom
// field sections interleave freely while the data stays API-shaped.

const identity = (s) => s;

const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const resourceTypeLabel = (rt) =>
  rt.subtype_name ? `${rt.type_name} - ${rt.subtype_name}` : rt.type_name;

// ---------------------------------------------------------------------------
// Custom fields that get the (mocked) "Suggest with AI" button: field -> suggester kind.
const AI_FIELDS = { "cern:experiments": "experiments" };

// `ui:options.aiSuggest` of a field: the suggester `kind`, and the form data path the
// accepted suggestion is written to (`metadata.<kind>` unless given).
const aiSuggest = (kind, { path = `metadata.${kind}`, ...rest } = {}) => ({ kind, path, ...rest });

// Custom fields: `custom_fields.ui[].fields[].ui_widget` -> schema + ui.
// Register new widget names here (or pass `extraCustomFieldTypes`) so that a
// new custom field needs Python config only.
// ---------------------------------------------------------------------------
const vocabularyField = (props = {}) => {
  const item = { type: "object", properties: { id: { type: "string" } } };
  return {
    schema: props.multiple ? { type: "array", items: item } : item,
    ui: {
      "ui:field": "vocabularyField",
      "ui:options": {
        multiple: !!props.multiple,
        clearable: props.clearable !== false,
        search: props.search !== false,
        autocompleteFrom: props.autocompleteFrom,
        sortBy: props.sort_by,
        // Preloaded options shipped with the config (small vocabularies).
        options: props.options,
      },
    },
  };
};

// Composite custom fields (stock `Journal`, `Imprint`, `Thesis` widgets): an
// object of text inputs. `props` carries `{label, placeholder, description}`
// per sub field; widths are the stock grid (columns wrap at 16).
const compositeField =
  (columns) =>
  (props = {}) => {
    const present = columns.filter(([name]) => props[name]);
    const properties = {};
    const ui = {};
    present.forEach(([name]) => {
      properties[name] = { type: "string", title: props[name].label };
      ui[name] = {
        "ui:widget": "text",
        ...(props[name].placeholder && { "ui:placeholder": props[name].placeholder }),
        ...(props[name].description && { "ui:help": props[name].description }),
      };
    });
    return {
      schema: { type: "object", properties },
      ui: {
        ...ui,
        "ui:grid": present.map(([field, width]) => ({ field, width })),
        "ui:options": { icon: props.labelIcon, divider: true },
      },
    };
  };

export const CUSTOM_FIELD_TYPES = {
  Journal: compositeField([
    ["title", 12],
    ["issn", 4],
    ["volume", 6],
    ["issue", 6],
    ["pages", 4],
  ]),
  Imprint: compositeField([
    ["title", 12],
    ["isbn", 4],
    ["place", 6],
    ["pages", 6],
    ["edition", 4],
  ]),
  Thesis: (props = {}) =>
    // Stock: university takes the whole row unless department and type exist.
    compositeField([
      ["university", props.department && props.type ? 6 : 16],
      ["department", 6],
      ["type", 4],
      ["date_submitted", 8],
      ["date_defended", 8],
    ])(props),
  CDSMeeting: (props = {}, field, { config, t = identity } = {}) => {
    // Stock widget grid: [name, width]; a column shows when it is configured.
    const columns = [
      ["title", 12],
      ["acronym", 4],
      ["place", 12],
      ["dates", 4],
      ["session", 6],
      ["session_part", 6],
      ["url", 12],
    ].filter(([name]) => props[name]);
    const properties = {};
    const ui = {};
    columns.forEach(([name]) => {
      properties[name] = { type: "string", title: props[name].label };
      ui[name] = {
        "ui:widget": "text",
        ...(props[name].placeholder && { "ui:placeholder": props[name].placeholder }),
        ...(props[name].description && { "ui:help": props[name].description }),
      };
    });
    properties.identifiers = rowsSchema(t("Meeting identifiers"), {
      identifier: textColumn(t("Identifier")),
      scheme: selectColumn(t("Scheme")),
    });
    ui.identifiers = {
      items: {
        "ui:grid": [
          { field: "identifier", width: 11 },
          { field: "scheme", width: 5 },
        ],
        identifier: { "ui:widget": "text", "ui:options": { required: true } },
        scheme: {
          "ui:widget": "select",
          "ui:options": {
            required: true,
            choices: choices(config?.vocabularies?.related_identifiers?.scheme),
          },
        },
      },
      "ui:help": props.identifiers?.description,
      "ui:options": { icon: "barcode", addLabel: t("Add identifier") },
    };
    return {
      schema: {
        type: "array",
        items: { type: "object", title: "", properties },
      },
      ui: {
        items: {
          ...ui,
          "ui:grid": [...columns.map(([field, width]) => ({ field, width })), { field: "identifiers", width: 16 }],
        },
        "ui:options": { label: false, addLabel: t("Add meeting") },
      },
    };
  },
  // The stock `Meeting` widget: the same columns as CDSMeeting, but a single object.
  Meeting: compositeField([
    ["title", 12],
    ["acronym", 4],
    ["place", 12],
    ["dates", 4],
    ["session", 6],
    ["session_part", 6],
    ["url", 12],
  ]),
  Input: () => ({ schema: { type: "string" }, ui: { "ui:widget": "text" } }),
  NumberInput: (props = {}) => ({
    schema: { type: "number" },
    ui: { "ui:widget": "number", "ui:options": { min: props.min, max: props.max, step: props.step } },
  }),
  TextArea: (props = {}) => ({
    schema: { type: "string" },
    ui: { "ui:widget": "textarea", "ui:options": { rows: props.rows || 3 } },
  }),
  RichInput: () => ({ schema: { type: "string" }, ui: { "ui:widget": "richtext" } }),
  BooleanCheckbox: (props = {}) => ({
    schema: { type: "boolean" },
    ui: {
      "ui:widget": "booleanRadio",
      "ui:options": { trueLabel: props.trueLabel, falseLabel: props.falseLabel },
    },
  }),
  // Keywords / subjects search, optionally limited to one scheme (`limitTo`).
  SubjectAutocompleteDropdown: (props = {}) => ({
    schema: { type: "array", items: { type: "object", properties: { id: { type: "string" }, subject: { type: "string" } } } },
    ui: {
      "ui:field": "subjectsField",
      "ui:options": {
        scheme: props.limitTo && props.limitTo !== "all" ? props.limitTo : undefined,
        limitTo: [],
        label: false,
      },
    },
  }),
  MultiInput: () => ({
    schema: { type: "array", items: { type: "string" } },
    ui: { "ui:field": "tagsField" },
  }),
  Dropdown: vocabularyField,
  AutocompleteDropdown: vocabularyField,
  DepartmentDropdown: vocabularyField,
};

// Section layouts of the CDS section widgets (CERNFields.js, CERNPublication.js)
// as a 16-column grid. Keyed by the section's `ui_widget`.
const SECTION_LAYOUTS = {
  CERNFields: [
    { field: "cern:departments", width: 8 },
    { field: "cern:administrative_unit", width: 8 },
    { field: "cern:programmes", width: 16 },
    { heading: "Physics", icon: "bullseye" },
    { field: "cern:experiments", width: 16 },
    { field: "cern:accelerators", width: 12 },
    { field: "cern:beams", width: 4 },
    { heading: "Research activities", icon: "chart line" },
    { field: "cern:committees", width: 16 },
    { field: "cern:projects", width: 16 },
    { field: "cern:studies", width: 8 },
    { field: "cern:facilities", width: 8 },
  ],
  CERNPublication: [
    { field: "journal:journal", width: 16 },
    { field: "cern:oa_funding_model", width: 8 },
    { field: "imprint:imprint", width: 16 },
    { field: "thesis:thesis", width: 16 },
  ],
};

const buildCustomFields = (customFieldsUI = [], types, t, config) => {
  const properties = {};
  const ui = {};
  const sections = [];
  const skipped = [];

  for (const cfg of customFieldsUI) {
    if (cfg.hide_from_upload_form) continue;
    const paths = [];
    for (const field of cfg.fields || []) {
      const build = types[field.ui_widget];
      if (!build) {
        skipped.push({ field: field.field, ui_widget: field.ui_widget });
        continue;
      }
      const props = field.props || {};
      // `hidden` as in the stock widgets (they render nothing).
      if (props.hidden) continue;
      const { schema, ui: fieldUi } = build(props, field, { config, t });
      // Stock names: `helpText` / `labelIcon` replace the deprecated `description` / `icon`.
      const help = props.helpText ?? props.description;
      const icon = props.labelIcon ?? props.icon;
      const path = `custom_fields.${field.field}`;
      properties[field.field] = { ...schema, title: props.label ? t(props.label) : undefined };
      ui[path] = {
        ...fieldUi,
        ...(help && { "ui:help": t(help) }),
        ...(props.placeholder && { "ui:placeholder": props.placeholder }),
        ...(props.disabled && { "ui:disabled": true }),
        "ui:options": {
          ...(fieldUi["ui:options"] || {}),
          icon: icon ?? fieldUi["ui:options"]?.icon,
          ...(props.required && { required: true }),
          ...(AI_FIELDS[field.field] && { aiSuggest: aiSuggest(AI_FIELDS[field.field], { path }) }),
        },
      };
      paths.push(path);
    }
    if (paths.length) {
      const layout = SECTION_LAYOUTS[cfg.ui_widget];
      sections.push({
        id: `${slug(cfg.section)}-section`,
        label: t(cfg.section),
        open: cfg.active !== false,
        paths,
        ...(layout && {
          containerUi: {
            custom_fields: {
              "ui:grid": layout.map((item) =>
                item.heading ? { ...item, heading: t(item.heading) } : item
              ),
            },
          },
        }),
      });
    }
  }
  return { properties, ui, sections, skipped };
};

// ---------------------------------------------------------------------------

// `[{value, text}]` (what the page ships) -> `[{id, title_l10n}]` (what
// `vocabularyField` takes as preloaded options).
const vocabOptions = (list = []) => list.map(({ value, text }) => ({ id: value, title_l10n: text }));

// A single language chosen by name or code (the vocabulary is too big to list).
const languageUi = (t) => ({
  "ui:field": "vocabularyField",
  "ui:options": {
    autocompleteFrom: "/api/vocabularies/languages",
    preload: false,
    placeholder: t("Select language"),
    noQueryMessage: t("Search for languages..."),
  },
});

// Columns of a repeatable row. `[{value, text}]` options become a select over
// plain strings; vocabulary columns hold `{id}` (see `vocabularyField`).
const textColumn = (title) => ({ type: "string", title });
// Choices are *not* put in the schema as `oneOf`: RJSF would match the value
// against every option (a validator call each) on every keystroke in the row.
// The select reads them from `ui:options.choices` instead.
const selectColumn = (title) => ({ type: "string", title });
const choices = (options = []) => options.map(({ value, text }) => ({ value, label: text }));
const resourceTypeChoices = (list = []) =>
  list.map((rt) => ({ value: rt.id, label: resourceTypeLabel(rt) }));
const vocabColumn = (title) => ({
  type: "object",
  title,
  properties: { id: { type: "string" } },
});
const rowsSchema = (title, properties) => ({
  type: "array",
  title,
  items: { type: "object", title: "", properties },
});

/** Schema and ui schema of one `pids.<scheme>` entry per configured PID scheme. */
const buildPids = (config) => {
  const pids = config?.pids || [];
  const pidSchemas = Object.fromEntries(
    pids.map((pid) => [
      pid.scheme,
      {
        type: "object",
        title: pid.field_label,
        properties: {
          identifier: { type: "string" },
          provider: { type: "string" },
          client: { type: "string" },
        },
      },
    ])
  );
  const pidUi = Object.fromEntries(
    pids.map((pid) => [
      `pids.${pid.scheme}`,
      {
        "ui:field": "pidField",
        // The field draws its own label.
        "ui:options": { pid, required: !!config.is_doi_required, label: false },
      },
    ])
  );
  return { pidSchemas, pidUi };
};

/** The JSON schema of the record: metadata, pids, custom fields, access, files. */
const buildSchema = ({ t, resourceTypes, pidSchemas, cf }) => {
  return {
    type: "object",
    properties: {
      metadata: {
        type: "object",
        properties: {
          resource_type: {
            type: "object",
            title: t("Resource type"),
            properties: {
              id: { type: "string" },
            },
          },
          title: { type: "string", title: t("Title") },
          publication_date: { type: "string", title: t("Publication date") },
          creators: {
            type: "array",
            title: t("Authors/Creators"),
            items: { type: "object" },
          },
          description: { type: "string", title: t("Description") },
          rights: { type: "array", title: t("Licenses"), items: { type: "object" } },
          copyright: { type: "string", title: t("Copyright") },
          contributors: {
            type: "array",
            title: t("Contributors"),
            items: { type: "object" },
          },
          funding: {
            type: "array",
            title: t("Awards/Grants"),
            items: { type: "object" },
          },
          subjects: { type: "array", title: t("Keywords and subjects"), items: { type: "object" } },
          languages: { type: "array", title: t("Languages"), items: { type: "object" } },
          dates: {
            type: "array",
            title: t("Dates"),
            items: {
              type: "object",
              title: "",
              properties: {
                date: { type: "string", title: t("Date") },
                type: {
                  type: "object",
                  title: t("Type"),
                  properties: { id: { type: "string" } },
                },
                description: { type: "string", title: t("Description") },
              },
            },
          },
          additional_titles: rowsSchema(t("Additional titles"), {
            title: textColumn(t("Additional title")),
            type: vocabColumn(t("Type")),
            lang: vocabColumn(t("Language")),
          }),
          additional_descriptions: rowsSchema(t("Additional descriptions"), {
            description: textColumn(t("Additional description")),
            type: vocabColumn(t("Type")),
            lang: vocabColumn(t("Language")),
          }),
          identifiers: rowsSchema(t("Alternate identifiers"), {
            identifier: textColumn(t("Identifier")),
            scheme: selectColumn(t("Scheme")),
          }),
          related_identifiers: rowsSchema(t("Related works"), {
            relation_type: vocabColumn(t("Relation")),
            identifier: textColumn(t("Identifier")),
            scheme: selectColumn(t("Scheme")),
            resource_type: {
              type: "object",
              title: "",
              properties: {
                id: { type: "string", title: t("Resource type") },
              },
            },
          }),
          references: rowsSchema(t("References"), {
            reference: textColumn(t("Reference string")),
          }),
          version: { type: "string", title: t("Version") },
          publisher: { type: "string", title: t("Publisher") },
        },
      },
      // One entry per configured PID scheme (e.g. doi); rendered by `pidField`.
      pids: { type: "object", properties: pidSchemas },
      custom_fields: { type: "object", properties: cf.properties },
      access: {
        type: "object",
        properties: {
          record: { type: "string", enum: ["public", "restricted"] },
          files: { type: "string", enum: ["public", "restricted"] },
          embargo: {
            type: "object",
            properties: {
              active: { type: "boolean" },
              until: { type: "string" },
              reason: { type: "string" },
            },
          },
        },
      },
    },
  };
};

/** Flat map: field path -> ui schema of that field. */
const buildUi = ({ t, config, resourceTypes, pidUi, cf }) => {
  return {
    "metadata.resource_type": {
      id: {
        "ui:widget": "select",
        "ui:placeholder": t("Select resource type"),
        "ui:options": { label: false, choices: resourceTypeChoices(resourceTypes) },
      },
      "ui:options": { required: true, icon: "tag" },
    },
    "metadata.title": {
      "ui:widget": "text",
      "ui:options": {
        required: true,
        icon: "book",
        aiSuggest: aiSuggest("title"),
      },
    },
    "metadata.publication_date": {
      "ui:widget": "text",
      "ui:placeholder": "YYYY-MM-DD",
      "ui:help": t(
        "In case your upload was already published elsewhere, please use the date of the first publication. Format: YYYY-MM-DD, YYYY-MM, or YYYY."
      ),
      "ui:options": {
        required: true,
        icon: "calendar",
        aiSuggest: aiSuggest("publication_date"),
      },
    },
    "metadata.creators": {
      "ui:field": "creatorsField",
      "ui:help": t(
        "Use the Authors/Creators field for names that should appear in the citation. Use the Contributors field for other names."
      ),
      "ui:options": {
        kind: "creators",
        required: true,
        icon: "user",
        // The suggestion shows between the list and its "Add" buttons.
        aiSuggest: aiSuggest("creators", { inline: true }),
      },
    },
    "metadata.rights": {
      "ui:field": "licensesField",
      "ui:options": { icon: "drivers license" },
    },
    "metadata.copyright": {
      "ui:widget": "text",
      "ui:help": t("A copyright statement describing the ownership of the uploaded resource."),
      "ui:options": { icon: "copyright outline" },
    },
    "metadata.contributors": {
      "ui:field": "creatorsField",
      "ui:help": t(
        "Contributors are not included in the citation, but are shown on the record page."
      ),
      "ui:options": { kind: "contributors", icon: "user plus" },
    },
    "metadata.funding": {
      "ui:field": "fundingField",
      "ui:options": { icon: "money bill alternate outline" },
    },
    "metadata.description": {
      "ui:widget": "richtext",
      "ui:options": {
        icon: "pencil",
        aiSuggest: aiSuggest("description"),
      },
    },
    "metadata.subjects": {
      "ui:field": "subjectsField",
      "ui:help": t("Search for a subject, or type your own keyword and press Enter."),
      // The field draws its own label next to the "Suggest from" select.
      "ui:options": {
        icon: "tag",
        label: false,
        limitTo: config?.vocabularies?.subjects?.limit_to || [],
      },
    },
    "metadata.languages": {
      "ui:field": "vocabularyField",
      "ui:options": {
        multiple: true,
        icon: "globe",
        autocompleteFrom: "/api/vocabularies/languages",
        // ~8000 entries: search by name or code, do not list them all.
        preload: false,
        placeholder: t('Search for a language by name (e.g "eng", "fr" or "Polish")'),
        noQueryMessage: t("Search for languages..."),
      },
    },
    "metadata.dates": {
      items: {
        "ui:grid": [
          { field: "date", width: 5 },
          { field: "type", width: 5 },
          { field: "description", width: 6 },
        ],
        date: {
          "ui:widget": "text",
          "ui:placeholder": "YYYY-MM-DD",
          "ui:help": t("Format: YYYY-MM-DD, or an interval YYYY-MM-DD/YYYY-MM-DD."),
          "ui:options": { required: true },
        },
        type: {
          "ui:field": "vocabularyField",
          "ui:options": { required: true, options: vocabOptions(config?.vocabularies?.dates?.type) },
        },
        description: { "ui:widget": "text" },
      },
      // `minRows`: one empty row is shown while there are no dates (stock form).
      "ui:options": { icon: "calendar plus", addLabel: t("Add date"), minRows: 1 },
    },
    "metadata.additional_titles": {
      items: {
        "ui:grid": [
          { field: "title", width: 6 },
          { field: "type", width: 5 },
          { field: "lang", width: 5 },
        ],
        title: { "ui:widget": "text", "ui:options": { required: true } },
        type: {
          "ui:field": "vocabularyField",
          "ui:options": { required: true, options: vocabOptions(config?.vocabularies?.titles?.type) },
        },
        lang: languageUi(t),
      },
      "ui:options": { label: false, addLabel: t("Add titles") },
    },
    "metadata.additional_descriptions": {
      items: {
        "ui:grid": [
          { field: "description", width: 16 },
          { field: "type", width: 8 },
          { field: "lang", width: 8 },
        ],
        description: { "ui:widget": "richtext", "ui:options": { required: true, minHeight: 120 } },
        type: {
          "ui:field": "vocabularyField",
          "ui:options": {
            required: true,
            options: vocabOptions(config?.vocabularies?.descriptions?.type),
          },
        },
        lang: languageUi(t),
      },
      "ui:options": { label: false, addLabel: t("Add description") },
    },
    "metadata.identifiers": {
      items: {
        "ui:grid": [
          { field: "identifier", width: 11 },
          { field: "scheme", width: 5 },
        ],
        identifier: { "ui:widget": "text", "ui:options": { required: true } },
        scheme: {
          "ui:widget": "select",
          "ui:options": {
            required: true,
            choices: choices(config?.vocabularies?.identifiers?.scheme),
          },
        },
      },
      "ui:options": {
        label: false,
        addLabel: t("Add identifier"),
        minRows: 1,
      },
    },
    "metadata.related_identifiers": {
      items: {
        "ui:grid": [
          { field: "relation_type", width: 4 },
          { field: "identifier", width: 5 },
          { field: "scheme", width: 3 },
          { field: "resource_type", width: 4 },
        ],
        relation_type: {
          "ui:field": "vocabularyField",
          "ui:placeholder": t("Select relation..."),
          "ui:options": {
            required: true,
            placeholder: t("Select relation..."),
            options: vocabOptions(config?.vocabularies?.related_identifiers?.relations),
          },
        },
        identifier: { "ui:widget": "text", "ui:options": { required: true } },
        scheme: {
          "ui:widget": "select",
          "ui:options": {
            required: true,
            choices: choices(config?.vocabularies?.related_identifiers?.scheme),
          },
        },
        resource_type: {
          // The label belongs to the inner select, so that it lines up with
          // the other columns.
          id: {
            "ui:widget": "select",
            "ui:options": {
              choices: resourceTypeChoices(config?.vocabularies?.related_identifiers?.resource_type),
            },
          },
        },
      },
      "ui:help": t(
        "Specify identifiers of related works. Supported identifiers include DOI, Handle, ARK, PURL, ISSN, ISBN, PubMed ID, PubMed Central ID, ADS Bibliographic Code, arXiv, Life Science Identifiers (LSID), EAN-13, ISTC, URNs, and URLs."
      ),
      "ui:options": { label: false, addLabel: t("Add related work"), minRows: 1 },
    },
    "metadata.references": {
      items: {
        reference: { "ui:widget": "text", "ui:options": { required: false } },
      },
      "ui:options": { label: false, addLabel: t("Add reference"), minRows: 1 },
    },
    "metadata.version": {
      "ui:widget": "text",
      "ui:help": t(
        "Optional. Mostly relevant for software and dataset uploads. A semantic version string is preferred."
      ),
      "ui:options": { icon: "code branch" },
    },
    "metadata.publisher": {
      "ui:widget": "text",
      "ui:help": t("The publisher of the resource, if it was published elsewhere."),
      "ui:options": { icon: "building outline" },
    },
    ...pidUi,
    ...cf.ui,
  };
};

/** The accordion sections of the form, in order (custom field sections included). */
const buildSections = ({ t, pids, cf }) => {
  return [
    {
      id: "basic-information-section",
      label: t("Basic information"),
      open: true,
      paths: [
        ...pids.map((pid) => `pids.${pid.scheme}`),
        "metadata.resource_type",
        "metadata.title",
        "metadata.additional_titles",
        "metadata.publication_date",
        "metadata.creators",
        "metadata.description",
        "metadata.additional_descriptions",
        "metadata.rights",
        "metadata.copyright",
      ],
    },
    ...cf.sections,
    {
      id: "recommended-information-section",
      label: t("Recommended information"),
      open: true,
      paths: [
        "metadata.contributors",
        "metadata.subjects",
        "metadata.languages",
        "metadata.dates",
        "metadata.version",
        "metadata.publisher",
      ],
      containerUi: {
        metadata: {
          "ui:grid": [
            { field: "contributors", width: 16 },
            { field: "subjects", width: 16 },
            { field: "languages", width: 16 },
            { field: "dates", width: 16 },
            { field: "version", width: 6 },
            { field: "publisher", width: 10 },
          ],
        },
      },
    },
    {
      id: "funding-section",
      label: t("Funding"),
      open: true,
      paths: ["metadata.funding"],
    },
    {
      id: "alternate-identifiers-section",
      label: t("Alternate identifiers"),
      open: false,
      paths: ["metadata.identifiers"],
    },
    {
      id: "related-works-section",
      label: t("Related works"),
      open: false,
      paths: ["metadata.related_identifiers"],
    },
    {
      id: "references-section",
      label: t("References"),
      open: false,
      paths: ["metadata.references"],
    },
  ];
};

export const buildFormModel = (config, { t = identity, customFieldTypes } = {}) => {
  const types = { ...CUSTOM_FIELD_TYPES, ...customFieldTypes };
  const cf = buildCustomFields(config?.custom_fields?.ui, types, t, config);
  const pids = config?.pids || [];
  const { pidSchemas, pidUi } = buildPids(config);
  const ctx = {
    t,
    config,
    pids,
    pidSchemas,
    pidUi,
    cf,
    resourceTypes: config?.vocabularies?.resource_type || [],
  };
  return {
    schema: buildSchema(ctx),
    ui: buildUi(ctx),
    sections: buildSections(ctx),
    skipped: cf.skipped,
  };
};
