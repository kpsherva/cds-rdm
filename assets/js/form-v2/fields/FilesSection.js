// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { i18next } from "@translations/invenio_app_rdm/i18next";
import {
  Accordion,
  Button,
  Checkbox,
  Container,
  Icon,
  Label,
  Message,
  Progress,
  Radio,
  Table,
} from "semantic-ui-react";
import { countIssues, hasBlockingErrors } from "../serialization";
import { FileModificationUntil } from "@js/invenio_app_rdm/components/FileModificationUntil";
import { useDeposit } from "../state";
import { UppyDropzone } from "./UppyDropzone";

const UNITS = ["B", "kB", "MB", "GB", "TB"];

const humanSize = (bytes) => {
  let value = bytes || 0;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${unit ? value.toFixed(1) : value} ${UNITS[unit]}`;
};

const FileStatus = ({ file, onCancel }) => {
  if (file.status === "uploading") {
    return (
      <>
        <Progress
          percent={file.progress}
          size="tiny"
          active
          className="mb-0"
          style={{ minWidth: "8em" }}
        />
        <Button type="button" size="mini" basic onClick={onCancel} content={i18next.t("Cancel")} />
      </>
    );
  }
  if (file.status === "failed") {
    return (
      <Label basic color="red" size="small">
        <Icon name="warning circle" />
        {file.error || i18next.t("Upload failed")}
      </Label>
    );
  }
  if (file.status === "pending") {
    return <Label size="small">{i18next.t("Not finished")}</Label>;
  }
  return (
    <Label basic color="green" size="small">
      <Icon name="check" />
      {i18next.t("Uploaded")}
    </Label>
  );
};

/** Drop zone with a browse button; calls `onFiles(File[])`. */
const DropZone = ({ onFiles, disabled }) => {
  const input = useRef();
  const [over, setOver] = useState(false);
  const pick = (list) => list.length && onFiles(Array.from(list));
  return (
    <div
      className={`ui segment center aligned ${over ? "secondary" : ""}`}
      style={{ borderStyle: "dashed" }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) pick(e.dataTransfer.files);
      }}
    >
      <Icon name="upload" size="large" disabled={disabled} />
      <p>{i18next.t("Drag and drop files")}</p>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          pick(e.target.files);
          // Selecting the same file again must trigger a change.
          e.target.value = "";
        }}
      />
      <Button
        type="button"
        primary
        icon="upload"
        labelPosition="left"
        disabled={disabled}
        onClick={() => input.current.click()}
        content={i18next.t("Upload files")}
      />
    </div>
  );
};

export const FilesSection = ({ allowEmptyFiles = true, useUppy = false }) => {
  const {
    files,
    formData,
    setFormData,
    record,
    issues,
    filesLocked,
    fileModification,
    filesBusy,
    uploadFiles,
    cancelUpload,
    deleteFile,
    importFiles,
  } = useDeposit();
  const [active, setActive] = useState(true);
  useEffect(() => {
    const onOpen = (e) => e.detail === "files-upload-section" && setActive(true);
    window.addEventListener("form-v2:open-section", onOpen);
    return () => window.removeEventListener("form-v2:open-section", onOpen);
  }, []);
  const [warnings, setWarnings] = useState([]);

  const enabled = !!formData.files?.enabled;
  const defaultPreview = formData.files?.default_preview;
  const list = Object.values(files);
  const totalSize = list.reduce((sum, f) => sum + f.size, 0);
  const locked = !!record.is_published && !!filesLocked;
  const hasParent = (record.versions?.index || 1) > 1;

  const sectionIssues = issues.filter((i) => countIssues([i], ["files"]));
  const messages = sectionIssues.flatMap((i) => i.messages);

  const setEnabled = (value) =>
    setFormData((current) => ({ ...current, files: { ...current.files, enabled: value } }));

  const handleFiles = (picked) => {
    const found = [];
    const accepted = [];
    const seen = new Set(Object.keys(files));
    picked.forEach((file) => {
      if (seen.has(file.name)) {
        found.push(i18next.t("{{name}} already exists.", { name: file.name }));
      } else if (file.size === 0 && !allowEmptyFiles) {
        found.push(i18next.t("{{name}} is empty and was skipped.", { name: file.name }));
      } else {
        seen.add(file.name);
        accepted.push(file);
      }
    });
    setWarnings(found);
    if (accepted.length) uploadFiles(accepted);
  };

  const toggle = () => setActive((a) => !a);

  return (
    <Accordion
      inverted
      id="files-upload-section"
      data-label={i18next.t("Files")}
      className={`invenio-accordion-field ${
        hasBlockingErrors(sectionIssues) ? "error" : ""
      } secondary`}
    >
      <Accordion.Title
        active={active}
        index={0}
        onClick={toggle}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle()}
        tabIndex={0}
      >
        {i18next.t("Files")}
        {record.is_published && (
          <FileModificationUntil
            fileModification={fileModification}
            filesLocked={!!filesLocked}
            record={record}
          />
        )}
        <Icon name="caret right" />
      </Accordion.Title>
      <Accordion.Content active={active}>
        <Container>
          {!locked && (
            <div className="mb-10">
              <Checkbox
                label={i18next.t("Metadata-only record")}
                checked={!enabled}
                disabled={filesBusy || (enabled && list.length > 0)}
                onChange={(e, { checked }) => setEnabled(!checked)}
              />
              {enabled && list.length > 0 && (
                <span className="ml-10 text-muted">
                  {i18next.t("Remove the uploaded files to make the record metadata-only.")}
                </span>
              )}
            </div>
          )}

          {messages.length > 0 && (
            <Message negative={hasBlockingErrors(sectionIssues)} warning={!hasBlockingErrors(sectionIssues)}>
              {messages.map((m) => (
                <p key={m}>{m}</p>
              ))}
            </Message>
          )}

          {locked && (
            <Message info>
              {i18next.t("The files of a published record can't be changed in this draft.")}
            </Message>
          )}

          {enabled && !locked && hasParent && !list.length && (
            <Message info>
              <Button
                type="button"
                size="mini"
                primary
                floated="right"
                icon="sync"
                content={i18next.t("Import files")}
                onClick={importFiles}
              />
              {i18next.t("You can import files from the previous version.")}
            </Message>
          )}

          {warnings.length > 0 && (
            <Message warning onDismiss={() => setWarnings([])}>
              <Message.Header>{i18next.t("Could not upload all files.")}</Message.Header>
              <Message.List items={warnings} />
            </Message>
          )}

          {enabled && !locked &&
            (useUppy ? <UppyDropzone onFiles={handleFiles} /> : <DropZone onFiles={handleFiles} />)}

          {enabled && list.length > 0 && (
            <>
              <Table compact basic="very" className="file-upload-table">
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>{i18next.t("Preview")}</Table.HeaderCell>
                    <Table.HeaderCell>{i18next.t("Filename")}</Table.HeaderCell>
                    <Table.HeaderCell>{i18next.t("Size")}</Table.HeaderCell>
                    <Table.HeaderCell>{i18next.t("Status")}</Table.HeaderCell>
                    <Table.HeaderCell />
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {list.map((file) => (
                    <Table.Row key={file.name}>
                      <Table.Cell collapsing>
                        <Radio
                          name="default-preview"
                          checked={defaultPreview === file.name}
                          disabled={locked || file.status !== "completed"}
                          title={i18next.t("Set as default preview")}
                          onChange={() =>
                            setFormData((current) => ({
                              ...current,
                              files: { ...current.files, default_preview: file.name },
                            }))
                          }
                        />
                      </Table.Cell>
                      <Table.Cell>{file.name}</Table.Cell>
                      <Table.Cell collapsing>{humanSize(file.size)}</Table.Cell>
                      <Table.Cell>
                        <FileStatus file={file} onCancel={() => cancelUpload(file.name)} />
                      </Table.Cell>
                      <Table.Cell collapsing textAlign="right">
                        {!locked && file.status !== "uploading" && (
                          <Button
                            type="button"
                            size="mini"
                            basic
                            negative
                            icon="trash alternate outline"
                            aria-label={i18next.t("Delete {{name}}", { name: file.name })}
                            onClick={() => deleteFile(file.name)}
                          />
                        )}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
              <p className="text-muted">
                {i18next.t("{{count}} files, {{size}}", {
                  count: list.length,
                  size: humanSize(totalSize),
                })}
              </p>
            </>
          )}

          {!locked && (
            <p className="text-muted mt-10">
              <Icon name="info circle" />
              {i18next.t(
                "Once the record is published you will no longer be able to change the files in the upload! However, you will still be able to update the record's metadata later."
              )}
            </p>
          )}
        </Container>
      </Accordion.Content>
    </Accordion>
  );
};

FilesSection.propTypes = { allowEmptyFiles: PropTypes.bool, useUppy: PropTypes.bool };
