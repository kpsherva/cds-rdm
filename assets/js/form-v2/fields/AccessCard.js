// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { FieldLabel } from "react-invenio-forms";
import {
  Button,
  Card,
  Checkbox,
  Divider,
  Form,
  Header,
  Icon,
  Input,
  List,
  Message,
  Popup,
  TextArea,
} from "semantic-ui-react";
import { useDeposit } from "../state";
import { getIn, setIn } from "../slices";

// The Visibility card: who can see the record and its files, and embargoes.
// Same rules as the stock AccessRightField (and its components), on the
// `access` part of the form data:
//   access: { record, files, embargo: { active, until, reason } }

const formatDate = (iso) => {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString(i18next.language, { dateStyle: "long" })
    : "???";
};

// A published record can only be restricted during the grace period, unless
// the instance allows it at any time (stock `MetadataAccess`).
const canRestrictRecord = (record, { allow, gracePeriod }) => {
  if (!allow && record?.created && record.access?.record !== "restricted" && record.is_published) {
    const end = new Date(record.created);
    end.setDate(end.getDate() + (gracePeriod || 0));
    return end >= new Date();
  }
  return true;
};

/** The modern look: two selectable cards instead of the green/red buttons. */
const ChoiceCards = ({ active, disabled, canRestrict, onPublic, onRestricted, hints }) => {
  const card = (key, icon, title, hint, selected, off, onClick) => (
    <button
      type="button"
      key={key}
      className={`md-choice ${selected ? "selected" : ""} ${key}`}
      disabled={off}
      aria-pressed={selected}
      onClick={onClick}
    >
      <Icon name={icon} />
      <span>
        <strong>{title}</strong>
        <small>{hint}</small>
      </span>
    </button>
  );
  return (
    <div className="md-choices">
      {card("public", "globe", i18next.t("Public"), hints.public, active, disabled, onPublic)}
      {card(
        "restricted",
        "lock",
        i18next.t("Restricted"),
        canRestrict
          ? hints.restricted
          : i18next.t("Can not be changed to restricted anymore. Contact support."),
        !active,
        !canRestrict,
        onRestricted
      )}
    </div>
  );
};

ChoiceCards.propTypes = {
  active: PropTypes.bool.isRequired,
  disabled: PropTypes.bool,
  canRestrict: PropTypes.bool,
  onPublic: PropTypes.func.isRequired,
  onRestricted: PropTypes.func.isRequired,
  hints: PropTypes.object.isRequired,
};

const ProtectionButtons = ({
  active,
  disabled,
  canRestrict = true,
  onPublic,
  onRestricted,
  modern = false,
  hints,
}) =>
  modern ? (
    <ChoiceCards
      active={active}
      disabled={disabled}
      canRestrict={canRestrict}
      onPublic={onPublic}
      onRestricted={onRestricted}
      hints={hints}
    />
  ) : (
  <>
    {!canRestrict && (
      <Popup
        trigger={<Icon className="right-floated" name="question circle outline" />}
        content={i18next.t(
          "Record visibility can not be changed to restricted anymore. Please contact support if you still need to make these changes."
        )}
      />
    )}
    <Button.Group widths="2">
      <Button
        type="button"
        className={active ? "positive" : ""}
        active={active}
        disabled={disabled}
        onClick={onPublic}
      >
        {i18next.t("Public")}
      </Button>
      <Button
        type="button"
        className={!active ? "negative" : ""}
        active={!active}
        disabled={!canRestrict}
        onClick={onRestricted}
      >
        {i18next.t("Restricted")}
      </Button>
    </Button.Group>
  </>
  );

ProtectionButtons.propTypes = {
  modern: PropTypes.bool,
  hints: PropTypes.object,
  active: PropTypes.bool.isRequired,
  disabled: PropTypes.bool,
  canRestrict: PropTypes.bool,
  onPublic: PropTypes.func.isRequired,
  onRestricted: PropTypes.func.isRequired,
};

const AccessMessage = ({ access, metadataOnly, communityAccess }) => {
  const recordPublic = access.record === "public";
  const filesPublic = access.files === "public";
  const communityPublic = communityAccess === "public";
  const embargoActive = !!access.embargo?.active;

  const fullyRestricted = !communityPublic || (!recordPublic && !embargoActive);
  const fullyPublic = communityPublic && recordPublic && (metadataOnly || filesPublic);
  const embargoedFiles = embargoActive && !filesPublic && recordPublic;
  const restrictedFiles = !embargoActive && !filesPublic && recordPublic;
  const fullEmbargo = !recordPublic && embargoActive;
  const date = formatDate(access.embargo?.until);

  const message = (props, icon, header, content) => (
    <Message icon visible {...props}>
      <Icon name={icon} />
      <Message.Content>
        <Message.Header>{header}</Message.Header>
        {content}
      </Message.Content>
    </Message>
  );

  if (fullyPublic) {
    return message(
      { positive: true },
      "lock open",
      i18next.t("Public"),
      metadataOnly
        ? i18next.t("The record is publicly accessible.")
        : i18next.t("The record and files are publicly accessible.")
    );
  }
  if (fullEmbargo) {
    return message(
      { warning: true },
      "lock",
      i18next.t("Embargoed (full record)"),
      i18next.t(
        "On {{date}} the record will automatically be made publicly accessible. Until then, the record can only be accessed by users specified in the permissions.",
        { date }
      )
    );
  }
  if (fullyRestricted) {
    return message(
      { negative: true },
      "lock",
      i18next.t("Restricted"),
      i18next.t("The record can only be accessed by users specified in the permissions.")
    );
  }
  if (restrictedFiles) {
    return message(
      { warning: true },
      "lock",
      i18next.t("Public with restricted files"),
      i18next.t(
        "The record is publicly accessible. The files can only be accessed by users specified in the permissions."
      )
    );
  }
  if (embargoedFiles) {
    return message(
      { warning: true },
      "lock",
      i18next.t("Embargoed (files-only)"),
      i18next.t(
        "The record is publicly accessible. On {{date}} the files will automatically be made publicly accessible. Until then, the files can only be accessed by users specified in the permissions.",
        { date }
      )
    );
  }
  return null;
};

AccessMessage.propTypes = {
  access: PropTypes.object.isRequired,
  metadataOnly: PropTypes.bool,
  communityAccess: PropTypes.string.isRequired,
};

const EmbargoOptions = ({ access, communityAccess, metadataOnly, update }) => {
  const recordPublic = access.record === "public";
  const filesRestricted = !metadataOnly && access.files !== "public";
  const active = !!access.embargo?.active;
  const until = access.embargo?.until;
  const wasLifted = !active && !!until;
  // An embargo needs something to lift: restricted record or files.
  const enabled = communityAccess === "public" && (!recordPublic || filesRestricted);

  return (
    <List>
      <List.Item disabled={!enabled}>
        <List.Icon aria-hidden="false">
          <Checkbox
            id="access.embargo.active"
            disabled={!enabled}
            checked={active}
            // Unchecking forgets the date and reason, as in stock.
            onChange={() =>
              update((a) => ({ ...a, embargo: active ? { active: false } : { ...a.embargo, active: true } }))
            }
          />
        </List.Icon>
        <List.Content>
          <List.Header as="label" htmlFor="access.embargo.active">
            {i18next.t("Apply an embargo")} <Icon name="clock outline" />
          </List.Header>
          <List.Description>
            {i18next.t("Record or files protection must be restricted to apply an embargo.")}
          </List.Description>
          {active && (
            <Form as="div">
              <Divider hidden className="rel-mb-1" />
              <Form.Field required>
                <FieldLabel htmlFor="access.embargo.until" icon="calendar" label={i18next.t("Embargo until")} />
                <Input
                  id="access.embargo.until"
                  fluid
                  placeholder={i18next.t("YYYY-MM-DD")}
                  value={until || ""}
                  onChange={(e, { value }) =>
                    update((a) => ({ ...a, embargo: { ...a.embargo, until: value || undefined } }))
                  }
                />
              </Form.Field>
              <label className="helptext">{`${i18next.t("Format")}: ${i18next.t("YYYY-MM-DD")}`}</label>
              <Form.Field>
                <label htmlFor="access.embargo.reason">{i18next.t("Embargo reason")}</label>
                <TextArea
                  id="access.embargo.reason"
                  rows={2}
                  placeholder={i18next.t("Optionally, describe the reason for the embargo.")}
                  value={access.embargo?.reason || ""}
                  onChange={(e, { value }) =>
                    update((a) => ({ ...a, embargo: { ...a.embargo, reason: value || undefined } }))
                  }
                />
              </Form.Field>
            </Form>
          )}
          {wasLifted && (
            <>
              <Divider hidden />
              <p>{i18next.t("Embargo was lifted on {{date}}.", { date: formatDate(until) })}</p>
              {access.embargo?.reason && (
                <p>
                  <b>{i18next.t("Reason")}</b>: {access.embargo.reason}.
                </p>
              )}
            </>
          )}
        </List.Content>
      </List.Item>
    </List>
  );
};

EmbargoOptions.propTypes = {
  access: PropTypes.object.isRequired,
  communityAccess: PropTypes.string.isRequired,
  metadataOnly: PropTypes.bool,
  update: PropTypes.func.isRequired,
};

export const AccessCard = ({ modern = false }) => {
  const { formData, setFormData, record, editor, permissions, restriction } = useDeposit();
  const access = getIn(formData, "access") || {};
  const metadataOnly = !formData.files?.enabled;

  const community = editor.selectedCommunity;
  const communityAccess =
    (community && community.is_ghost !== true && community.access?.visibility) || "public";
  const publicCommunity = communityAccess === "public";
  const recordPublic = (access.record || "public") === "public";

  const update = (fn) =>
    setFormData((current) => setIn(current, "access", fn(getIn(current, "access") || {})));

  // A restricted community only takes restricted records.
  useEffect(() => {
    if (!publicCommunity && access.record !== "restricted") {
      update((a) => ({ ...a, record: "restricted", files: "restricted" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicCommunity, access.record]);

  const showRecordAccess = permissions?.can_manage_record_access !== false;
  const filesButtons = !metadataOnly && publicCommunity && recordPublic;

  return (
    <Card fluid className="access-right" id="visibility-section">
      <Form.Field required>
        <Card.Content>
          <Card.Header>
            <FieldLabel icon="shield" label={i18next.t("Visibility")} />
          </Card.Header>
        </Card.Content>
        <Card.Content>
          {/* Modern: controls on the left, the lock and its description on the right. */}
          <div className={modern ? "md-access-grid" : undefined}>
          <div>
          {showRecordAccess && (
            <>
              {i18next.t("Full record")}
              <ProtectionButtons
                active={recordPublic && publicCommunity}
                disabled={!publicCommunity}
                canRestrict={canRestrictRecord(record, restriction || {})}
                modern={modern}
                hints={{
                  public: i18next.t("Anyone can see the record and its files"),
                  restricted: i18next.t("Only people you give access to"),
                }}
                // Public again: the embargo is forgotten (it needs filling in anew).
                onPublic={() => update((a) => ({ ...a, record: "public", embargo: { active: false } }))}
                // A restricted record has restricted files; they come back as
                // restricted when the record is made public again.
                onRestricted={() => update((a) => ({ ...a, record: "restricted", files: "restricted" }))}
              />
              <Divider hidden />
            </>
          )}

          {metadataOnly ? (
            <Card.Meta>
              <em>{i18next.t("The record has no files.")}</em>
            </Card.Meta>
          ) : (
            <div>
              {filesButtons && (
                <>
                  {i18next.t("Files only")}
                  <ProtectionButtons
                    active={access.files === "public"}
                    modern={modern}
                    hints={{
                      public: i18next.t("Anyone can download the files"),
                      restricted: i18next.t("Only people you give access to"),
                    }}
                    onPublic={() =>
                      update((a) => ({ ...a, files: "public", embargo: { active: false } }))
                    }
                    onRestricted={() => update((a) => ({ ...a, files: "restricted" }))}
                  />
                </>
              )}
              {(!publicCommunity || !recordPublic) && (
                <Card.Description>
                  <em>{i18next.t("The full record is restricted.")}</em>
                </Card.Description>
              )}
              {publicCommunity && recordPublic && access.files !== "public" && (
                <Card.Description>
                  <em>{i18next.t("The files of this record are restricted.")}</em>
                </Card.Description>
              )}
            </div>
          )}
          </div>
          {modern ? (
            <div className="md-access-side">
              <AccessMessage
                access={{ record: "public", files: "public", ...access }}
                metadataOnly={metadataOnly}
                communityAccess={communityAccess}
              />
            </div>
          ) : (
            <>
              <Divider hidden />
              <AccessMessage
                access={{ record: "public", files: "public", ...access }}
                metadataOnly={metadataOnly}
                communityAccess={communityAccess}
              />
              <Divider hidden />
            </>
          )}
          </div>
        </Card.Content>
        <Card.Content>
          <Card.Header as={Header} size="tiny">
            {i18next.t("Options")}
          </Card.Header>
        </Card.Content>
        <Card.Content extra>
          <EmbargoOptions
            access={{ record: "public", files: "public", ...access }}
            communityAccess={communityAccess}
            metadataOnly={metadataOnly}
            update={update}
          />
        </Card.Content>
      </Form.Field>
    </Card>
  );
};

AccessCard.propTypes = { modern: PropTypes.bool };
