// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// Single store for the form (replaces Formik + the deposit redux store):
//  - formData:  RJSF data, API-shaped
//  - record:    last draft returned by the backend (id, links, status, ...)
//  - issues:    backend errors/warnings, flat list
//  - extraErrors: blocking errors in the RJSF tree
//  - actionState: null | "saving" | "previewing" | "publishing" |
//                 "submitting-review" | "deleting" | "reserving-pid" | "discarding-pid"
//  - editor:    which publish buttons apply (see editorState.js)

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  useRef,
} from "react";
import PropTypes from "prop-types";
import { createDepositApi } from "./api";
import { computeEditorState } from "./editorState";
import {
  hasBlockingErrors,
  parseErrors,
  toFormData,
  toPayload,
} from "./serialization";

const DepositContext = createContext(null);

// Entries of the files API -> the form's file state, keyed by file name.
// `status`: "pending" (registered, not committed) | "uploading" | "completed" | "failed".
const toFileState = (entry) => ({
  name: entry.key,
  size: entry.size || 0,
  checksum: entry.checksum || "",
  mimetype: entry.mimetype,
  links: entry.links || {},
  status: entry.status || "completed",
  progress: entry.status === "completed" || !entry.status ? 100 : 0,
});

const toFilesMap = (entries = []) =>
  entries.reduce((acc, entry) => ({ ...acc, [entry.key]: toFileState(entry) }), {});

const initialState = ({ record, preselectedCommunity, files }) => {
  const { extraErrors, issues } = parseErrors(record.errors);
  return {
    record,
    // undefined: the draft's own community; null: none; object: chosen.
    community: preselectedCommunity || undefined,
    formData: toFormData(record),
    files: toFilesMap(files?.entries),
    extraErrors,
    issues,
    actionState: null,
    message: null,
    // The user chose "No, I need one" for an optional DOI (stock `noINeedDOI`):
    // publishing needs the DOI reserved first.
    noINeedDOI: false,
  };
};

const reducer = (state, action) => {
  switch (action.type) {
    case "FORM_CHANGED":
      return { ...state, formData: action.formData };
    // Functional update: sections are memoized, so they must merge their
    // slice into the *current* formData, never into a snapshot of it.
    case "FORM_UPDATED":
      return { ...state, formData: action.update(state.formData) };
    case "COMMUNITY_CHANGED": {
      // A restricted community only takes restricted records, so selecting
      // one makes a public record restricted (as the stock form does).
      let { formData } = state;
      const restricted = action.community?.access?.visibility === "restricted";
      const isPublic = (formData.access?.record || "public") === "public";
      if (restricted && isPublic) {
        formData = { ...formData, access: { record: "restricted", files: "restricted" } };
      }
      return { ...state, community: action.community, formData };
    }
    case "FILE_SET":
      return {
        ...state,
        files: {
          ...state.files,
          [action.name]: { ...state.files[action.name], ...action.patch },
        },
      };
    case "FILE_REMOVED": {
      const { [action.name]: removed, ...rest } = state.files;
      return { ...state, files: rest };
    }
    case "FILES_REPLACED":
      return { ...state, files: action.files };
    case "DOI_NEEDED":
      return { ...state, noINeedDOI: action.value };
    case "ACTION_STARTED":
      return { ...state, actionState: action.action, message: null };
    case "ACTION_FINISHED":
      return {
        ...state,
        // `keepBusy`: a multi-step action (save, then publish) is not done yet.
        actionState: action.keepBusy ? state.actionState : null,
        record: action.record ?? state.record,
        formData: action.formData ?? state.formData,
        extraErrors: action.extraErrors ?? state.extraErrors,
        issues: action.issues ?? state.issues,
        message: action.message ?? null,
      };
    default:
      return state;
  }
};

const scrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

const changeUrlAfterCreation = (draftUrl) => {
  if (draftUrl) window.history.replaceState(undefined, "", draftUrl);
};

const MAX_CONCURRENT_UPLOADS = 3;

// Runs `worker(item)` over `items`, at most `limit` at a time.
const runPool = async (items, limit, worker) => {
  const queue = [...items];
  const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await worker(queue.shift());
  });
  await Promise.all(runners);
};

/**
 * Keeps the draft's community review request in line with the selected
 * community (created when saving a draft for a community, removed when the
 * community was cleared). Resolves to the draft: re-read when it changed.
 */
const syncReview = async (api, current, data, community) => {
  const { actions } = computeEditorState(current, community);
  if (actions.shouldDeleteReview) await api.deleteReview(data.links);
  if (actions.shouldUpdateReview) await api.createOrUpdateReview(data.links, community.id);
  const changed = actions.shouldDeleteReview || actions.shouldUpdateReview;
  return changed ? (await api.read(data.links)).data : data;
};

export function DepositProvider({
  record,
  preselectedCommunity,
  files,
  filesLocked,
  groupsEnabled,
  restriction,
  recordDeletion,
  fileModification,
  config,
  permissions,
  children,
}) {
  const [state, dispatch] = useReducer(
    reducer,
    { record, preselectedCommunity, files },
    initialState
  );
  const api = useMemo(() => createDepositApi({ createUrl: config?.createUrl }), [config]);

  // Latest values for async handlers (the user can keep typing while a
  // request is in flight).
  const latest = useRef(state);
  latest.current = state;

  // Accepts a new value or an updater `(current) => next`.
  const setFormData = useCallback(
    (valueOrUpdate) =>
      typeof valueOrUpdate === "function"
        ? dispatch({ type: "FORM_UPDATED", update: valueOrUpdate })
        : dispatch({ type: "FORM_CHANGED", formData: valueOrUpdate }),
    []
  );

  /**
   * Saves (creates or updates) the draft. Resolves to
   * `{ record, issues, blocking }`, or rejects with a transport error after
   * putting the message in state.
   */
  const save = useCallback(
    async (
      action = "saving",
      { keepBusy = false, silent = false, community = latest.current.community } = {}
    ) => {
      dispatch({ type: "ACTION_STARTED", action });
      const sent = latest.current.formData;
      const { record: current } = latest.current;
      const payload = toPayload(sent, { locale: config?.default_locale });
      try {
        const response = current.id
          ? await api.save(payload, current.links)
          : await api.create(payload);
        const { errors } = response;
        let { data } = response;
        const { extraErrors, issues } = parseErrors(errors);
        if (!current.id && data.links?.self_html) changeUrlAfterCreation(data.links.self_html);

        data = await syncReview(api, current, data, community);

        // Keep what the user typed if they edited during the request or if the
        // backend rejected values (it does not store invalid metadata).
        const editedMeanwhile = latest.current.formData !== sent;
        const keepLocal = editedMeanwhile || issues.length > 0;
        const blocking = hasBlockingErrors(issues);
        dispatch({
          type: "ACTION_FINISHED",
          keepBusy: keepBusy && (silent || !blocking),
          record: { ...data, errors: undefined },
          formData: keepLocal ? { ...toFormData(data), ...sent } : toFormData(data),
          // `silent`: e.g. reserving a DOI saves an unfinished draft, whose
          // missing fields should not light up.
          extraErrors: silent ? undefined : extraErrors,
          issues: silent ? undefined : issues,
        });
        return { record: data, issues, blocking };
      } catch (error) {
        console.error("Error saving draft", error);
        dispatch({ type: "ACTION_FINISHED", message: error.message });
        scrollTop();
        throw error;
      }
    },
    [api, config]
  );

  const preview = useCallback(async () => {
    const { record: saved, blocking } = await save("previewing");
    // Warnings must not stop a preview; only errors do (as in the stock form).
    if (!blocking && saved.links?.record_html) {
      window.location = `${saved.links.record_html}?preview=1`;
    }
  }, [save]);

  // Shows the backend's answer to a failed publish/review: errors from the
  // validation of the whole record (the save only checks what it can store).
  const failWith = useCallback((errors, message) => {
    // Without field errors keep the ones already shown.
    const { extraErrors, issues } = errors.length ? parseErrors(errors) : {};
    dispatch({ type: "ACTION_FINISHED", extraErrors, issues, message });
    scrollTop();
  }, []);

  const setNoINeedDOI = useCallback((value) => dispatch({ type: "DOI_NEEDED", value }), []);

  // The user asked for a managed DOI but has not reserved it: stop before
  // saving (stock `doiReservationCheck`).
  const doiMissing = useCallback(
    (what) => {
      const { noINeedDOI, formData } = latest.current;
      const missing =
        config?.is_doi_required === false &&
        noINeedDOI &&
        !formData.pids?.doi?.identifier;
      if (missing) {
        failWith([
          {
            field: "pids.doi",
            messages: [`DOI is needed. You need to reserve a DOI before ${what}.`],
          },
        ]);
      }
      return missing;
    },
    [config, failWith]
  );

  const failFilesBusy = useCallback(
    () => failWith([], "Wait for the file uploads to finish before continuing."),
    [failWith]
  );

  // Runs `request(links)` after a save; redirects to `nextUrl(data)` on success.
  const saveThen = useCallback(
    async (action, request, nextUrl, saveOptions = {}) => {
      const { record: saved, blocking } = await save(action, { keepBusy: true, ...saveOptions });
      if (blocking) return scrollTop();
      try {
        const { data, errors, failed } = await request(saved.links);
        if (failed || errors.length) return failWith(errors);
        window.location.replace(nextUrl(data));
      } catch (error) {
        console.error(`Error while ${action}`, error);
        failWith([], error.message);
      }
    },
    [save, failWith]
  );

  const publish = useCallback(
    // `withoutCommunity`: drop the community (and its review request) first.
    async ({ withoutCommunity = false } = {}) => {
      if (filesBusy) return failFilesBusy();
      if (doiMissing("publishing")) return;
      if (withoutCommunity) dispatch({ type: "COMMUNITY_CHANGED", community: null });
      await saveThen(
        "publishing",
        (links) => api.publish(links),
        (data) => data.links.self_html,
        withoutCommunity ? { community: null } : {}
      );
    },
    [saveThen, api, doiMissing, filesBusy, failFilesBusy]
  );

  const submitReview = useCallback(
    async ({ reviewComment } = {}) => {
      if (filesBusy) return failFilesBusy();
      if (doiMissing("submitting for review")) return;
      await saveThen(
        "submitting-review",
        (links) => api.submitReview(links, reviewComment),
        (data) => data.links.next_html
      );
    },
    [saveThen, api, doiMissing, filesBusy, failFilesBusy]
  );

  // Reserve / discard a PID: saves the draft first (it needs an id and links),
  // then updates the record and the form's `pids` with the answer.
  const changePID = useCallback(
    async (action, request) => {
      let saved;
      try {
        ({ record: saved } = await save(action, { keepBusy: true, silent: true }));
        const { data, errors, failed } = await request(saved.links);
        if (failed || errors.length) return failWith(errors);
        dispatch({
          type: "ACTION_FINISHED",
          record: { ...data, errors: undefined },
          formData: { ...latest.current.formData, pids: data.pids || {} },
        });
      } catch (error) {
        console.error(`Error while ${action}`, error);
        failWith([], error.message);
      }
    },
    [save, failWith]
  );

  const reservePID = useCallback(
    (type) => changePID("reserving-pid", (links) => api.reservePID(links, type)),
    [changePID, api]
  );
  const discardPID = useCallback(
    (type) => changePID("discarding-pid", (links) => api.discardPID(links, type)),
    [changePID, api]
  );

  // Deletes the draft (or discards changes / a new version) and goes back to
  // the uploads dashboard, as the stock form does.
  const remove = useCallback(async () => {
    dispatch({ type: "ACTION_STARTED", action: "deleting" });
    try {
      const { failed, errors } = await api.remove(latest.current.record.links);
      if (failed) return failWith(errors);
      window.location.replace(config?.dashboard_routes?.uploads || "/uploads");
    } catch (error) {
      console.error("Error deleting draft", error);
      failWith([], error.message);
    }
  }, [api, config, failWith]);

  const setCommunity = useCallback(
    (community) => dispatch({ type: "COMMUNITY_CHANGED", community }),
    []
  );

  // --- files -------------------------------------------------------------
  // Uploads of the current page, to be able to cancel them.
  const uploads = useRef({});

  const setFile = useCallback(
    (name, patch) => dispatch({ type: "FILE_SET", name, patch }),
    []
  );

  const uploadOne = useCallback(
    async (filesUrl, file) => {
      const { name } = file;
      const controller = new AbortController();
      uploads.current[name] = controller;
      setFile(name, {
        name,
        size: file.size,
        status: "uploading",
        progress: 0,
        error: undefined,
        links: {},
      });
      let entry;
      try {
        entry = await api.files.init(filesUrl, file);
        setFile(name, { links: entry.links });
        await api.files.upload(
          entry.links.content,
          file,
          (progress) => setFile(name, { progress }),
          controller.signal
        );
        const done = await api.files.commit(entry.links.commit);
        setFile(name, { ...toFileState(done), status: "completed", progress: 100 });
      } catch (error) {
        if (controller.signal.aborted) {
          // Cancelled by the user: forget the file, on the server too.
          if (entry?.links) await api.files.remove(entry.links).catch(() => {});
          dispatch({ type: "FILE_REMOVED", name });
        } else {
          console.error("Error uploading file", name, error);
          setFile(name, {
            status: "failed",
            error: error.response?.data?.message || error.message || "Upload failed",
          });
        }
      } finally {
        delete uploads.current[name];
      }
    },
    [api, setFile]
  );

  // The draft must exist (and have a files link) before anything is uploaded.
  const uploadFiles = useCallback(
    async (list) => {
      let saved;
      try {
        ({ record: saved } = await save("saving", { silent: true }));
      } catch (error) {
        return; // the message is already shown
      }
      if (!saved.links?.files) return;
      await runPool(list, MAX_CONCURRENT_UPLOADS, (file) => uploadOne(saved.links.files, file));
    },
    [save, uploadOne]
  );

  const cancelUpload = useCallback((name) => uploads.current[name]?.abort(), []);

  const deleteFile = useCallback(
    async (name) => {
      const file = latest.current.files[name];
      try {
        if (file?.links?.self) await api.files.remove(file.links);
        dispatch({ type: "FILE_REMOVED", name });
        if (latest.current.formData.files?.default_preview === name) {
          setFormData((current) => ({
            ...current,
            files: { ...current.files, default_preview: undefined },
          }));
        }
      } catch (error) {
        console.error("Error deleting file", name, error);
        failWith([], error.response?.data?.message || error.message);
      }
    },
    [api, failWith, setFormData]
  );

  const importFiles = useCallback(async () => {
    try {
      const { record: saved } = await save("saving", { silent: true });
      const data = await api.files.importFromPrevious(saved.links);
      dispatch({ type: "FILES_REPLACED", files: toFilesMap(data.entries) });
    } catch (error) {
      console.error("Error importing files", error);
      failWith([], error.response?.data?.message || error.message);
    }
  }, [api, save, failWith]);

  // Anything not committed yet: publishing now would leave files out.
  const filesBusy = Object.values(state.files).some(
    (f) => f.status === "uploading" || f.status === "pending"
  );

  // The selected community: the draft's own, the preselected one or the one
  // chosen in the community header.
  const editor = useMemo(
    () => computeEditorState(state.record, state.community),
    [state.record, state.community]
  );

  const value = useMemo(
    () => ({
      ...state,
      editor,
      config,
      permissions,
      setFormData,
      save,
      preview,
      publish,
      submitReview,
      remove,
      reservePID,
      discardPID,
      setNoINeedDOI,
      setCommunity,
      filesLocked,
      groupsEnabled,
      restriction,
      recordDeletion,
      fileModification,
      filesBusy,
      uploadFiles,
      cancelUpload,
      deleteFile,
      importFiles,
    }),
    [
      state,
      editor,
      config,
      permissions,
      setFormData,
      save,
      preview,
      publish,
      submitReview,
      remove,
      reservePID,
      discardPID,
      setNoINeedDOI,
      setCommunity,
      filesLocked,
      groupsEnabled,
      restriction,
      recordDeletion,
      fileModification,
      filesBusy,
      uploadFiles,
      cancelUpload,
      deleteFile,
      importFiles,
    ]
  );
  return <DepositContext.Provider value={value}>{children}</DepositContext.Provider>;
}

DepositProvider.propTypes = {
  record: PropTypes.object.isRequired,
  preselectedCommunity: PropTypes.object,
  files: PropTypes.object,
  filesLocked: PropTypes.bool,
  groupsEnabled: PropTypes.bool,
  restriction: PropTypes.object,
  recordDeletion: PropTypes.object,
  fileModification: PropTypes.object,
  config: PropTypes.object.isRequired,
  permissions: PropTypes.object,
  children: PropTypes.node,
};

export const useDeposit = () => {
  const ctx = useContext(DepositContext);
  if (!ctx) throw new Error("useDeposit must be used inside <DepositProvider>");
  return ctx;
};
