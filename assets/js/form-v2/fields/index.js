// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import { CreatibutorsField } from "./CreatibutorsField";
import { FundingField } from "./FundingField";
import { LicensesField } from "./LicensesField";
import { PidField } from "./PidField";
import { SubjectsField } from "./SubjectsField";

// `ui:field` names used by the schema (see schema.js).
export const modalFields = {
  creatorsField: CreatibutorsField,
  licensesField: LicensesField,
  fundingField: FundingField,
  pidField: PidField,
  subjectsField: SubjectsField,
};
