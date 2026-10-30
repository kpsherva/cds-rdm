// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import { modalFields } from "../fields";
import { fields } from "./fields";
import { templates } from "./templates";
import { widgets } from "./widgets";

export const theme = { fields: { ...fields, ...modalFields }, templates, widgets };
