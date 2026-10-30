// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import Form from "@rjsf/core";
import validator from "@rjsf/validator-ajv8";
import { Accordion, Container, Icon, Label } from "semantic-ui-react";
import { countIssues, hasBlockingErrors } from "./serialization";
import { getIn, mergeSlice, pickData, pickSchema, pickUiSchema, setIn } from "./slices";
import { theme } from "./theme";
import { OPEN_SECTION_EVENT } from "./SectionMenu";

// RJSF is only used to render; the backend validates (drafts must be savable
// while incomplete), hence `noValidate`. No defaults either: absent values
// stay absent and are pruned on save.
const FORM_BEHAVIOR = { emptyObjectFields: "skipDefaults" };

// A new slice object per keystroke would re-render every section; keep the
// previous slice while none of the section's own values changed.
const useStableSlice = (formData, paths) => {
  const previous = useRef({ formData: undefined, slice: undefined });
  const before = previous.current;
  const unchanged =
    before.slice !== undefined &&
    paths.every((p) => getIn(before.formData, p) === getIn(formData, p));
  if (!unchanged) previous.current = { formData, slice: pickData(formData, paths) };
  return previous.current.slice;
};

const SectionIssues = ({ issues }) => {
  const counts = ["error", "warning", "info"]
    .map((severity) => [severity, issues.filter((i) => i.severity === severity).length])
    .filter(([, n]) => n > 0);
  return counts.map(([severity, n]) => (
    <Label
      key={severity}
      size="tiny"
      circular
      className={`accordion-label ${severity}`}
      style={{ marginLeft: "0.75em" }}
    >
      {n} {severity}
    </Label>
  ));
};

SectionIssues.propTypes = { issues: PropTypes.array.isRequired };

function SectionComponent({ section, model, formData, setFormData, extraErrors, issues }) {
  const { id, label, paths, open } = section;
  // A collapsed section opens by itself when the record has data in it.
  const hasData = paths.some((p) => {
    const value = getIn(formData, p);
    return Array.isArray(value) ? value.length > 0 : value != null;
  });
  const [active, setActive] = useState(open || hasData);
  // The section menu asks the target section to expand before jumping to it.
  useEffect(() => {
    const onOpen = (e) => e.detail === id && setActive(true);
    window.addEventListener(OPEN_SECTION_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SECTION_EVENT, onOpen);
  }, [id]);

  const schema = useMemo(() => pickSchema(model.schema, paths), [model, paths]);
  const uiSchema = useMemo(() => pickUiSchema(model.ui, paths, section.containerUi),
    [model, paths, section.containerUi]);
  const stored = useStableSlice(formData, paths);
  // Lists with `minRows` show empty rows while they have none. They only
  // exist in what is displayed: empty rows are pruned on save anyway.
  const slice = useMemo(
    () =>
      paths.reduce((data, path) => {
        const minRows = model.ui[path]?.["ui:options"]?.minRows;
        const value = getIn(data, path);
        return minRows && !(value && value.length)
          ? setIn(data, path, Array.from({ length: minRows }, () => ({})))
          : data;
      }, stored),
    [stored, paths, model]
  );

  const handleChange = ({ formData: edited }) =>
    setFormData((current) => mergeSlice(current, paths, edited || {}));

  const sectionIssues = issues.filter((i) => countIssues([i], paths));
  const toggle = () => setActive((a) => !a);

  return (
    <Accordion
      inverted
      id={id}
      data-label={label}
      className={`invenio-accordion-field ${
        hasBlockingErrors(sectionIssues) ? "error" : ""
      } secondary`}
    >
      <Accordion.Title
        active={active}
        index={0}
        onClick={toggle}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle()}
        tabIndex={0}
      >
        {label}
        {section.required && (
          <span style={{ color: "#db2828", marginLeft: "0.25em" }} title="required">
            *
          </span>
        )}
        <SectionIssues issues={sectionIssues} />
        <Icon name="caret right" />
      </Accordion.Title>
      <Accordion.Content active={active}>
        <Container>
          <Form
            tagName="div"
            // The theme styles labels, required markers and help text under `.ui.form`.
            className="ui form"
            schema={schema}
            uiSchema={uiSchema}
            validator={validator}
            formData={slice}
            extraErrors={extraErrors}
            noValidate
            liveValidate={false}
            showErrorList={false}
            experimental_defaultFormStateBehavior={FORM_BEHAVIOR}
            onChange={handleChange}
            {...theme}
          />
        </Container>
      </Accordion.Content>
    </Accordion>
  );
}

SectionComponent.propTypes = {
  section: PropTypes.shape({
    id: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    paths: PropTypes.array.isRequired,
    open: PropTypes.bool,
    containerUi: PropTypes.object,
  }).isRequired,
  model: PropTypes.object.isRequired,
  formData: PropTypes.object.isRequired,
  setFormData: PropTypes.func.isRequired,
  extraErrors: PropTypes.object,
  issues: PropTypes.array,
};

SectionComponent.defaultProps = { extraErrors: {}, issues: [] };

// formData changes on every keystroke but most sections' slice does not:
// compare on the slice, not on the whole form.
export const Section = memo(SectionComponent, (prev, next) => {
  const { paths } = next.section;
  return (
    prev.model === next.model &&
    prev.section === next.section &&
    prev.extraErrors === next.extraErrors &&
    prev.issues === next.issues &&
    paths.every((p) => getIn(prev.formData, p) === getIn(next.formData, p))
  );
});
