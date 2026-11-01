// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useRef, useState } from "react";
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
import { countIssues } from "../serialization";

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

/** The classic look: two coloured buttons. */
const ClassicButtons = ({ active, disabled, canRestrict, onPublic, onRestricted }) => (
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

const protectionPropTypes = {
  active: PropTypes.bool.isRequired,
  disabled: PropTypes.bool,
  canRestrict: PropTypes.bool,
  onPublic: PropTypes.func.isRequired,
  onRestricted: PropTypes.func.isRequired,
};

ClassicButtons.propTypes = protectionPropTypes;

/** Public / Restricted: the modern look when `modern`, else the classic one. */
const ProtectionButtons = ({ modern = false, hints, canRestrict = true, ...props }) =>
  modern ? (
    <ChoiceCards canRestrict={canRestrict} hints={hints} {...props} />
  ) : (
    <ClassicButtons canRestrict={canRestrict} {...props} />
  );

ProtectionButtons.propTypes = {
  ...protectionPropTypes,
  modern: PropTypes.bool,
  hints: PropTypes.object,
};

/**
 * What the current settings mean: a tone (positive / warning / negative), a lock
 * icon, a short label for chips, and a title and sentence for messages.
 */
export const accessSummary = (access, metadataOnly, communityAccess) => {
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

  const summary = (tone, icon, short, title, text) => ({ tone, icon, short, title, text });

  if (fullyPublic) {
    return summary(
      "positive",
      "lock open",
      i18next.t("Public"),
      i18next.t("Public"),
      metadataOnly
        ? i18next.t("The record is publicly accessible.")
        : i18next.t("The record and files are publicly accessible.")
    );
  }
  if (fullEmbargo) {
    return summary(
      "warning",
      "lock",
      i18next.t("Embargoed"),
      i18next.t("Embargoed (full record)"),
      i18next.t(
        "On {{date}} the record will automatically be made publicly accessible. Until then, the record can only be accessed by users specified in the permissions.",
        { date }
      )
    );
  }
  if (fullyRestricted) {
    return summary(
      "negative",
      "lock",
      i18next.t("Restricted"),
      i18next.t("Restricted"),
      i18next.t("The record can only be accessed by users specified in the permissions.")
    );
  }
  if (restrictedFiles) {
    return summary(
      "warning",
      "lock",
      i18next.t("Files restricted"),
      i18next.t("Public with restricted files"),
      i18next.t(
        "The record is publicly accessible. The files can only be accessed by users specified in the permissions."
      )
    );
  }
  if (embargoedFiles) {
    return summary(
      "warning",
      "lock",
      i18next.t("Files embargoed"),
      i18next.t("Embargoed (files-only)"),
      i18next.t(
        "The record is publicly accessible. On {{date}} the files will automatically be made publicly accessible. Until then, the files can only be accessed by users specified in the permissions.",
        { date }
      )
    );
  }
  return null;
};

const AccessMessage = ({ access, metadataOnly, communityAccess }) => {
  const summary = accessSummary(access, metadataOnly, communityAccess);
  if (!summary) return null;
  return (
    <Message icon visible {...{ [summary.tone]: true }}>
      <Icon name={summary.icon} />
      <Message.Content>
        <Message.Header>{summary.title}</Message.Header>
        {summary.text}
      </Message.Content>
    </Message>
  );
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

/** The access settings as the form shows them (public until chosen otherwise). */
const useAccessInfo = () => {
  const { formData, editor } = useDeposit();
  const access = getIn(formData, "access") || {};
  const community = editor.selectedCommunity;
  return {
    access,
    // What the form shows when nothing was chosen yet: public.
    shown: { record: "public", files: "public", ...access },
    metadataOnly: !formData.files?.enabled,
    communityAccess:
      (community && community.is_ghost !== true && community.access?.visibility) || "public",
  };
};

/** The status message (lock, title, sentence), e.g. for the publish modals. */
export const AccessStatus = () => {
  const { shown, metadataOnly, communityAccess } = useAccessInfo();
  return <AccessMessage access={shown} metadataOnly={metadataOnly} communityAccess={communityAccess} />;
};

/** A small lock chip with the current visibility; `onClick` takes the user to the card. */
export const AccessChip = ({ onClick }) => {
  const { shown, metadataOnly, communityAccess } = useAccessInfo();
  const summary = accessSummary(shown, metadataOnly, communityAccess);
  if (!summary) return null;
  return (
    <button
      type="button"
      className={`md-lock ${summary.tone}`}
      title={summary.text}
      onClick={onClick}
    >
      <Icon name={summary.icon} />
      {summary.short}
    </button>
  );
};

AccessChip.propTypes = { onClick: PropTypes.func };

export const AccessCard = ({ modern = false }) => {
  const { setFormData, record, issues, permissions, restriction } = useDeposit();
  const { access, shown, metadataOnly, communityAccess } = useAccessInfo();
  // Modern look: a summary row, the controls open on request (or when there is something to fix).
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef();
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  const hasIssues = countIssues(issues, ["access"]) > 0;
  useEffect(() => {
    if (hasIssues) setOpen(true);
  }, [hasIssues]);
  const announce = (text) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 6000);
  };
  const label = (text) => (modern ? <div className="md-vis-label">{text}</div> : text);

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

  // Full record, then files only (Public / Restricted each).
  const controls = (
    <>
      {showRecordAccess && (
        <>
          {label(i18next.t("Full record"))}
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
            onPublic={() => {
              if (access.record === "restricted") {
                announce(i18next.t("Everyone will be able to see this record."));
              }
              update((a) => ({ ...a, record: "public", embargo: { active: false } }));
            }}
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
              {label(i18next.t("Files only"))}
              <ProtectionButtons
                active={access.files === "public"}
                modern={modern}
                hints={{
                  public: i18next.t("Anyone can download the files"),
                  restricted: i18next.t("Only people you give access to"),
                }}
                onPublic={() => {
                  if (access.files !== "public") {
                    announce(i18next.t("Everyone will be able to download the files."));
                  }
                  update((a) => ({ ...a, files: "public", embargo: { active: false } }));
                }}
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
    </>
  );

  const message = (
    <AccessMessage access={shown} metadataOnly={metadataOnly} communityAccess={communityAccess} />
  );
  const embargo = (
    <EmbargoOptions
      access={shown}
      communityAccess={communityAccess}
      metadataOnly={metadataOnly}
      update={update}
    />
  );

  if (modern) {
    const summary = accessSummary(shown, metadataOnly, communityAccess);
    const tone = summary?.tone || "positive";
    return (
      <div className={`md-card md-vis ${tone}`} id="visibility-section">
        <div className="md-vis-row">
          {/* Keyed by the state: the badge pops again whenever the visibility changes. */}
          <span className="md-vis-badge" key={summary?.title}>
            <Icon name={summary?.icon || "lock open"} />
          </span>
          <div className="md-vis-text">
            <div className="md-vis-caption">
              <Icon name="shield" /> {i18next.t("Visibility")}
            </div>
            <strong>{summary?.title}</strong>
            <span>{summary?.text}</span>
          </div>
          <Button
            basic
            size="small"
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            content={open ? i18next.t("Done") : i18next.t("Change")}
          />
        </div>
        {notice && <div className="md-vis-notice">{notice}</div>}
        {open && (
          <div className="md-vis-editor">
            {controls}
            <Divider hidden className="rel-mb-1" />
            {embargo}
          </div>
        )}
      </div>
    );
  }

  return (
    <Card fluid className="access-right" id="visibility-section">
      <Form.Field required>
        <Card.Content>
          <Card.Header>
            <FieldLabel icon="shield" label={i18next.t("Visibility")} />
          </Card.Header>
        </Card.Content>
        <Card.Content>
          {controls}
          <Divider hidden />
          {message}
          <Divider hidden />
        </Card.Content>
        <Card.Content>
          <Card.Header as={Header} size="tiny">
            {i18next.t("Options")}
          </Card.Header>
        </Card.Content>
        <Card.Content extra>
          {embargo}
        </Card.Content>
      </Form.Field>
    </Card>
  );
};

AccessCard.propTypes = { modern: PropTypes.bool };
