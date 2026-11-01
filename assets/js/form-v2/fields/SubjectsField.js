// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useMemo, useState } from "react";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import { FieldLabel } from "react-invenio-forms";
import { Dropdown, Form, Grid } from "semantic-ui-react";
import { makeChange, useRemoteSearch } from "./helpers";

// Vocabulary subjects are selected by `id`; free-text keywords by their text,
// told apart by this prefix in the dropdown value.
const FREE = "free:";

const valueOf = (subject) => subject.id || `${FREE}${subject.subject}`;

const toOption = (subject) => ({
  key: valueOf(subject),
  value: valueOf(subject),
  text: `${subject.id && subject.scheme ? `(${subject.scheme}) ` : ""}${
    subject.subject || subject.id
  }`,
});

/**
 * Keywords and subjects: search `/api/subjects` or add your own keyword.
 * Value: `[{id, subject, scheme}|{subject}]`.
 *
 * ui:options: `limitTo` (`[{text, value}]`, "all" first, as shipped by the
 * page). With more than one scheme a "Suggest from" select restricts the search
 * to one of them (`<scheme>:<query>`), like the stock field.
 */
export const SubjectsField = (props) => {
  const { formData, disabled, readonly, uiSchema, id } = props;
  const change = makeChange(props);
  const opts = uiSchema?.["ui:options"] || {};
  const limitOptions = opts.limitTo || [];
  // "all" is always there, so a choice exists with at least two schemes.
  const showSuggestFrom = limitOptions.length > 2;

  // `ui:options.scheme` restricts the search to one scheme from the start (stock `limitTo`).
  const [limitTo, setLimitTo] = useState(opts.scheme || "all");
  const [query, setQuery] = useState("");
  const { hits, loading, search } = useRemoteSearch("/api/subjects", { size: 20 });

  // Unlike languages the list is short enough to show before typing.
  useEffect(() => search(""), [search]);

  const current = Array.isArray(formData) ? formData : [];
  const options = useMemo(() => {
    const byValue = new Map();
    current.forEach((s) => byValue.set(valueOf(s), toOption(s)));
    hits.forEach((h) => byValue.set(h.id, toOption(h)));
    return [...byValue.values()];
  }, [current, hits, query]);

  // "all" searches everything; a scheme prefixes the query (`<scheme>:<query>`),
  // or filters on the scheme when there is no query yet.
  const suggest = (text, scheme = limitTo) => {
    if (scheme === "all" || !scheme) return search(text);
    return text ? search(`${scheme}:${text}`) : search("", { q: `scheme:"${scheme}"` });
  };

  const handleChange = (e, { value }) => {
    const known = new Set(options.map((o) => o.value));
    const next = value.map((v) => {
      // Typed-in keywords arrive as the raw text.
      if (!known.has(v) && !v.startsWith(FREE)) return { subject: v };
      if (v.startsWith(FREE)) return { subject: v.slice(FREE.length) };
      return current.find((s) => s.id === v) || hits.find((h) => h.id === v) || { id: v };
    });
    change(next.length ? next : undefined);
  };

  const label = <FieldLabel htmlFor={id} icon={opts.icon} label={props.schema?.title} />;

  const dropdown = (
    <Dropdown
      fluid
      selection
      multiple
      search={(list) => list}
      allowAdditions
      additionLabel={`${i18next.t("Add keyword")}: `}
      loading={loading}
      disabled={disabled || readonly}
      placeholder={i18next.t("Search for a subject by name")}
      noResultsMessage={
        i18next.t("No results found.")
      }
      options={options}
      value={current.map(valueOf)}
      onSearchChange={(e, { searchQuery }) => {
        setQuery(searchQuery);
        suggest(searchQuery);
      }}
      onChange={handleChange}
    />
  );

  if (!showSuggestFrom) {
    return (
      <>
        <Form.Field>{label}</Form.Field>
        {dropdown}
      </>
    );
  }

  return (
    <Grid>
      <Grid.Column mobile={16} computer={5}>
        <Form.Field>{label}</Form.Field>
        <Grid verticalAlign="middle" columns={2}>
          <Grid.Column>{i18next.t("Suggest from")}</Grid.Column>
          <Grid.Column>
            <Dropdown
              fluid
              selection
              aria-label={i18next.t("Suggest from")}
              options={limitOptions}
              value={limitTo}
              onChange={(e, { value }) => {
                setLimitTo(value);
                suggest(query, value);
              }}
            />
          </Grid.Column>
        </Grid>
      </Grid.Column>
      <Grid.Column mobile={16} computer={11}>
        {/* Keeps the select level with the one on the left. */}
        <Form.Field>
          <label className="mobile-hidden" aria-hidden="true">
            &nbsp;
          </label>
        </Form.Field>
        {dropdown}
      </Grid.Column>
    </Grid>
  );
};
