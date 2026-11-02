// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useMemo } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { Container, Grid } from "semantic-ui-react";
import { SectionMenu } from "./SectionMenu";
import { Section } from "./Section";
import { FilesSection } from "./fields/FilesSection";
import { CommunityHeader } from "./CommunityHeader";
import { Feedback, Sidebar } from "./Sidebar";
import { DepositProvider, useDeposit } from "./state";
import { ConditionalContext, ConditionalNotice, useConditional } from "./conditional/useConditional";
import { buildFormModel } from "./schema";

function Layout({ model: baseModel, allowEmptyFiles, useUppy, menu, conditional }) {
  const { formData, setFormData, extraErrors, issues } = useDeposit();
  // `?form=conditional`: sections reorder, prefill and become mandatory by what is entered.
  const { model, value: conditionalValue } = useConditional(baseModel, conditional);
  return (
    <ConditionalContext.Provider value={conditionalValue}>
    <CommunityHeader />
    {/* With the menu the page gets wider: menu | form | actions. */}
    <Container
      id="rdm-deposit-form"
      className="rel-mt-1"
      fluid={menu}
      style={menu ? { padding: "0 2rem" } : undefined}
    >
      <Feedback />
      <ConditionalNotice />
      <Grid className="mt-25">
        {/* With the menu: 2 (margin) | 2 (menu) | 6 (form) | 3 (actions). */}
        {menu && <Grid.Column only="computer" computer={2} />}
        {menu && (
          <Grid.Column only="computer" computer={2}>
            <div style={{ position: "sticky", top: 20 }}>
              <SectionMenu model={model} />
            </div>
          </Grid.Column>
        )}
        <Grid.Column mobile={16} tablet={16} computer={menu ? 6 : 11}>
          <FilesSection allowEmptyFiles={allowEmptyFiles} useUppy={useUppy} />
          {model.sections.map((section) => (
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
        </Grid.Column>
        <Grid.Column mobile={16} tablet={16} computer={menu ? 3 : 5}>
          {/* CSS sticky: the browser pins it while the column scrolls past
              (semantic's <Sticky> repositions with JS on scroll and jumps). */}
          <div style={{ position: "sticky", top: 20 }}>
            <Sidebar />
          </div>
        </Grid.Column>
      </Grid>
    </Container>
    </ConditionalContext.Provider>
  );
}

Layout.propTypes = {
  model: PropTypes.object.isRequired,
  allowEmptyFiles: PropTypes.bool,
  useUppy: PropTypes.bool,
  menu: PropTypes.bool,
  conditional: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
};

export function DepositFormV2({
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
  menu = false,
  conditional = false,
  config,
  permissions,
}) {
  const model = useMemo(() => {
    const built = buildFormModel(config, { t: (s) => i18next.t(s) });
    if (built.skipped.length) {
      // Custom fields whose ui_widget has no schema mapping yet.
      console.warn("form-v2: custom fields not rendered", built.skipped);
    }
    return built;
  }, [config]);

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
      <Layout
        model={model}
        allowEmptyFiles={allowEmptyFiles}
        useUppy={useUppy}
        menu={menu}
        conditional={conditional}
      />
    </DepositProvider>
  );
}

DepositFormV2.propTypes = {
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
  menu: PropTypes.bool,
  conditional: PropTypes.oneOfType([PropTypes.bool, PropTypes.string]),
  config: PropTypes.object.isRequired,
  permissions: PropTypes.object,
};

DepositFormV2.defaultProps = { permissions: {} };
