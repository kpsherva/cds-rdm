// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// The conditional demo (`?form=conditional`): rules.js holds the (mocked)
// rules, useConditional.js applies them to the form. Wired into the form by
// DepositFormV2.js (Layout), Sidebar.js (blocks Publish), Section.js (the
// required marker of a section) and index.js of the page (the URL parameter).
export * from "./rules";
export { SCHEMA_RULES } from "./rules.schema";
export { ConditionalContext, ConditionalNotice, useConditional } from "./useConditional";
