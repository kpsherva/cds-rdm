// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useState } from "react";
import { i18next } from "@translations/invenio_app_rdm/i18next";
// The modal's inner component has no Redux dependency (only the connected
// wrapper reads the memberships from the store), so the stock search and list
// items are reused as they are.
import { CommunitySelectionModalComponent } from "@js/invenio_rdm_records/src/deposit/components/CommunitySelectionModal/CommunitySelectionModal";
import { Image } from "react-invenio-forms";
import { Button, Container } from "semantic-ui-react";
import { useDeposit } from "./state";

const PLACEHOLDER = "/static/images/square-placeholder.png";

/**
 * The record as the selection modal needs it: restricted communities are only
 * selectable for restricted records, judged on the visibility currently set in
 * the form.
 */
const useModalRecord = () => {
  const { record, formData } = useDeposit();
  return { ...record, access: { ...record.access, record: formData.access?.record || record.access?.record } };
};

/** The community selection modal around a trigger button. */
export const CommunitySelector = ({ renderTrigger }) => {
  const { editor, config, setCommunity } = useDeposit();
  const [open, setOpen] = useState(false);
  const modalRecord = useModalRecord();
  return (
    <CommunitySelectionModalComponent
      modalOpen={open}
      onModalChange={setOpen}
      handleClose={() => setOpen(false)}
      onCommunityChange={(community) => {
        setCommunity(community);
        setOpen(false);
      }}
      userCommunitiesMemberships={config?.user_communities_memberships}
      chosenCommunity={editor.selectedCommunity}
      displaySelected
      record={modalRecord}
      trigger={renderTrigger(() => setOpen(true))}
    />
  );
};

/** "Uploading to <community>" bar with Select / Change / Remove. */
export const CommunityHeader = () => {
  const { editor, config, record, permissions, setCommunity } = useDeposit();
  const { ui } = editor;
  const community = editor.selectedCommunity;
  if (config?.hide_community_selection || !ui.showCommunityHeader) return null;

  // Existing drafts can only be moved by someone who manages them.
  const disabled = (!!record.id && !permissions?.can_manage) || ui.disableCommunitySelectionButton;

  return (
    <Container className="page-subheader-outer compact ml-0-mobile mr-0-mobile" fluid>
      <Container className="page-subheader">
        {community ? (
          <>
            <div className="page-subheader-element">
              <Image
                rounded
                className="community-header-logo"
                src={community.links?.logo || PLACEHOLDER}
                fallbackSrc={PLACEHOLDER}
              />
            </div>
            <div className="page-subheader-element flex align-items-center">
              {community.metadata?.title}
            </div>
          </>
        ) : (
          <div className="page-subheader-element">
            {i18next.t("Select the community where you want to submit your record.")}
          </div>
        )}
        <div className="community-header-element flex align-items-center rel-ml-1">
          {ui.showCommunitySelectionButton && (
            <>
              <CommunitySelector
                renderTrigger={(open) => (
                  <Button
                    className="community-header-button"
                    primary
                    size="mini"
                    name="setting"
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
                  size="mini"
                  type="button"
                  labelPosition="left"
                  icon="close"
                  className="community-header-button ml-5"
                  disabled={disabled}
                  onClick={() => setCommunity(null)}
                  content={i18next.t("Remove")}
                />
              )}
            </>
          )}
        </div>
      </Container>
    </Container>
  );
};
