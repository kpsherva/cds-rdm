// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Dropdown } from "semantic-ui-react";
import { makeChange } from "../fields/helpers";
import { useDeposit } from "../state";

const DEBOUNCE_MS = 300;
const PAGE_SIZE = 20;
const cache = new Map();

const fieldId = (props) => props.idSchema?.$id ?? props.fieldPathId?.$id ?? props.name;

// `title_l10n` is the title already localized (a string); tolerate `{en: ...}` too.
const hitLabel = (hit, locale) =>
  (typeof hit.title_l10n === "object" ? hit.title_l10n?.[locale] ?? hit.title_l10n?.en : hit.title_l10n) ??
  hit.title?.[locale] ??
  hit.title?.en ??
  hit.name ??
  hit.id;

const toOption = (hit, locale) => ({
  key: hit.id,
  value: hit.id,
  text: hitLabel(hit, locale),
});

const asArray = (value) => (Array.isArray(value) ? value : value ? [value] : []);

/**
 * Select over a vocabulary; stores `{id}` (or `[{id}]`), which is what the API
 * wants, so no value conversion layer is needed.
 *
 * ui:options: multiple, clearable, search, autocompleteFrom (remote search
 * endpoint), sortBy, options (preloaded `[{id, title_l10n}]`; used instead of
 * the remote endpoint when present), placeholder, `preload: false` (a large
 * vocabulary: list nothing until the user types) and `noQueryMessage`.
 */
export const VocabularyField = (props) => {
  const { formData, uiSchema, disabled, readonly } = props;
  const change = makeChange(props);
  const opts = uiSchema?.["ui:options"] || {};
  const { config } = useDeposit();
  const locale = config?.current_locale || "en";
  const preloaded = opts.options?.length ? opts.options : null;
  const remote = !preloaded && opts.autocompleteFrom;

  const [hits, setHits] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const timer = useRef(null);
  const controller = useRef(null);

  const search = (query) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const key = `${opts.autocompleteFrom}|${opts.sortBy}|${query}`;
      if (cache.has(key)) return setHits(cache.get(key));
      controller.current?.abort();
      controller.current = new AbortController();
      setLoading(true);
      try {
        const { data } = await axios.get(opts.autocompleteFrom, {
          params: { suggest: query || undefined, size: PAGE_SIZE, sort: opts.sortBy },
          signal: controller.current.signal,
        });
        const result = data?.hits?.hits || [];
        cache.set(key, result);
        setHits(result);
        setLoading(false);
      } catch (error) {
        if (!axios.isCancel(error)) setLoading(false);
      }
    }, DEBOUNCE_MS);
  };

  useEffect(() => {
    if (remote && opts.preload !== false) search("");
    return () => {
      clearTimeout(timer.current);
      controller.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.autocompleteFrom]);

  // The current value must always be an option, otherwise the dropdown shows
  // nothing for it (e.g. before the remote search returns).
  const options = useMemo(() => {
    const byId = new Map();
    asArray(formData).forEach((v) => v?.id && byId.set(v.id, toOption(v, locale)));
    // Not preloaded: results belong to the query, nothing is listed without one.
    const listed = preloaded || (opts.preload === false && !query ? [] : hits);
    listed.forEach((h) => byId.set(h.id, toOption(h, locale)));
    return [...byId.values()];
  }, [formData, preloaded, hits, locale, query, opts.preload]);

  const selected = asArray(formData).map((v) => v.id);
  const handleChange = (e, { value }) => {
    if (opts.multiple) change(value.length ? value.map((id) => ({ id })) : undefined);
    else change(value ? { id: value } : undefined);
  };

  return (
    <Dropdown
      fluid
      selection
      id={fieldId(props)}
      multiple={!!opts.multiple}
      clearable={opts.clearable !== false}
      search={remote ? (list) => list : opts.search !== false}
      loading={loading}
      disabled={disabled || readonly}
      placeholder={opts.placeholder}
      noResultsMessage={
        opts.preload === false && !query && opts.noQueryMessage
          ? opts.noQueryMessage
          : undefined
      }
      options={options}
      value={opts.multiple ? selected : selected[0] ?? ""}
      onSearchChange={
        remote
          ? (e, { searchQuery }) => {
              setQuery(searchQuery);
              if (opts.preload !== false || searchQuery) search(searchQuery);
            }
          : undefined
      }
      onChange={handleChange}
    />
  );
};

/** Free text list (`MultiInput` custom fields): type a value and press Enter. */
export const TagsField = (props) => {
  const { formData, disabled, readonly } = props;
  const change = makeChange(props);
  const values = Array.isArray(formData) ? formData : [];
  return (
    <Dropdown
      fluid
      selection
      multiple
      search
      allowAdditions
      icon=""
      id={fieldId(props)}
      disabled={disabled || readonly}
      options={values.map((v) => ({ key: v, value: v, text: v }))}
      value={values}
      noResultsMessage={null}
      onChange={(e, { value }) => change(value.length ? value : undefined)}
      onAddItem={() => {}}
    />
  );
};

export const fields = {
  vocabularyField: VocabularyField,
  tagsField: TagsField,
};
