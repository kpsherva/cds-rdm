// This file is part of InvenioRDM
// Copyright (C) 2020-2025 CERN.
// Copyright (C) 2020-2022 Northwestern University.
// Copyright (C) 2022-2024 KTH Royal Institute of Technology.
//
// Invenio App RDM is free software; you can redistribute it and/or modify it
// under the terms of the MIT License; see LICENSE file for more details.

import React from "react";
import { createRoot } from "react-dom/client";
import { getInputFromDOM } from "@js/invenio_rdm_records";
import { RDMDepositForm } from "./RDMDepositForm";
import { DepositFormV2 } from "../../form-v2";
import { DepositFormV3 } from "../../form-v3";
import { OverridableContext, overrideStore } from "react-overridable";

const overriddenComponents = overrideStore.getAll();

// Prototype: the RJSF form (assets/js/form-v2) replaces the stock form. Append
// `?form=stock` to the URL to load the stock form for comparison.
const formParam = new URLSearchParams(window.location.search).get("form");
const useStockForm = formParam === "stock";
// `?form=menu`: the new form with a navigation menu on the left.
const withMenu = formParam === "menu";
// `?form=conditional`: the new form where the values entered change the form.
// `&rules=schema` takes the rules from JSON data checked with RJSF's validator
// (form-v2/conditional/rules.schema.js) instead of JS functions.
const conditional =
  formParam === "conditional"
    ? new URLSearchParams(window.location.search).get("rules") === "schema"
      ? "schema"
      : true
    : false;
// `?styling=modern`: the modern look (form-v3); with `&form=multi` in two steps.
const modern = new URLSearchParams(window.location.search).get("styling") === "modern";
const multiStep = formParam === "multi";

// Demo switch: the Uppy file picker in the new form. Flip the constant, or add
// `?uppy=1` / `?uppy=0` to the URL to override it for one visit.
const USE_UPPY = false;
const uppyParam = new URLSearchParams(window.location.search).get("uppy");
const useUppyInV2 = uppyParam === null ? USE_UPPY : uppyParam === "1";

const stockForm = (
  <RDMDepositForm
    record={getInputFromDOM("deposits-record")}
    preselectedCommunity={getInputFromDOM("deposits-draft-community")}
    files={getInputFromDOM("deposits-record-files")}
    config={getInputFromDOM("deposits-config")}
    useUppy={getInputFromDOM("deposits-use-uppy-ui")}
    permissions={getInputFromDOM("deposits-record-permissions")}
    filesLocked={getInputFromDOM("deposits-record-locked-files")}
    recordRestrictionGracePeriod={getInputFromDOM(
      "deposits-record-restriction-grace-period"
    )}
    allowRecordRestriction={getInputFromDOM("deposits-allow-record-restriction")}
    recordDeletion={getInputFromDOM("deposits-record-deletion")}
    fileModification={getInputFromDOM("deposits-file-modification")}
    groupsEnabled={getInputFromDOM("config-groups-enabled")}
    allowEmptyFiles={getInputFromDOM("records-resources-allow-empty-files")}
    isDoiRequired={getInputFromDOM("deposits-is-doi-required")}
  />
);

const formV2 = (
  <DepositFormV2
    record={getInputFromDOM("deposits-record")}
    preselectedCommunity={getInputFromDOM("deposits-draft-community")}
    files={getInputFromDOM("deposits-record-files")}
    filesLocked={getInputFromDOM("deposits-record-locked-files")}
    groupsEnabled={getInputFromDOM("config-groups-enabled")}
    restriction={{
      gracePeriod: getInputFromDOM("deposits-record-restriction-grace-period"),
      allow: getInputFromDOM("deposits-allow-record-restriction"),
    }}
    recordDeletion={getInputFromDOM("deposits-record-deletion")}
    fileModification={getInputFromDOM("deposits-file-modification")}
    allowEmptyFiles={getInputFromDOM("records-resources-allow-empty-files")}
    useUppy={useUppyInV2}
    menu={withMenu}
    conditional={conditional}
    config={getInputFromDOM("deposits-config")}
    permissions={getInputFromDOM("deposits-record-permissions")}
  />
);

const formV3 = (
  <DepositFormV3
    record={getInputFromDOM("deposits-record")}
    preselectedCommunity={getInputFromDOM("deposits-draft-community")}
    files={getInputFromDOM("deposits-record-files")}
    filesLocked={getInputFromDOM("deposits-record-locked-files")}
    groupsEnabled={getInputFromDOM("config-groups-enabled")}
    restriction={{
      gracePeriod: getInputFromDOM("deposits-record-restriction-grace-period"),
      allow: getInputFromDOM("deposits-allow-record-restriction"),
    }}
    recordDeletion={getInputFromDOM("deposits-record-deletion")}
    fileModification={getInputFromDOM("deposits-file-modification")}
    allowEmptyFiles={getInputFromDOM("records-resources-allow-empty-files")}
    useUppy={useUppyInV2}
    multi={multiStep}
    config={getInputFromDOM("deposits-config")}
    permissions={getInputFromDOM("deposits-record-permissions")}
  />
);

createRoot(document.getElementById("deposit-form")).render(
  <OverridableContext.Provider value={overriddenComponents}>
    {useStockForm ? stockForm : modern || multiStep ? formV3 : formV2}
  </OverridableContext.Provider>
);
