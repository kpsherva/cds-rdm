// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useState } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Button, Icon, Label, List, Modal } from "semantic-ui-react";
import { AISuggestionPreview } from "../theme/AIEnhancedFieldTemplate";
import { collectMessages, makeChange } from "./helpers";

/**
 * List of items edited in a modal (creators, contributors, licenses, funding).
 * The array is plain formData; what differs per field is passed in:
 *
 *  - renderItem(item) -> { header, description, icon }  (display of one entry)
 *  - Editor({ mode, initialValue, isEdit, onSubmit(item, {keepOpen}), onCancel })
 *    rendered inside the modal, returns its own content and actions
 *  - addButtons: [{ key, label, icon, mode }]  one "add" button per mode
 *  - modalTitle(mode, isEdit) -> string
 */
export function ModalArrayField(props) {
  const {
    formData,
    errorSchema,
    disabled,
    readonly,
    renderItem,
    Editor,
    addButtons,
    modalTitle,
    editorProps,
    extraActions,
  } = props;
  const items = Array.isArray(formData) ? formData : [];
  // `index === null` adds a new entry; `generation` remounts the editor for
  // "save and add another".
  const [modal, setModal] = useState({ open: false, index: null, mode: null, generation: 0 });
  const locked = disabled || readonly;

  const change = makeChange(props);
  const commit = (next) => change(next.length ? next : undefined);
  const close = () => setModal((m) => ({ ...m, open: false }));

  const submit = (item, { keepOpen = false } = {}) => {
    commit(
      modal.index === null
        ? [...items, item]
        : items.map((existing, i) => (i === modal.index ? item : existing))
    );
    if (keepOpen) setModal((m) => ({ ...m, generation: m.generation + 1 }));
    else close();
  };

  const move = (from, to) => {
    const next = [...items];
    next.splice(to, 0, next.splice(from, 1)[0]);
    commit(next);
  };

  const isEdit = modal.index !== null;
  return (
    <>
      {items.length > 0 && (
        <List divided relaxed className="mb-10" style={{ marginTop: "1em" }}>
          {items.map((item, i) => {
            const { header, description, icon } = renderItem(item);
            const messages = collectMessages(errorSchema?.[i]);
            return (
              // eslint-disable-next-line react/no-array-index-key
              <List.Item key={i}>
                {!locked && (
                  <List.Content floated="right">
                    {items.length > 1 && (
                      <>
                        <Button
                          basic
                          icon="arrow up"
                          size="tiny"
                          type="button"
                          disabled={i === 0}
                          aria-label={i18next.t("Move up")}
                          onClick={() => move(i, i - 1)}
                        />
                        <Button
                          basic
                          icon="arrow down"
                          size="tiny"
                          type="button"
                          disabled={i === items.length - 1}
                          aria-label={i18next.t("Move down")}
                          onClick={() => move(i, i + 1)}
                        />
                      </>
                    )}
                    <Button
                      size="tiny"
                      type="button"
                      content={i18next.t("Remove")}
                      onClick={() => commit(items.filter((_, j) => j !== i))}
                    />
                    <Button
                      size="tiny"
                      type="button"
                      primary
                      content={i18next.t("Edit")}
                      onClick={() => setModal({ open: true, index: i, mode: "edit", generation: 0 })}
                    />
                  </List.Content>
                )}
                <List.Content>
                  <List.Header>
                    {icon && <Icon name={icon} />}
                    {header}
                  </List.Header>
                  {description && <List.Description>{description}</List.Description>}
                  {messages.length > 0 && (
                    <Label pointing prompt role="alert" className="mt-5">
                      {messages.join(" ")}
                    </Label>
                  )}
                </List.Content>
              </List.Item>
            );
          })}
        </List>
      )}
      <AISuggestionPreview />
      {!locked &&
        addButtons.map(({ key, label, icon, mode }) => (
          <Button
            key={key}
            type="button"
            icon
            labelPosition="left"
            onClick={() => setModal({ open: true, index: null, mode, generation: 0 })}
          >
            <Icon name={icon} />
            {label}
          </Button>
        ))}
      {!locked && extraActions?.({ items, commit })}
      <Modal open={modal.open} onClose={close} closeIcon closeOnDimmerClick={false} size="large">
        <Modal.Header as="h2" className="pt-10 pb-10">
          {modalTitle(modal.mode, isEdit)}
        </Modal.Header>
        {modal.open && (
          <Editor
            {...editorProps}
            key={`${modal.index}-${modal.generation}`}
            mode={modal.mode}
            isEdit={isEdit}
            initialValue={isEdit ? items[modal.index] : undefined}
            onSubmit={submit}
            onCancel={close}
          />
        )}
      </Modal>
    </>
  );
}

ModalArrayField.propTypes = {
  formData: PropTypes.array,
  onChange: PropTypes.func.isRequired,
  fieldPathId: PropTypes.object,
  errorSchema: PropTypes.object,
  disabled: PropTypes.bool,
  readonly: PropTypes.bool,
  renderItem: PropTypes.func.isRequired,
  Editor: PropTypes.elementType.isRequired,
  addButtons: PropTypes.arrayOf(PropTypes.object).isRequired,
  modalTitle: PropTypes.func.isRequired,
  // Extra props passed to every Editor (kind, options, ...).
  editorProps: PropTypes.object,
  // ({ items, commit }) => node: extra controls after the add buttons.
  extraActions: PropTypes.func,
};

ModalArrayField.defaultProps = { editorProps: {} };
