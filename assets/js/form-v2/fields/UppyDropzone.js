// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useMemo, useRef } from "react";
import PropTypes from "prop-types";
import Uppy from "@uppy/core";
import { Dashboard } from "@uppy/react";
import { i18next } from "@translations/invenio_app_rdm/i18next";

/**
 * Uppy Dashboard as the file picker. It only *selects* files: every file it
 * receives is handed to `onFiles` and removed from Uppy, and the transfer
 * (and the progress shown in the table below) is done by the form's own upload
 * pipeline, the same as for the plain drop zone. So this is Uppy's UI
 * (drag & drop, folders, paste, webcam-less picker), not Uppy's uploader:
 * multipart/resumable transfers would need the backend's S3 transfer type.
 * The Dashboard styles come from the global `uppy.less` of invenio-app-rdm.
 */
export const UppyDropzone = ({ onFiles, disabled }) => {
  const handler = useRef(onFiles);
  handler.current = onFiles;

  const uppy = useMemo(() => new Uppy({ autoProceed: false }), []);

  useEffect(() => {
    // Files arrive one by one; batch those of the same tick into one call.
    let batch = [];
    let timer;
    const onAdded = (file) => {
      batch.push(file.data);
      uppy.removeFile(file.id);
      clearTimeout(timer);
      timer = setTimeout(() => {
        const picked = batch;
        batch = [];
        handler.current(picked);
      }, 0);
    };
    uppy.on("file-added", onAdded);
    return () => {
      clearTimeout(timer);
      uppy.off("file-added", onAdded);
    };
  }, [uppy]);

  useEffect(() => () => uppy.close({ reason: "unmount" }), [uppy]);

  // The invenio-app-rdm stylesheet fixes the height of the Dashboard's inner
  // wrapper (350px), so the Dashboard itself must fill its container ("100%",
  // as in the stock uploader) instead of getting a height of its own.
  return (
    <div style={{ position: "relative", width: "100%", zIndex: 0 }}>
      <Dashboard
        uppy={uppy}
        id="uppy-uploader-dashboard"
        disabled={disabled}
        height="100%"
        width="100%"
        hideUploadButton
        proudlyDisplayPoweredByUppy={false}
        fileManagerSelectionType="both"
        note={i18next.t("Files can't be added or changed after you have published your upload.")}
      />
    </div>
  );
};

UppyDropzone.propTypes = {
  onFiles: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};
