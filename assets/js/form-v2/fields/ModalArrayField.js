// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Button, Icon, Input, Label, List, Modal } from "semantic-ui-react";
import { AISuggestionPreview } from "../theme/AIEnhancedFieldTemplate";
import { collectMessages, makeChange } from "./helpers";

// A long list scrolls inside a box of this height instead of pushing the page down.
const SCROLL_HEIGHT = 520;
// All the text of an entry (values only, not the names of its keys), for filtering.
const textOf = (value) =>
  value && typeof value === "object"
    ? Object.values(value).map(textOf).join(" ")
    : value == null
    ? ""
    : String(value);

// From this many entries on, a `filterLabel` field shows its "filter" box.
const FILTER_FROM = 8;

/**
 * The entries of a long list in a scrolling box. Chevrons and a fade at the edges
 * tell there is more above or below; clicking a chevron scrolls a page.
 */
const ScrollBox = ({ children, watch }) => {
  const box = useRef();
  const [edges, setEdges] = useState({ top: false, bottom: false });
  const measure = () => {
    const el = box.current;
    if (!el) return;
    setEdges({
      top: el.scrollTop > 4,
      bottom: el.scrollHeight - el.scrollTop - el.clientHeight > 4,
    });
  };
  // The content (not only the scroll position) decides whether there is more to see.
  useEffect(measure, [watch]);
  const page = (direction) =>
    box.current.scrollBy({ top: direction * box.current.clientHeight * 0.8, behavior: "smooth" });
  const chevron = (name, edge, direction, label) =>
    edges[edge] && (
      <button
        type="button"
        className={`scroll-hint ${edge}`}
        aria-label={label}
        onClick={() => page(direction)}
        style={{
          position: "absolute",
          [edge]: 0,
          left: 0,
          right: 0,
          height: 28,
          border: 0,
          cursor: "pointer",
          color: "#555",
          background: `linear-gradient(to ${edge === "bottom" ? "top" : "bottom"}, rgba(255,255,255,0) 0%, rgba(255,255,255,.95) 90%)`,
        }}
      >
        <Icon name={name} fitted />
      </button>
    );
  return (
    <div style={{ position: "relative" }}>
      <div
        ref={box}
        onScroll={measure}
        style={{ maxHeight: SCROLL_HEIGHT, overflowY: "auto", paddingRight: 4 }}
      >
        {children}
      </div>
      {chevron("angle double up", "top", -1, i18next.t("Scroll up"))}
      {chevron("angle double down", "bottom", 1, i18next.t("Scroll down"))}
    </div>
  );
};

ScrollBox.propTypes = { children: PropTypes.node, watch: PropTypes.any };

/**
 * List of items edited in a modal (creators, contributors, licenses, funding).
 * The array is plain formData; what differs per field is passed in:
 *
 *  - renderItem(item) -> { header, description, icon }  (display of one entry)
 *  - Editor({ mode, initialValue, isEdit, onSubmit(item, {keepOpen}), onCancel })
 *    rendered inside the modal, returns its own content and actions
 *  - addButtons: [{ key, label, icon, mode }]  one "add" button per mode
 *  - modalTitle(mode, isEdit) -> string
 *  - filterLabel: when given, a long list gets a search box with this placeholder
 *    and a "shown / total" count; it matches on all the text of an entry
 *
 * A long list scrolls in a box of its own.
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
    filterLabel,
  } = props;
  const items = Array.isArray(formData) ? formData : [];
  // `index === null` adds a new entry; `generation` remounts the editor for
  // "save and add another".
  const [modal, setModal] = useState({ open: false, index: null, mode: null, generation: 0 });
  const [query, setQuery] = useState("");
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

  // Entries keep their index in the whole list, so edit, remove and move work while filtered.
  const showFilter = !!filterLabel && items.length >= FILTER_FROM;
  const needle = showFilter ? query.trim().toLowerCase() : "";
  const visible = items
    .map((item, i) => ({ item, i }))
    .filter(({ item }) => !needle || textOf(item).toLowerCase().includes(needle));
  const filtering = needle !== "";

  const isEdit = modal.index !== null;
  return (
    <>
      {showFilter && (
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: "0.5em" }}>
          <Input
            fluid
            icon="search"
            iconPosition="left"
            placeholder={filterLabel}
            value={query}
            onChange={(e, { value }) => setQuery(value)}
            style={{ flex: 1, maxWidth: 480 }}
          />
          <span className="text-muted" aria-live="polite">
            {visible.length} / {items.length}
          </span>
        </div>
      )}
      {items.length > 0 && (
        <ScrollBox watch={`${items.length}-${needle}`}>
        <List divided relaxed className="mb-10" style={{ marginTop: "1em" }}>
          {visible.length === 0 && (
            <List.Item>
              <em>{i18next.t("No matches.")}</em>
            </List.Item>
          )}
          {visible.map(({ item, i }) => {
            const { header, description, icon } = renderItem(item);
            const messages = collectMessages(errorSchema?.[i]);
            return (
              // eslint-disable-next-line react/no-array-index-key
              <List.Item key={i}>
                {!locked && (
                  <List.Content floated="right">
                    {items.length > 1 && !filtering && (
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
        </ScrollBox>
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
  // Placeholder of the filter box; without it the list is not filterable.
  filterLabel: PropTypes.string,
};

ModalArrayField.defaultProps = { editorProps: {} };
