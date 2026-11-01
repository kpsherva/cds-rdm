// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { memo, useCallback, useMemo, useRef } from "react";
import { Dropdown, Form, Input, Radio, TextArea } from "semantic-ui-react";
import { RichEditor } from "react-invenio-forms";

// RJSF v6 passes `onBlur(id, value)` / `onFocus(id, value)`.
const emptyToUndefined = (v) => (v === "" ? undefined : v);

export const TextWidget = ({
  id,
  value,
  placeholder,
  disabled,
  readonly,
  onChange,
  onBlur,
  onFocus,
}) => (
  <Input
    fluid
    id={id}
    type="text"
    value={value ?? ""}
    placeholder={placeholder}
    disabled={disabled || readonly}
    onChange={(e, { value: v }) => onChange(emptyToUndefined(v))}
    onBlur={() => onBlur?.(id, value)}
    onFocus={() => onFocus?.(id, value)}
  />
);

export const TextareaWidget = ({
  id,
  value,
  placeholder,
  disabled,
  readonly,
  options,
  onChange,
}) => (
  <div className="ui form">
    <TextArea
      id={id}
      rows={options?.rows || 4}
      value={value ?? ""}
      placeholder={placeholder}
      disabled={disabled || readonly}
      onChange={(e, { value: v }) => onChange(emptyToUndefined(v))}
    />
  </div>
);

const sameOptions = (a = [], b = []) =>
  a === b || (a.length === b.length && a.every((o, i) => o.value === b[i].value));

// A Dropdown renders every option on each render, and some lists are long
// (resource types: 100+). Typing in a sibling field re-renders the row, so the
// dropdown itself only re-renders when its own props change.
const SelectDropdown = memo(
  function SelectDropdown({ id, value, placeholder, disabled, enumOptions, onChange }) {
    const items = useMemo(
      () => enumOptions.map(({ value: v, label }) => ({ key: v, value: v, text: label })),
      [enumOptions]
    );
    return (
      <Dropdown
        fluid
        selection
        search
        clearable
        id={id}
        placeholder={placeholder}
        disabled={disabled}
        value={value ?? ""}
        options={items}
        onChange={(e, { value: v }) => onChange(emptyToUndefined(v))}
      />
    );
  },
  (prev, next) =>
    prev.id === next.id &&
    prev.value === next.value &&
    prev.placeholder === next.placeholder &&
    prev.disabled === next.disabled &&
    sameOptions(prev.enumOptions, next.enumOptions)
);

/** Static single select over `enumOptions` (built from enum / oneOf). */
export const SelectWidget = ({
  id,
  value,
  placeholder,
  disabled,
  readonly,
  options,
  onChange,
}) => {
  // RJSF hands a new `onChange` per render (it closes over the current form
  // data); the memoized dropdown must still call the latest one.
  const latest = useRef(onChange);
  latest.current = onChange;
  const handleChange = useCallback((v) => latest.current(v), []);
  return (
    <SelectDropdown
      id={id}
      value={value}
      placeholder={placeholder}
      disabled={disabled || readonly}
      enumOptions={options.choices || options.enumOptions || []}
      onChange={handleChange}
    />
  );
};

let rteCounter = 0;

/**
 * HTML editor (the one the stock form uses). Like stock it writes the value on
 * blur; saving or clicking elsewhere blurs the editor first. ui:options:
 * `minHeight`.
 */
export const RichTextWidget = ({ id, value, disabled, readonly, options, onChange }) => {
  // The editor keeps the handlers it was created with; call the latest one.
  const latest = useRef(onChange);
  latest.current = onChange;
  // The editor attaches to its textarea by id, and HugeRTE refuses to start a
  // second editor for an id it already knows. A row that is re-created while
  // the previous one is still being torn down would hit that (it then stays a
  // plain textarea), so every editor instance gets an id of its own.
  const editorId = useRef(`${id}-rte-${(rteCounter += 1)}`).current;
  return (
    <div className="invenio-rich-input-field">
      <RichEditor
        id={editorId}
        initialValue={value ?? ""}
        inputValue={() => value ?? ""}
        minHeight={options?.minHeight}
        disabled={disabled || readonly}
        onBlur={(event, editor) => latest.current(emptyToUndefined(editor.getContent()))}
      />
    </div>
  );
};

/** Number input (stock `NumberInput`): the value is a number, or unset when empty. */
export const NumberWidget = ({ id, value, placeholder, disabled, readonly, options, onChange }) => (
  <Input
    fluid
    id={id}
    type="number"
    min={options?.min}
    max={options?.max}
    step={options?.step}
    value={value ?? ""}
    placeholder={placeholder}
    disabled={disabled || readonly}
    onChange={(e, { value: v }) => onChange(v === "" ? undefined : Number(v))}
  />
);

/** Two radios for a yes/no value (stock `BooleanCheckbox`); nothing is chosen until the user picks. */
export const BooleanRadioWidget = ({ id, value, disabled, readonly, options, onChange }) => (
  <Form.Group inline className="mb-0">
    <Form.Field>
      <Radio
        id={`${id}-true`}
        name={id}
        label={options?.trueLabel || "Yes"}
        checked={value === true}
        disabled={disabled || readonly}
        onChange={() => onChange(true)}
      />
    </Form.Field>
    <Form.Field>
      <Radio
        id={`${id}-false`}
        name={id}
        label={options?.falseLabel || "No"}
        checked={value === false}
        disabled={disabled || readonly}
        onChange={() => onChange(false)}
      />
    </Form.Field>
  </Form.Group>
);

export const widgets = {
  number: NumberWidget,
  booleanRadio: BooleanRadioWidget,
  RichTextWidget,
  richtext: RichTextWidget,
  TextWidget,
  TextareaWidget,
  SelectWidget,
};
