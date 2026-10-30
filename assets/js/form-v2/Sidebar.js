// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useContext } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Button, Card, Grid, Icon, Message, Popup } from "semantic-ui-react";
import { RecordDeletion } from "@js/invenio_app_rdm/components/RecordDeletion";
import { ShareButton } from "@js/invenio_app_rdm/landing_page/ShareOptions/ShareButton";
import { DepositStatus } from "./editorState";
import { CommunitySelector } from "./CommunityHeader";
import { AccessCard } from "./fields/AccessCard";
import { DeleteButton, PublishButton, SubmitReviewButton } from "./controls";
import { ConditionalContext } from "./conditional/useConditional";
import { useDeposit } from "./state";

// Status box, Save, Preview, Publish / Submit for review, a minimal Visibility
// card and Delete / Discard changes. Share, embargo and community selection
// come later (see the plan).

// Same markup (and so the same theme styles) as the stock DepositStatusBox.
export const getStatus = (status, requireDeletion) => {
  switch (status) {
    case DepositStatus.IN_REVIEW:
      return {
        color: "warning",
        title: i18next.t("In review"),
        message: i18next.t(
          "Community curators will review your upload. Once accepted, it will be published."
        ),
      };
    case DepositStatus.DECLINED:
      return {
        color: "negative",
        title: i18next.t("Declined"),
        message: requireDeletion
          ? i18next.t(
              "The request to submit this upload to the community was declined. Please discard this version and create a new one with the feedback from the review."
            )
          : i18next.t("The request to submit this upload to the community was declined."),
      };
    case DepositStatus.EXPIRED:
      return {
        color: "expired",
        title: i18next.t("Expired"),
        message: i18next.t("The request to submit this upload to the community has expired."),
      };
    case DepositStatus.PUBLISHED:
      return {
        color: "positive",
        title: i18next.t("Published"),
        message: i18next.t("Your upload is published."),
      };
    case DepositStatus.DRAFT_WITH_REVIEW:
      return {
        color: "neutral",
        title: i18next.t("Draft"),
        message: i18next.t(
          "Once your upload is complete, you can submit it for review to the community curators."
        ),
      };
    case DepositStatus.NEW_VERSION_DRAFT:
      return {
        color: "neutral",
        title: i18next.t("New version draft"),
        message: i18next.t("Once your upload is complete, you can publish it."),
      };
    case DepositStatus.NEW_VERSION_DRAFT_WITH_REVIEW:
      return {
        color: "neutral",
        title: i18next.t("New version draft"),
        message: i18next.t(
          "Once your upload is complete, you can submit it for review to the community curators."
        ),
      };
    default:
      return {
        color: "neutral",
        title: i18next.t("Draft"),
        message: i18next.t(
          "Once your upload is complete, you can publish or submit it for review to the community curators."
        ),
      };
  }
};

const StatusBox = () => {
  const { record, editor } = useDeposit();
  const status = getStatus(record.status, editor.ui.requireDeletionForDeclinedDraft);
  const inReview = record.status === DepositStatus.IN_REVIEW;
  const review = record.parent?.review ?? record.review;
  return (
    <Grid verticalAlign="middle">
      <Grid.Row centered className={`pt-5 pb-5 ${status.color}`}>
        <Grid.Column width={inReview ? 8 : 16} textAlign={inReview ? "left" : "center"}>
          <span>{status.title}</span>
          <Popup trigger={<Icon className="ml-10" name="info circle" />} content={status.message} />
        </Grid.Column>
        {inReview && review?.id && (
          <Grid.Column width={8} textAlign="right">
            <Button
              href={`/me/requests/${review.id}`}
              target="_blank"
              icon="external alternate"
              content={i18next.t("View request")}
              size="mini"
              className="transparent"
              title={i18next.t("Opens in new tab")}
            />
          </Grid.Column>
        )}
      </Grid.Row>
    </Grid>
  );
};

export const ShareArea = () => {
  const { record, permissions, groupsEnabled, files, formData } = useDeposit();
  // Stock: only for new drafts or users who manage the draft.
  if (record.id && !permissions?.can_manage) return null;
  const filesMissing = !!formData.files?.enabled && Object.keys(files).length === 0;
  return (
    <ShareButton
      disabled={!record.id || filesMissing}
      record={record}
      permissions={permissions || {}}
      groupsEnabled={!!groupsEnabled}
    />
  );
};

const ActionsCard = () => {
  const { actionState, save, preview } = useDeposit();
  // The conditional demo blocks publishing while mandatory fields are empty.
  const blocked = (useContext(ConditionalContext)?.missing?.length || 0) > 0;
  const busy = actionState !== null;
  // Failures are shown through `message` in state; swallow the rejection here.
  const run = (fn) => () => fn().catch(() => {});
  return (
    <Card fluid>
      <Card.Content>
        <StatusBox />
      </Card.Content>
      <Card.Content>
        <Grid relaxed>
          <Grid.Column computer={8} mobile={16} className="pb-0 left-btn-col">
            <Button
              fluid
              icon="save"
              labelPosition="left"
              content={i18next.t("Save draft")}
              disabled={busy}
              loading={actionState === "saving"}
              onClick={run(() => save("saving"))}
            />
          </Grid.Column>
          <Grid.Column computer={8} mobile={16} className="pb-0 right-btn-col">
            <Button
              fluid
              icon="eye"
              labelPosition="left"
              content={i18next.t("Preview")}
              disabled={busy}
              loading={actionState === "previewing"}
              onClick={run(preview)}
            />
          </Grid.Column>
          <Grid.Column width={16} className="pt-10">
            <PublishArea disabled={blocked} />
            {blocked && (
              <p className="text-muted mt-5">
                <Icon name="info circle" />
                {i18next.t("Fill in the required fields to publish.")}
              </p>
            )}
          </Grid.Column>
          <Grid.Column width={16} className="pt-0">
            <ShareArea />
          </Grid.Column>
        </Grid>
      </Card.Content>
    </Card>
  );
};

// Which button publishes depends on the draft's community review state.
export const PublishArea = ({ fluid = true, disabled = false }) => {
  const { editor } = useDeposit();
  if (editor.ui.showSubmitForReviewButton) {
    return <SubmitReviewButton fluid={fluid} disabled={disabled} />;
  }
  if (editor.ui.showChangeCommunityButton) {
    return (
      <>
        <CommunitySelector
          renderTrigger={(open) => (
            <Button fluid={fluid} type="button" className="mb-10" onClick={open}>
              {i18next.t("Change community")}
            </Button>
          )}
        />
        <PublishButton
          label={i18next.t("Publish without community")}
          withoutCommunity
          fluid={fluid}
          disabled={disabled}
        />
      </>
    );
  }
  return <PublishButton fluid={fluid} disabled={disabled} />;
};

PublishArea.propTypes = { fluid: PropTypes.bool, disabled: PropTypes.bool };

export const Feedback = () => {
  const { issues, message, config } = useDeposit();
  const labels = config?.custom_fields?.error_labels || {};
  const errors = issues.filter((i) => i.severity === "error");
  if (!message && !errors.length) return null;
  return (
    <Message negative>
      <Message.Header>
        {message || i18next.t("There are fields that need your attention")}
      </Message.Header>
      {errors.length > 0 && (
        <Message.List>
          {errors.map((i) => (
            <Message.Item key={i.field}>
              {labels[i.field] || i.field}: {i.messages.join(" ")}
            </Message.Item>
          ))}
        </Message.List>
      )}
    </Message>
  );
};

export const DeleteCard = () => {
  const { record, permissions, recordDeletion, config } = useDeposit();
  if (!permissions?.can_delete_draft) return null;
  return (
    <Card fluid>
      <Card.Content>
        <Grid relaxed>
          <Grid.Column width={16}>
            <DeleteButton />
          </Grid.Column>
          {record.is_published && recordDeletion?.enabled && (
            <Grid.Column width={16} className="pt-0">
              <RecordDeletion
                record={record}
                permissions={permissions}
                recordDeletion={recordDeletion}
                options={config.vocabularies?.deletion_request_removal_reasons || []}
                disabled={!recordDeletion.allowed}
              />
            </Grid.Column>
          )}
        </Grid>
      </Card.Content>
    </Card>
  );
};

export const Sidebar = () => (
  <>
    <ActionsCard />
    <AccessCard />
    <DeleteCard />
  </>
);
