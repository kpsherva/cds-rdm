// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import test from "node:test";
import assert from "node:assert/strict";
import { buildFormModel } from "../schema.js";

const WIDGETS = [
  "Input",
  "NumberInput",
  "TextArea",
  "RichInput",
  "BooleanCheckbox",
  "MultiInput",
  "Dropdown",
  "AutocompleteDropdown",
  "SubjectAutocompleteDropdown",
  "Meeting",
  "Journal",
  "Imprint",
  "Thesis",
];

const config = {
  custom_fields: {
    ui: [
      {
        section: "Test",
        fields: WIDGETS.map((widget, i) => ({
          field: `t:f${i}`,
          ui_widget: widget,
          props: {
            label: widget,
            helpText: "help",
            labelIcon: "tag",
            required: widget === "NumberInput",
            hidden: widget === "Imprint",
            disabled: widget === "Input",
            title: { label: "T" },
            issn: { label: "I" },
            university: { label: "U" },
            limitTo: "lcsh",
            trueLabel: "Yes",
            falseLabel: "No",
          },
        })),
      },
    ],
  },
};

test("every stock custom-field widget type is built", () => {
  const model = buildFormModel(config, {});
  assert.deepEqual(model.skipped, []);
  const props = model.schema.properties.custom_fields.properties;
  const at = (name) => `t:f${WIDGETS.indexOf(name)}`;
  assert.equal(props[at("NumberInput")].type, "number");
  assert.equal(props[at("BooleanCheckbox")].type, "boolean");
  assert.equal(props[at("Meeting")].type, "object");
  assert.equal(props[at("Imprint")], undefined, "hidden fields are not rendered");
});

test("the common props of the stock widgets are honoured", () => {
  const { ui } = buildFormModel(config, {});
  const at = (name) => ui[`custom_fields.t:f${WIDGETS.indexOf(name)}`];
  assert.equal(at("NumberInput")["ui:options"].required, true);
  assert.equal(at("Input")["ui:disabled"], true);
  assert.equal(at("Input")["ui:help"], "help");
  assert.equal(at("Input")["ui:options"].icon, "tag");
  assert.equal(at("BooleanCheckbox")["ui:widget"], "booleanRadio");
  assert.equal(at("SubjectAutocompleteDropdown")["ui:options"].scheme, "lcsh");
});
