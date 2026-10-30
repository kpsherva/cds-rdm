// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React from "react";
import PropTypes from "prop-types";
import { Header, Placeholder } from "semantic-ui-react";

const ROWS = 4;

const ResultsPlaceholder = () => (
  <Placeholder fluid aria-busy="true">
    {Array.from({ length: ROWS }, (_, i) => (
      // eslint-disable-next-line react/no-array-index-key
      <Placeholder.Header key={i} className="mb-15">
        <Placeholder.Line length="long" />
        <Placeholder.Line length="medium" />
      </Placeholder.Header>
    ))}
  </Placeholder>
);

/**
 * Results area of the search modals: a skeleton until the first response
 * (and while a new search has nothing to show yet), the previous results
 * dimmed while refreshing, an empty message otherwise. The fixed minimum
 * height keeps the modal from resizing as results arrive.
 */
export const SearchResults = ({ searched, loading, count, emptyMessage, children }) => {
  let content;
  if (!searched || (loading && count === 0)) content = <ResultsPlaceholder />;
  else if (count === 0) {
    content = (
      <Header as="h4" color="grey">
        {emptyMessage}
      </Header>
    );
  } else content = <div style={{ opacity: loading ? 0.5 : 1 }}>{children}</div>;
  return (
    <div className="mt-10" style={{ minHeight: "22em" }}>
      {content}
    </div>
  );
};

SearchResults.propTypes = {
  searched: PropTypes.bool.isRequired,
  loading: PropTypes.bool.isRequired,
  count: PropTypes.number.isRequired,
  emptyMessage: PropTypes.string.isRequired,
  children: PropTypes.node,
};
