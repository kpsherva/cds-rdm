// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import axios from "axios";

// Thin client over the RDM drafts API. Same endpoints and headers as the stock
// RDMDepositApiClient, but no serializer: callers pass/receive API-shaped data
// (see serialization.js).

const client = axios.create({
  withCredentials: true,
  xsrfCookieName: "csrftoken",
  xsrfHeaderName: "X-CSRFToken",
  headers: {
    "Content-Type": "application/json",
    Accept: "application/vnd.inveniordm.v1+json",
  },
});

const PARAMS = { expand: 1 };

/**
 * Resolves to `{ data, errors }` for any response the backend produced
 * (validation errors come back with HTTP 200/400 and an `errors` list) and
 * rejects with `{ message, errors, status }` for transport/server failures.
 */
const call = async (request) => {
  try {
    const response = await request();
    return { data: response.data || {}, errors: response.data?.errors || [] };
  } catch (error) {
    const body = error.response?.data;
    if (body?.errors?.length) return { data: body, errors: body.errors, failed: true };
    throw {
      message: body?.message || error.message || "Request failed",
      errors: [],
      status: error.response?.status,
    };
  }
};

// File transfers use the files API directly: they reject on any failure (the
// caller shows the message), and report progress.
const OCTET_STREAM = { "Content-Type": "application/octet-stream" };

const filesApi = {
  // Registers the file on the draft; resolves to its entry (with the
  // `content` and `commit` links).
  init: async (filesUrl, file) => {
    const response = await client.post(filesUrl, [
      { key: file.name, size: file.size, transfer: { type: "L" } },
    ]);
    const entry = response.data.entries.find(
      (e) => e.key.normalize() === file.name.normalize()
    );
    if (!entry) throw new Error(`File ${file.name} was not registered`);
    return entry;
  },
  upload: (contentUrl, file, onProgress, signal) =>
    client.put(contentUrl, file, {
      headers: OCTET_STREAM,
      signal,
      onUploadProgress: (e) => e.total && onProgress(Math.floor((e.loaded / e.total) * 100)),
    }),
  commit: async (commitUrl) => (await client.post(commitUrl, {})).data,
  remove: (links) => client.delete(links.self),
  // New versions can start from the previous version's files.
  importFromPrevious: async (draftLinks) =>
    (await client.post(`${draftLinks.self}/actions/files-import`, {})).data,
};

export const createDepositApi = ({ createUrl = "/api/records" } = {}) => ({
  files: filesApi,
  create: (payload) => call(() => client.post(createUrl, payload, { params: PARAMS })),
  read: (links) => call(() => client.get(links.self, { params: PARAMS })),
  save: (payload, links) => call(() => client.put(links.self, payload, { params: PARAMS })),
  publish: (links) => call(() => client.post(links.publish, {}, { params: PARAMS })),
  remove: (links) => call(() => client.delete(links.self)),
  // Persistent identifiers: `links.reserve_<type>` reserves (POST) or discards (DELETE)
  reservePID: (links, type) =>
    call(() => client.post(links[`reserve_${type}`], {}, { params: PARAMS })),
  discardPID: (links, type) =>
    call(() => client.delete(links[`reserve_${type}`], { params: PARAMS })),
  // Review requests (community submissions)
  createOrUpdateReview: (links, communityId) =>
    call(() =>
      client.put(links.review, {
        receiver: { community: communityId },
        type: "community-submission",
      })
    ),
  deleteReview: (links) => call(() => client.delete(links.review)),
  submitReview: (links, comment) =>
    call(() =>
      client.post(
        links["submit-review"],
        comment ? { payload: { content: comment, format: "html" } } : {}
      )
    ),
});
