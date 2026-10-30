// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React from "react";
import { Button, Divider, Form, Grid, Icon, Label, Segment } from "semantic-ui-react";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { FieldLabel } from "react-invenio-forms";
import { AIEnhancedFieldTemplate } from "./AIEnhancedFieldTemplate";

const options = (uiSchema) => uiSchema?.["ui:options"] || {};

/**
 * Same markup as the stock fields: a semantic <Form.Field> with an icon label
 * and a red error label, followed by the help text as a *sibling* (the theme
 * pulls `label.helptext` up with a negative margin to cancel the field's
 * bottom margin, so it must not live inside the field).
 */
export const FieldTemplate = ({
  id,
  label,
  children,
  rawErrors = [],
  rawHelp,
  hidden,
  uiSchema,
  displayLabel,
  schema,
}) => {
  if (hidden) return <div className="hidden">{children}</div>;
  const opts = options(uiSchema);
  // RJSF does not display labels for object/array schemas; custom `ui:field`s
  // (vocabulary selects, tag lists) still need theirs.
  const showLabel =
    opts.label !== false &&
    (displayLabel || uiSchema?.["ui:field"]) &&
    (label || schema?.title);
  const content = (
    <>
      {showLabel && <FieldLabel htmlFor={id} icon={opts.icon} label={label || schema.title} />}
      {children}
    </>
  );
  return (
    <>
      <Form.Field
        // Anchor for the section menu (see SectionMenu.js: fieldAnchor).
        id={`field-${id}`}
        required={!!opts.required}
        error={rawErrors.length > 0}
        // The AI button is positioned against the field.
        style={opts.aiSuggest ? { position: "relative" } : undefined}
      >
        {/* ui:options.aiSuggest adds a "Suggest with AI" button (mocked, see ai.js) */}
        {opts.aiSuggest ? (
          <AIEnhancedFieldTemplate {...opts.aiSuggest}>{content}</AIEnhancedFieldTemplate>
        ) : (
          content
        )}
        {rawErrors.length > 0 && (
          <Label pointing prompt role="alert">
            {rawErrors.join(" ")}
          </Label>
        )}
      </Form.Field>
      {rawHelp && <label className="helptext">{rawHelp}</label>}
    </>
  );
};

/**
 * Objects are transparent: they render their label (if the schema titles
 * them) and their children. `ui:grid` lays the children out in a 16-column
 * grid: a flat list of `{field, width}` (columns wrap on their own) and
 * `{heading, icon}` (a full-width section label). Fields missing from the
 * list are appended at full width.
 */
export const ObjectFieldTemplate = ({ title, properties, uiSchema }) => {
  const opts = options(uiSchema);
  const grid = uiSchema?.["ui:grid"];
  const byName = Object.fromEntries(properties.map((p) => [p.name, p.content]));
  const listed = new Set((grid || []).map((item) => item.field));
  const leftovers = properties.filter((p) => !listed.has(p.name));

  return (
    <>
      {title && opts.label !== false && (
        <>
          <Form.Field required={!!opts.required}>
            <FieldLabel icon={opts.icon} label={title} />
          </Form.Field>
          {opts.divider && <Divider fitted />}
        </>
      )}
      {grid ? (
        <Grid padded>
          {[...grid, ...leftovers.map((p) => ({ field: p.name, width: 16 }))].map(
            (item, i) =>
              item.heading ? (
                <Grid.Column key={`h${i}`} width={16} className="pb-0">
                  <FieldLabel icon={item.icon} label={item.heading} />
                  <Divider fitted />
                </Grid.Column>
              ) : (
                byName[item.field] && (
                  <Grid.Column key={item.field} mobile={16} computer={item.width}>
                    {byName[item.field]}
                  </Grid.Column>
                )
              )
          )}
        </Grid>
      ) : (
        properties.map((p) => <React.Fragment key={p.name}>{p.content}</React.Fragment>)
      )}
    </>
  );
};

/**
 * Repeatable rows (plain schema arrays): the label, the rows and an "Add"
 * button. ui:options: `addLabel`, `icon`, `required`, `reorder: false`.
 */
export const ArrayFieldTemplate = ({
  title,
  items,
  canAdd,
  onAddClick,
  uiSchema,
  disabled,
  readonly,
}) => {
  const opts = options(uiSchema);
  return (
    <>
      {title && opts.label !== false && (
        <Form.Field required={!!opts.required}>
          <FieldLabel icon={opts.icon} label={title} />
        </Form.Field>
      )}
      {items}
      {canAdd && !disabled && !readonly && (
        <Button
          type="button"
          size="small"
          icon
          labelPosition="left"
          className="mb-10"
          onClick={onAddClick}
        >
          <Icon name="plus" />
          {opts.addLabel || i18next.t("Add")}
        </Button>
      )}
    </>
  );
};

/** One row: its fields, and move / remove buttons on the right. */
export const ArrayFieldItemTemplate = ({ children, buttonsProps, parentUiSchema, disabled, readonly }) => {
  const { hasRemove, hasMoveUp, hasMoveDown, onRemoveItem, onMoveUpItem, onMoveDownItem } =
    buttonsProps;
  const reorder = options(parentUiSchema).reorder !== false;
  const locked = disabled || readonly;
  return (
    <Segment secondary className="array-item">
      <Grid verticalAlign="top">
        <Grid.Column mobile={16} computer={14}>
          {children}
        </Grid.Column>
        <Grid.Column mobile={16} computer={2} textAlign="right">
          {!locked && (
            <Button.Group size="mini" basic>
              {reorder && (
                <>
                  <Button
                    type="button"
                    icon="arrow up"
                    disabled={!hasMoveUp}
                    onClick={onMoveUpItem}
                    aria-label={i18next.t("Move up")}
                  />
                  <Button
                    type="button"
                    icon="arrow down"
                    disabled={!hasMoveDown}
                    onClick={onMoveDownItem}
                    aria-label={i18next.t("Move down")}
                  />
                </>
              )}
              <Button
                type="button"
                icon="trash alternate outline"
                disabled={!hasRemove}
                onClick={onRemoveItem}
                aria-label={i18next.t("Remove")}
              />
            </Button.Group>
          )}
        </Grid.Column>
      </Grid>
    </Segment>
  );
};

export const templates = {
  FieldTemplate,
  ObjectFieldTemplate,
  ArrayFieldTemplate,
  ArrayFieldItemTemplate,
  // Saving is driven by the sidebar, never by an in-form submit button.
  ButtonTemplates: { SubmitButton: () => null },
};
