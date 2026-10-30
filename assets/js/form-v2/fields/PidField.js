// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useState } from "react";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { FieldLabel } from "react-invenio-forms";
import { Button, Form, Label, Popup, Radio } from "semantic-ui-react";
import { DepositStatus } from "../editorState";
import { useDeposit } from "../state";
import { collectMessages, makeChange } from "./helpers";

// The value of `pids.<scheme>` is `{identifier, provider, client}`. An
// identifier the user brings has provider "external" (unmanaged); one we
// reserve has the internal provider (managed).
const EXTERNAL = "external";

/** Where the radio starts: the saved value first, then the configured default. */
const initialChoice = (value, pid, required) => {
  if (value?.identifier) return value.provider === EXTERNAL ? "unmanaged" : "managed";
  if (value?.provider === EXTERNAL) return "unmanaged";
  if (pid.default_selected === "yes") return "unmanaged";
  if (pid.default_selected === "no") return "managed";
  return required ? "unmanaged" : "notneeded";
};

/**
 * Persistent identifier (DOI) field. Same options as the stock PIDField:
 *  - "Yes, I already have one": type an existing identifier (external)
 *  - "No, I need one": reserve one from the repository (managed)
 *  - "No, I don't need one": none (only when a DOI is optional)
 */
export const PidField = (props) => {
  const { formData: value, uiSchema, errorSchema, disabled, readonly } = props;
  const { pid, required } = uiSchema["ui:options"];
  const change = makeChange(props);
  const { record, actionState, reservePID, discardPID, setNoINeedDOI } = useDeposit();

  const [choice, setChoice] = useState(() => initialChoice(value, pid, required));

  // A managed DOI that is not reserved yet must block publishing (optional DOI).
  useEffect(() => {
    setNoINeedDOI(choice === "managed" && !required);
  }, [choice, required, setNoINeedDOI]);

  // The value can be set from outside (e.g. prefilled by a conditional rule).
  useEffect(() => {
    if (value?.provider === EXTERNAL && choice !== "unmanaged") setChoice("unmanaged");
  }, [value?.provider, choice]);

  const identifier = value?.identifier || "";
  const isExternal = value?.provider === EXTERNAL;
  const managedIdentifier = isExternal ? "" : identifier;
  const unmanagedIdentifier = isExternal ? identifier : "";

  const savedDoi = record?.pids?.[pid.scheme]?.identifier || "";
  const hasParentDoi = !!record?.parent?.pids?.[pid.scheme]?.identifier;
  const isPublishedEdit = record?.is_published === true;
  const alreadyPublished = [DepositStatus.PUBLISHED, DepositStatus.NEW_VERSION_DRAFT].includes(
    record?.status
  );

  const canBoth = pid.can_be_managed && pid.can_be_unmanaged;
  const busy = actionState !== null;
  const locked = disabled || readonly;

  // Backend-computed transitions limit what a published record may change to.
  const allowed = pid.optional_doi_transitions?.allowed_providers;
  const restricted = Array.isArray(allowed);
  const managedAllowed =
    !restricted || allowed.some((p) => !["external", "not_needed"].includes(p));

  const onChoice = (next) => {
    setChoice(next);
    if (next === "unmanaged") change({ identifier: "", provider: EXTERNAL });
    else change(undefined);
  };

  const radios = required
    ? [
        {
          key: "unmanaged",
          label: i18next.t("Yes, I already have one"),
          disabled: (isPublishedEdit || !!managedIdentifier) && !!(savedDoi || identifier),
        },
        {
          key: "managed",
          label: i18next.t("No, I need one"),
          disabled: (isPublishedEdit || !!managedIdentifier) && !!(savedDoi || identifier),
        },
      ]
    : [
        {
          key: "unmanaged",
          label: i18next.t("Yes, I already have one"),
          disabled: restricted && !allowed.includes("external"),
        },
        {
          key: "managed",
          label: i18next.t("No, I need one"),
          disabled: alreadyPublished
            ? !managedAllowed
            : !!savedDoi && choice === "managed",
        },
        {
          key: "notneeded",
          label: i18next.t("No, I don't need one"),
          disabled: restricted && !allowed.includes("not_needed"),
        },
      ];

  const nested = Object.entries(errorSchema || {})
    .filter(([key]) => key !== "__errors")
    .flatMap(([, node]) => collectMessages(node));

  const savedProvider = record?.pids?.[pid.scheme]?.provider;
  // A managed DOI of a published record cannot be discarded.
  const hasPublishedManagedDoi = isPublishedEdit && !!savedDoi && savedProvider !== EXTERNAL;
  const managedLocked = hasPublishedManagedDoi || (!required && restricted && !managedAllowed);

  return (
    <>
      <Form.Field required={required || hasParentDoi}>
        <FieldLabel htmlFor={`pids.${pid.scheme}`} icon="barcode" label={pid.field_label} />
      </Form.Field>

      {canBoth && (
        <Form.Group inline>
          <Form.Field>
            {i18next.t("Do you already have a {{pidLabel}} for this upload?", {
              pidLabel: pid.pid_label,
            })}
          </Form.Field>
          {radios.map(({ key, label, disabled: radioDisabled }) => {
            const radio = (
              <Form.Field key={key}>
                <Radio
                  label={label}
                  aria-label={label}
                  name={`pid-${pid.scheme}`}
                  disabled={locked || radioDisabled}
                  checked={choice === key}
                  onChange={() => onChoice(key)}
                />
              </Form.Field>
            );
            return radioDisabled && pid.optional_doi_transitions?.message ? (
              <Popup key={key} content={pid.optional_doi_transitions.message} trigger={radio} />
            ) : (
              radio
            );
          })}
        </Form.Group>
      )}

      {pid.can_be_managed && choice === "managed" && (
        <>
          <Form.Group inline>
            {managedIdentifier ? (
              <Form.Field>
                <label>{managedIdentifier}</label>
              </Form.Field>
            ) : (
              <Form.Field width={4}>
                <Form.Input disabled value="" placeholder={pid.pid_placeholder} width={16} />
              </Form.Field>
            )}
            <Form.Field>
              {managedIdentifier ? (
                <Popup
                  content={pid.btn_label_discard_pid}
                  trigger={
                    <span>
                      <Button
                        type="button"
                        size="mini"
                        icon="close"
                        disabled={locked || managedLocked || busy}
                        loading={actionState === "discarding-pid"}
                        onClick={() => discardPID(pid.scheme).catch(() => {})}
                      />
                    </span>
                  }
                />
              ) : (
                <Button
                  type="button"
                  size="mini"
                  className="positive"
                  disabled={locked || managedLocked || busy}
                  loading={actionState === "reserving-pid"}
                  onClick={() => reservePID(pid.scheme).catch(() => {})}
                  content={pid.btn_label_get_pid}
                />
              )}
            </Form.Field>
          </Form.Group>
          {pid.managed_help_text && <label className="helptext">{pid.managed_help_text}</label>}
        </>
      )}

      {pid.can_be_unmanaged && choice !== "managed" && (
        <>
          <Form.Field width={8}>
            <Form.Input
              width={16}
              disabled={locked || choice === "notneeded"}
              placeholder={pid.pid_placeholder}
              value={unmanagedIdentifier}
              onChange={(e, { value: v }) => change({ identifier: v, provider: EXTERNAL })}
            />
          </Form.Field>
          {pid.unmanaged_help_text && (
            <label className="helptext">{pid.unmanaged_help_text}</label>
          )}
        </>
      )}

      {nested.length > 0 && (
        <Label pointing prompt role="alert">
          {nested.join(" ")}
        </Label>
      )}
    </>
  );
};
