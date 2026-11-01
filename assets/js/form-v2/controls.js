// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useState } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Button, Checkbox, Form, Icon, Message, Modal } from "semantic-ui-react";
import { DepositStatus } from "./editorState";
import { AccessStatus } from "./fields/AccessCard";
import { useDeposit } from "./state";
// The CDS terms-of-service checkbox. It is shared with the stock modals
// (assets/js/components/deposit/overrides/PublishModal.js) so it is defined once.
import { parameters as cdsPublishParameters } from "../components/deposit/overrides/PublishModal";

const EXTRA_CHECKBOXES = cdsPublishParameters.extraCheckboxes || [];

// Runs an action whose failure is already shown through the form state.
export const swallow = (fn) => () => fn().catch(() => {});

/** Checkboxes that must all be ticked before the modal can be confirmed. */
const Confirmations = ({ items, checked, onChange }) =>
  items.map(({ key, text }) => (
    <Form.Field key={key} id={`${key}-checkbox`}>
      <Checkbox
        label={{ children: text }}
        checked={!!checked[key]}
        onChange={(e, { checked: value }) => onChange({ ...checked, [key]: value })}
      />
    </Form.Field>
  ));

Confirmations.propTypes = {
  items: PropTypes.array.isRequired,
  checked: PropTypes.object.isRequired,
  onChange: PropTypes.func.isRequired,
};

const ExtraContent = ({ html }) =>
  // The text only ever comes from backend configuration (`publish_modal_extra`).
  html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : null;

const extraConfirmations = EXTRA_CHECKBOXES.map(({ fieldPath, text }) => ({
  key: fieldPath,
  text,
}));

function PublishModal({ open, onClose, onConfirm, label }) {
  const { config, preview } = useDeposit();
  const [checked, setChecked] = useState({});
  const ready = extraConfirmations.every(({ key }) => checked[key]);
  return (
    <Modal open={open} onClose={onClose} size="small" closeIcon closeOnDimmerClick={false}>
      <Modal.Header>{i18next.t("Are you sure you want to publish this record?")}</Modal.Header>
      <Modal.Content>
        <AccessStatus />
        <Message visible warning>
          <p>
            <Icon name="warning sign" />{" "}
            {i18next.t(
              "Once the record is published you will no longer be able to change the files in the upload! However, you will still be able to update the record's metadata later."
            )}
          </p>
        </Message>
        <Form>
          <Confirmations items={extraConfirmations} checked={checked} onChange={setChecked} />
        </Form>
        <ExtraContent html={config?.publish_modal_extra} />
      </Modal.Content>
      <Modal.Actions>
        <Button floated="left" onClick={onClose} content={i18next.t("Cancel")} />
        <Button
          type="button"
          icon="eye"
          labelPosition="left"
          onClick={swallow(preview)}
          content={i18next.t("Preview")}
        />
        <Button
          positive
          name="publish"
          disabled={!ready}
          onClick={() => {
            onClose();
            onConfirm();
          }}
          content={label}
        />
      </Modal.Actions>
    </Modal>
  );
}

PublishModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
  label: PropTypes.string.isRequired,
};

function SubmitReviewModal({ open, onClose, onConfirm, community, directPublish }) {
  const { config } = useDeposit();
  const [checked, setChecked] = useState({});
  const [comment, setComment] = useState("");
  const title = community?.metadata?.title;

  const texts = directPublish
    ? {
        header: i18next.t("Publish to community"),
        warning: i18next.t("Before publishing to the community, please read and check the following:"),
        submit: i18next.t("Publish record to community"),
        after: i18next.t(
          "Your upload will be immediately published in '{{communityTitle}}'. You will no longer be able to change the files in the upload! However, you will still be able to update the record's metadata later.",
          { communityTitle: title }
        ),
      }
    : {
        header: i18next.t("Submit for review"),
        warning: i18next.t("Before requesting review, please read and check the following:"),
        submit: i18next.t("Submit record for review"),
        after: i18next.t(
          "If your upload is accepted by the community curators, it will be immediately published. Before that, you will still be able to modify metadata and files of this upload."
        ),
      };

  const items = [
    {
      key: "acceptAccessToRecord",
      text: i18next.t(
        "The '{{communityTitle}}' curators will have access to view and edit your upload's metadata and files.",
        { communityTitle: title }
      ),
    },
    { key: "acceptAfterPublishRecord", text: texts.after },
    ...extraConfirmations,
  ];
  const ready = items.every(({ key }) => checked[key]);

  return (
    <Modal open={open} onClose={onClose} size="small" closeIcon closeOnDimmerClick={false}>
      <Modal.Header>{texts.header}</Modal.Header>
      <Modal.Content>
        <AccessStatus />
        <Message visible warning>
          <p>
            <Icon name="warning sign" />
            {texts.warning}
          </p>
        </Message>
        <Form>
          <Confirmations items={items} checked={checked} onChange={setChecked} />
          {!directPublish && (
            <Form.TextArea
              label={i18next.t("Message to curators (optional)")}
              value={comment}
              onChange={(e, { value }) => setComment(value)}
            />
          )}
          <ExtraContent html={config?.publish_modal_extra} />
        </Form>
      </Modal.Content>
      <Modal.Actions>
        <Button floated="left" onClick={onClose} content={i18next.t("Cancel")} />
        <Button
          name="submitReview"
          positive={directPublish}
          primary={!directPublish}
          disabled={!ready}
          onClick={() => {
            onClose();
            onConfirm({ reviewComment: comment });
          }}
          content={texts.submit}
        />
      </Modal.Actions>
    </Modal>
  );
}

SubmitReviewModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onConfirm: PropTypes.func.isRequired,
  community: PropTypes.object,
  directPublish: PropTypes.bool,
};

export const PublishButton = ({
  label = i18next.t("Publish"),
  withoutCommunity = false,
  fluid = true,
  disabled = false,
}) => {
  const { actionState, publish, filesBusy } = useDeposit();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        fluid={fluid}
        positive
        type="button"
        name="publish"
        icon="upload"
        labelPosition="left"
        disabled={actionState !== null || filesBusy || disabled}
        loading={actionState === "publishing"}
        onClick={() => setOpen(true)}
        content={label}
      />
      {open && (
        <PublishModal
          open
          label={label}
          onClose={() => setOpen(false)}
          onConfirm={swallow(() => publish({ withoutCommunity }))}
        />
      )}
    </>
  );
};

PublishButton.propTypes = {
  label: PropTypes.string,
  withoutCommunity: PropTypes.bool,
  fluid: PropTypes.bool,
  disabled: PropTypes.bool,
};

export const SubmitReviewButton = ({ fluid = true, disabled = false }) => {
  const { actionState, submitReview, editor, record, permissions, filesBusy } = useDeposit();
  const [open, setOpen] = useState(false);
  const { directPublish, community } = {
    directPublish: editor.ui.showDirectPublishButton,
    community: editor.selectedCommunity,
  };
  const submitted = record.status === DepositStatus.IN_REVIEW;
  const label = directPublish
    ? i18next.t("Publish to community")
    : submitted
    ? i18next.t("Submitted for review")
    : i18next.t("Submit for review");
  // An existing draft can only be submitted by someone who manages it.
  const notAllowed = !!record.id && !permissions?.can_manage;
  return (
    <>
      <Button
        fluid={fluid}
        type="button"
        name="SubmitReview"
        icon="upload"
        labelPosition="left"
        positive={directPublish}
        primary={!directPublish}
        disabled={
          notAllowed ||
          disabled ||
          editor.ui.disableSubmitForReviewButton ||
          actionState !== null ||
          filesBusy
        }
        loading={actionState === "submitting-review"}
        onClick={() => setOpen(true)}
        content={label}
      />
      {open && (
        <SubmitReviewModal
          open
          community={community}
          directPublish={directPublish}
          onClose={() => setOpen(false)}
          onConfirm={(values) => swallow(() => submitReview(values))()}
        />
      )}
    </>
  );
};

SubmitReviewButton.propTypes = { fluid: PropTypes.bool, disabled: PropTypes.bool };

/** Delete draft / discard a new version / discard changes of a published record. */
export const DeleteButton = () => {
  const { actionState, remove, record } = useDeposit();
  const [open, setOpen] = useState(false);
  const isPublished = !!record.is_published;
  const isVersion = record.versions?.index > 1;

  let label = i18next.t("Delete");
  let question = i18next.t("Are you sure you want to delete this draft?");
  if (isPublished) {
    label = i18next.t("Discard changes");
    question = i18next.t("Are you sure you want to discard the changes to this draft?");
  } else if (isVersion) {
    label = i18next.t("Discard version");
    question = i18next.t("Are you sure you want to delete this new version?");
  }
  const color = isPublished ? "warning" : "negative";

  return (
    <>
      <Button
        fluid
        type="button"
        className={color}
        icon={isPublished ? "close" : "trash alternate outline"}
        labelPosition="left"
        disabled={!record.id || actionState !== null}
        loading={actionState === "deleting"}
        onClick={() => setOpen(true)}
        content={label}
      />
      <Modal open={open} onClose={() => setOpen(false)} size="tiny">
        <Modal.Content>{question}</Modal.Content>
        <Modal.Actions>
          <Button floated="left" onClick={() => setOpen(false)} content={i18next.t("Cancel")} />
          <Button
            className={color}
            icon="trash alternate outline"
            onClick={() => {
              setOpen(false);
              swallow(remove)();
            }}
            content={label}
          />
        </Modal.Actions>
      </Modal>
    </>
  );
};
