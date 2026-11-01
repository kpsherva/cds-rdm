// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Image } from "react-invenio-forms";
import { Button, Icon, Label } from "semantic-ui-react";
import { CommunitySelector } from "../form-v2/CommunityHeader";
import { AccessCard, AccessChip } from "../form-v2/fields/AccessCard";
import { FilesSection } from "../form-v2/fields/FilesSection";
import { buildFormModel } from "../form-v2/schema";
import { Section } from "../form-v2/Section";
import { SectionMenu, fieldAnchor, jumpTo, labelAt, FILES_SECTION_ID } from "../form-v2/SectionMenu";
import { countIssues } from "../form-v2/serialization";
import { swallow } from "../form-v2/controls";
import { DeleteCard, PublishArea, ShareArea, getStatus } from "../form-v2/Sidebar";
import { DepositProvider, useDeposit } from "../form-v2/state";
import { locate, missingEssentials, splitSections } from "./steps";
import { injectStyles } from "./styles";

const PLACEHOLDER = "/static/images/square-placeholder.png";

// --- pieces -----------------------------------------------------------------

const TopBar = ({ blocked, onVisibility }) => {
  const { record, formData, editor, actionState, save, preview } = useDeposit();
  const status = getStatus(record.status, editor.ui.requireDeletionForDeclinedDraft);
  const title = formData.metadata?.title || record.metadata?.title;
  const heading = record.is_published
    ? i18next.t("Edit upload")
    : record.versions?.index > 1
    ? i18next.t("New version")
    : i18next.t("New upload");
  const busy = actionState !== null;
  return (
    <div className="md-topbar">
      <Icon name="upload" color="blue" />
      <span className="md-title">{heading}</span>
      <span className="md-subtitle">{title || i18next.t("Untitled")}</span>
      <span className={`md-chip ${status.color}`}>{status.title}</span>
      <span className="md-spacer" />
      <div className="md-actions">
        <AccessChip onClick={onVisibility} />
        <Button
          basic
          size="small"
          icon="save"
          labelPosition="left"
          content={i18next.t("Save")}
          disabled={busy}
          loading={actionState === "saving"}
          onClick={swallow(() => save("saving"))}
        />
        <Button
          basic
          size="small"
          icon="eye"
          labelPosition="left"
          content={i18next.t("Preview")}
          disabled={busy}
          loading={actionState === "previewing"}
          onClick={swallow(preview)}
        />
        <ShareArea />
        <PublishArea fluid={false} disabled={blocked} />
      </div>
    </div>
  );
};

TopBar.propTypes = { blocked: PropTypes.bool, onVisibility: PropTypes.func };

/** "Community" card: the selected community with Select / Change / Remove. */
const CommunityCard = () => {
  const { editor, config, record, permissions, setCommunity } = useDeposit();
  const { ui } = editor;
  const community = editor.selectedCommunity;
  if (config?.hide_community_selection || !ui.showCommunityHeader) return null;
  const disabled = (!!record.id && !permissions?.can_manage) || ui.disableCommunitySelectionButton;
  return (
    <div className="md-card" id="community-section">
      <h3>{i18next.t("Community")}</h3>
      <div className="md-hint">
        {community
          ? i18next.t("Your upload will be submitted to this community.")
          : i18next.t("Select the community where you want to submit your record.")}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {community && (
          <>
            <Image
              rounded
              style={{ width: 32, height: 32 }}
              src={community.links?.logo || PLACEHOLDER}
              fallbackSrc={PLACEHOLDER}
            />
            <strong>{community.metadata?.title}</strong>
          </>
        )}
        <span style={{ flex: 1 }} />
        {ui.showCommunitySelectionButton && (
          <>
            <CommunitySelector
              renderTrigger={(open) => (
                <Button
                  primary
                  size="small"
                  type="button"
                  disabled={disabled}
                  onClick={open}
                  content={community ? i18next.t("Change") : i18next.t("Select a community")}
                />
              )}
            />
            {community && (
              <Button
                basic
                size="small"
                type="button"
                icon="close"
                disabled={disabled}
                onClick={() => setCommunity(null)}
                content={i18next.t("Remove")}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};

const longestLabel = (model, field, errorLabels) => {
  if (errorLabels[field]) return errorLabels[field];
  const parts = field.split(".");
  for (let n = parts.length; n > 0; n -= 1) {
    const prefix = parts.slice(0, n).join(".");
    const title = errorLabels[prefix] || labelAt(model.schema, prefix);
    if (title) return title;
  }
  return field;
};

/** Right panel: what is wrong, with a link to each field. */
const FeedbackPanel = ({ model, onJump }) => {
  const { issues, message, config } = useDeposit();
  const errorLabels = config?.custom_fields?.error_labels || {};
  const errors = issues.filter((i) => i.severity === "error");
  const others = issues.filter((i) => i.severity !== "error");
  const list = (items) => (
    <ul>
      {items.map((i) => (
        <li key={i.field} onClick={() => onJump(i.field)}>
          <strong>{longestLabel(model, i.field, errorLabels)}</strong>: {i.messages.join(" ")}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="md-card md-feedback">
      <h3>
        <Icon name="info circle" color="blue" />
        {i18next.t("Form feedback")}
      </h3>
      {message && <div style={{ color: "#dc2626" }}>{message}</div>}
      {!errors.length && !others.length && !message && (
        <div className="md-hint">
          {i18next.t("Nothing to report. Problems found when saving are listed here.")}
        </div>
      )}
      {errors.length > 0 && (
        <>
          <Label size="tiny" color="red">
            {errors.length} {i18next.t("errors")}
          </Label>
          {list(errors)}
        </>
      )}
      {others.length > 0 && (
        <>
          <Label size="tiny" color="orange" className="mt-10">
            {others.length} {i18next.t("warnings")}
          </Label>
          {list(others)}
        </>
      )}
    </div>
  );
};

FeedbackPanel.propTypes = { model: PropTypes.object.isRequired, onJump: PropTypes.func.isRequired };

const StepsBar = ({ steps, step, onStep, essentialsDone }) => {
  const { issues } = useDeposit();
  const errors = issues.filter((i) => i.severity === "error");
  return (
    <div className="md-steps">
      {steps.map((s, i) => {
        const count = countIssues(errors, s.paths);
        const done = i < step || (i === 0 && essentialsDone && count === 0);
        return (
          <button
            key={s.key}
            type="button"
            className={`md-step ${i === step ? "active" : ""} ${done ? "done" : ""}`}
            // Step 2 opens once the essentials are filled in.
            disabled={i > 0 && !essentialsDone}
            onClick={() => onStep(i)}
          >
            <span className="md-step-num">{done ? <Icon name="check" fitted /> : i + 1}</span>
            <span className="md-step-label">
              {s.label}
              <small>{s.hint}</small>
            </span>
            {count > 0 && (
              <Label circular color="red" size="tiny">
                {count}
              </Label>
            )}
          </button>
        );
      })}
    </div>
  );
};

StepsBar.propTypes = {
  steps: PropTypes.array.isRequired,
  step: PropTypes.number.isRequired,
  onStep: PropTypes.func.isRequired,
  essentialsDone: PropTypes.bool,
};

// --- page -------------------------------------------------------------------

function Page({ model, multi, allowEmptyFiles, useUppy }) {
  const { formData, setFormData, extraErrors, issues } = useDeposit();
  useEffect(injectStyles, []);

  const [step, setStep] = useState(0);
  const steps = useMemo(() => {
    if (!multi) return null;
    const [one, two] = splitSections(model.sections, {
      restLabel: i18next.t("More basic information"),
    });
    const pathsOf = (sections) => sections.flatMap((s) => s.paths);
    return [
      {
        key: "essentials",
        label: i18next.t("Essentials"),
        hint: i18next.t("Files, access, community, title, creators"),
        sections: one,
        paths: [...pathsOf(one), "files", "access"],
      },
      {
        key: "details",
        label: i18next.t("Details"),
        hint: i18next.t("The rest of the metadata"),
        sections: two,
        paths: pathsOf(two),
      },
    ];
  }, [multi, model]);

  const missing = useMemo(
    () => (multi ? missingEssentials(formData, (s) => i18next.t(s)) : []),
    [multi, formData]
  );
  const essentialsDone = missing.length === 0;
  // Publishing waits for the essentials in the two-step form.
  const blocked = multi && !essentialsDone;

  const visibleSections = steps ? steps[step].sections : model.sections;
  const menuModel = useMemo(
    () => ({ ...model, sections: visibleSections }),
    [model, visibleSections]
  );

  // Jump to a field, switching step first when it lives in the other one
  // (step 2 stays locked until the essentials are filled in).
  const onJump = useCallback(
    (field) => {
      const target = locate(field, steps, model.sections);
      const changesStep =
        !!steps && target.step !== step && (target.step === 0 || essentialsDone);
      if (changesStep) setStep(target.step);
      // A step that has just changed needs a moment to render its sections.
      setTimeout(
        () =>
          jumpTo(
            target.sectionId || FILES_SECTION_ID,
            target.anchorPath ? fieldAnchor(target.anchorPath) : undefined
          ),
        changesStep ? 120 : 0
      );
    },
    [steps, step, essentialsDone, model]
  );

  // The lock chip takes you to the Visibility card (step 1 in the two-step form).
  const showVisibility = () => {
    if (steps && step !== 0) setStep(0);
    setTimeout(() => jumpTo("visibility-section"), steps && step !== 0 ? 120 : 0);
  };

  const showFiles = !multi || step === 0;
  // Visibility sits in the main column in both forms: its two columns need the width.
  const showAccessInMain = showFiles;

  // Community and Visibility are cards, not schema sections: add them to the menu.
  const { editor, config } = useDeposit();
  const hasCommunity = showFiles && !config?.hide_community_selection && editor.ui.showCommunityHeader;
  const menuBefore = useMemo(
    () => (hasCommunity ? [{ id: "community-section", label: i18next.t("Community") }] : []),
    [hasCommunity]
  );
  const menuAfter = useMemo(
    () => [
      {
        id: "visibility-section",
        label: i18next.t("Visibility"),
        paths: ["access"],
        track: showAccessInMain,
      },
    ],
    [showAccessInMain]
  );

  return (
    <div className="modern-deposit">
      <TopBar blocked={blocked} onVisibility={showVisibility} />
      <div className="md-body">
        <aside className="md-menu">
          <div className="md-sticky">
            <SectionMenu
              model={menuModel}
              includeFiles={showFiles}
              before={menuBefore}
              after={menuAfter}
            />
          </div>
        </aside>

        <main>
          {steps && <StepsBar steps={steps} step={step} onStep={setStep} essentialsDone={essentialsDone} />}
          {showFiles && <CommunityCard />}
          {showFiles && <FilesSection allowEmptyFiles={allowEmptyFiles} useUppy={useUppy} />}
          {showAccessInMain && <AccessCard modern />}
          {visibleSections.map((section) => (
            <Section
              key={section.id}
              section={section}
              model={model}
              formData={formData}
              setFormData={setFormData}
              extraErrors={extraErrors}
              issues={issues}
            />
          ))}
          {steps && (
            <div className="md-footer">
              {step > 0 && (
                <Button
                  type="button"
                  basic
                  icon="arrow left"
                  labelPosition="left"
                  content={i18next.t("Back")}
                  onClick={() => setStep(step - 1)}
                />
              )}
              <span className="md-spacer" />
              {step === 0 && !essentialsDone && (
                <span className="md-needs">
                  {i18next.t("To continue, fill in")}:{" "}
                  {missing.map((m, i) => (
                    <React.Fragment key={m.path}>
                      {i > 0 && ", "}
                      <a onClick={() => onJump(m.path)}>{m.label}</a>
                    </React.Fragment>
                  ))}
                </span>
              )}
              {step < steps.length - 1 && (
                <Button
                  type="button"
                  primary
                  icon="arrow right"
                  labelPosition="right"
                  disabled={!essentialsDone}
                  content={i18next.t("Next")}
                  onClick={() => {
                    setStep(step + 1);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              )}
            </div>
          )}
        </main>

        <aside>
          <div className="md-sticky">
            <FeedbackPanel model={model} onJump={onJump} />
            <DeleteCard />
          </div>
        </aside>
      </div>
    </div>
  );
}

Page.propTypes = {
  model: PropTypes.object.isRequired,
  multi: PropTypes.bool,
  allowEmptyFiles: PropTypes.bool,
  useUppy: PropTypes.bool,
};

/**
 * The form with the "modern" styling. `multi` splits it into two steps
 * (essentials, then the rest of the metadata). Same state, schema and fields as
 * form-v2: only the layout and the styling differ.
 */
export function DepositFormV3({
  record,
  preselectedCommunity,
  files,
  filesLocked,
  groupsEnabled,
  restriction,
  recordDeletion,
  fileModification,
  allowEmptyFiles,
  useUppy = false,
  multi = false,
  config,
  permissions,
}) {
  const model = useMemo(() => buildFormModel(config, { t: (s) => i18next.t(s) }), [config]);
  return (
    <DepositProvider
      record={record}
      preselectedCommunity={preselectedCommunity}
      files={files}
      filesLocked={filesLocked}
      groupsEnabled={groupsEnabled}
      restriction={restriction}
      recordDeletion={recordDeletion}
      fileModification={fileModification}
      config={config}
      permissions={permissions}
    >
      <Page model={model} multi={multi} allowEmptyFiles={allowEmptyFiles} useUppy={useUppy} />
    </DepositProvider>
  );
}

DepositFormV3.propTypes = {
  record: PropTypes.object.isRequired,
  preselectedCommunity: PropTypes.object,
  files: PropTypes.object,
  filesLocked: PropTypes.bool,
  groupsEnabled: PropTypes.bool,
  restriction: PropTypes.object,
  recordDeletion: PropTypes.object,
  fileModification: PropTypes.object,
  allowEmptyFiles: PropTypes.bool,
  useUppy: PropTypes.bool,
  multi: PropTypes.bool,
  config: PropTypes.object.isRequired,
  permissions: PropTypes.object,
};

DepositFormV3.defaultProps = { permissions: {} };
