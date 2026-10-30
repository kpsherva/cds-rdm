// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

/**
 * RJSF v6 needs the field's path with every change: without it the form
 * treats the value as the *root* data and replaces everything with it.
 * Custom `ui:field` components must call `change(value)` from this helper
 * instead of `props.onChange(value)`.
 */
export const makeChange = (props) => (value) =>
  props.onChange(value, props.fieldPathId?.path);

/** Localized values come as `{en: "..."}` (API) or already as a string. */
export const l10n = (value, locale = "en") =>
  typeof value === "string" ? value : value?.[locale] ?? value?.en ?? "";

/** All messages of an RJSF errorSchema subtree, nested ones included. */
export const collectMessages = (node) =>
  node
    ? [
        ...(node.__errors || []),
        ...Object.entries(node)
          .filter(([key]) => key !== "__errors")
          .flatMap(([, child]) => collectMessages(child)),
      ]
    : [];

const DEBOUNCE_MS = 300;
const cache = new Map();

/**
 * Debounced, cancellable, cached GET search against an Invenio API endpoint.
 * `search(query, extraParams)`; results land in `hits`.
 */
export const useRemoteSearch = (url, baseParams = {}) => {
  const [state, setState] = useState({ hits: [], total: 0, loading: false, searched: false });
  const timer = useRef(null);
  const controller = useRef(null);
  const paramsKey = JSON.stringify(baseParams);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      controller.current?.abort();
    },
    []
  );

  const search = useCallback(
    (query, extraParams = {}) => {
      clearTimeout(timer.current);
      setState((s) => (s.loading ? s : { ...s, loading: true }));
      timer.current = setTimeout(async () => {
        const params = {
          ...JSON.parse(paramsKey),
          ...extraParams,
          ...(query ? { suggest: query } : {}),
        };
        const key = `${url}|${JSON.stringify(params)}`;
        if (cache.has(key)) return setState({ ...cache.get(key), loading: false, searched: true });
        controller.current?.abort();
        controller.current = new AbortController();
        try {
          const { data } = await axios.get(url, {
            params,
            signal: controller.current.signal,
          });
          const result = { hits: data?.hits?.hits || [], total: data?.hits?.total || 0 };
          cache.set(key, result);
          setState({ ...result, loading: false, searched: true });
        } catch (error) {
          if (!axios.isCancel(error)) setState((s) => ({ ...s, loading: false, searched: true }));
        }
      }, DEBOUNCE_MS);
    },
    [url, paramsKey]
  );

  return { ...state, search };
};
