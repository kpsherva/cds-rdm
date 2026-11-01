// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// The "modern" look (after https://zenodo.github.io/airdec/v4/): light page,
// white rounded cards with a hairline border, small type, blue accent. It is a
// plain stylesheet injected once and scoped to `.modern-deposit`, so the stock
// and form-v2 pages are untouched. Semantic UI is overridden, not replaced, so
// every field of form-v2 keeps working.

const CSS = `
.modern-deposit {
  --md-bg: #f8fafc; --md-card: #fff; --md-border: #e2e8f0; --md-text: #0f172a;
  --md-muted: #64748b; --md-accent: #2563eb; --md-accent-soft: #eff6ff;
  --md-danger: #dc2626; --md-radius: 8px;
  background: var(--md-bg); color: var(--md-text); font-size: 14px; min-height: 100vh;
  /* Break out of the page's content container: the form uses the whole window. */
  width: 100vw; position: relative; left: 50%; margin-left: -50vw; margin-right: -50vw;
}
body { overflow-x: clip; }
.modern-deposit .md-topbar {
  position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 12px;
  padding: 10px 24px; background: #fff; border-bottom: 1px solid var(--md-border);
}
.modern-deposit .md-topbar .md-title { font-weight: 700; font-size: 15px; }
.modern-deposit .md-topbar .md-subtitle { color: var(--md-muted); font-style: italic; max-width: 40vw;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.modern-deposit .md-topbar .md-spacer { flex: 1; }
.modern-deposit .md-topbar .md-actions { display: flex; align-items: center; gap: 8px; }
.modern-deposit .md-topbar .md-actions .ui.button { margin: 0; }
.modern-deposit .md-chip { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12px;
  font-weight: 600; background: #f1f5f9; color: var(--md-muted); }
.modern-deposit .md-chip.warning { background: #fffbeb; color: #b45309; }
.modern-deposit .md-chip.negative { background: #fef2f2; color: var(--md-danger); }
.modern-deposit .md-chip.positive { background: #ecfdf5; color: #047857; }

.modern-deposit .md-body { display: grid; grid-template-columns: 220px minmax(0, 1fr) 340px; gap: 24px;
  margin: 0; padding: 24px 32px; align-items: start; }
@media (max-width: 1100px) { .modern-deposit .md-body { grid-template-columns: minmax(0, 1fr); }
  .modern-deposit .md-menu { display: none; } }
/* A sticky child only sticks within its parent: the side columns must be as tall as the row. */
.modern-deposit .md-body > aside { align-self: stretch; }
.modern-deposit .md-sticky { position: sticky; top: 72px; max-height: calc(100vh - 88px); overflow-y: auto; }
.modern-deposit .md-menu nav > div > div:hover { background: #f1f5f9; }

/* Cards: sections, files, community, access, feedback */
.modern-deposit .md-card, .modern-deposit .ui.card, .modern-deposit .ui.cards > .card {
  background: var(--md-card); border: 1px solid var(--md-border) !important; border-radius: var(--md-radius) !important;
  box-shadow: none !important; margin: 0 0 16px 0; width: 100%;
}
.modern-deposit .md-card { padding: 16px 18px; }
.modern-deposit .md-card h3 { font-size: 14px; margin: 0 0 4px; }
.modern-deposit .md-card .md-hint { color: var(--md-muted); font-size: 12.5px; margin-bottom: 10px; }
.modern-deposit .ui.card > .content { border-top: 1px solid var(--md-border) !important; }
.modern-deposit .ui.card > .content:first-child { border-top: 0 !important; }

/* Accordions (sections) become cards */
.modern-deposit .ui.accordion.invenio-accordion-field {
  background: var(--md-card) !important; border: 1px solid var(--md-border) !important;
  border-radius: var(--md-radius) !important; margin: 0 0 16px 0 !important; overflow: hidden; box-shadow: none !important;
}
.modern-deposit .ui.accordion.invenio-accordion-field > .title {
  background: var(--md-card) !important; color: var(--md-text) !important; font-weight: 700 !important;
  font-size: 14px !important; padding: 14px 18px !important; display: flex; align-items: center;
}
.modern-deposit .ui.accordion.invenio-accordion-field > .title.active { border-bottom: 1px solid var(--md-border); }
.modern-deposit .ui.accordion.invenio-accordion-field > .title .icon { order: 3; margin-left: auto !important; color: var(--md-muted) !important; }
.modern-deposit .ui.accordion.invenio-accordion-field > .content { padding: 16px 18px !important; }
.modern-deposit .ui.accordion.invenio-accordion-field .ui.container { width: auto !important; margin: 0 !important; max-width: none !important; }
.modern-deposit .ui.accordion.invenio-accordion-field.error { border-color: #fca5a5 !important; }

/* Form controls */
.modern-deposit .ui.form .field > label, .modern-deposit .ui.form label.field-label { font-weight: 600; font-size: 13px; color: var(--md-text); }
.modern-deposit .ui.form input[type="text"], .modern-deposit .ui.form textarea, .modern-deposit .ui.form .ui.dropdown,
.modern-deposit .ui.input > input, .modern-deposit .ui.selection.dropdown {
  border-radius: 6px !important; border-color: var(--md-border) !important; background: #fff;
}
.modern-deposit .ui.form input:focus, .modern-deposit .ui.form textarea:focus { border-color: var(--md-accent) !important; }
.modern-deposit label.helptext { color: var(--md-muted); font-size: 12px; }
.modern-deposit .ui.button { border-radius: 6px; font-weight: 600; }
.modern-deposit .ui.primary.button, .modern-deposit .ui.positive.button { background: var(--md-accent); color: #fff; }
.modern-deposit .ui.primary.button:hover, .modern-deposit .ui.positive.button:hover { background: #1d4ed8; }
.modern-deposit .ui.segment { border-radius: var(--md-radius); box-shadow: none; border-color: var(--md-border); }
.modern-deposit .ui.table { border-radius: var(--md-radius); border-color: var(--md-border); }

/* Visibility: selectable cards instead of green/red buttons */
.modern-deposit .md-choices { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 6px; }
.modern-deposit .md-choice { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; text-align: left;
  background: #fff; border: 1px solid var(--md-border); border-radius: var(--md-radius); cursor: pointer; font: inherit; color: inherit; }
.modern-deposit .md-choice:hover:not(:disabled) { border-color: #94a3b8; }
.modern-deposit .md-choice:disabled { opacity: .5; cursor: not-allowed; }
.modern-deposit .md-choice .icon { margin: 2px 0 0; color: var(--md-muted); }
.modern-deposit .md-choice strong { display: block; font-size: 13px; }
.modern-deposit .md-choice small { display: block; color: var(--md-muted); font-size: 11.5px; line-height: 1.3; }
.modern-deposit .md-choice.selected.public { border-color: #059669; background: #ecfdf5; box-shadow: 0 0 0 1px #059669 inset; }
.modern-deposit .md-choice.selected.public .icon { color: #059669; }
.modern-deposit .md-choice.selected.restricted { border-color: var(--md-danger); background: #fef2f2; box-shadow: 0 0 0 1px var(--md-danger) inset; }
.modern-deposit .md-choice.selected.restricted .icon { color: var(--md-danger); }
.modern-deposit .access-right .ui.message { box-shadow: none; border-radius: var(--md-radius); font-size: 13px; }
.modern-deposit .access-right .ui.card > .content, .modern-deposit .access-right > .content { border-color: var(--md-border) !important; }

/* Visibility: controls on the left, the lock + description on the right */
.modern-deposit .md-access-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: stretch; }
.modern-deposit .md-access-grid .md-choices { grid-template-columns: 1fr; }
.modern-deposit .md-access-side { display: flex; }
.modern-deposit .md-access-side .ui.message { margin: 0; width: 100%; display: flex !important; flex-direction: column;
  align-items: center; justify-content: center; text-align: center; padding: 18px 14px; }
.modern-deposit .md-access-side .ui.icon.message > .icon:not(.close) { font-size: 3.2em !important; margin: 0 0 10px !important; opacity: .9; }
.modern-deposit .md-access-side .ui.icon.message > .content { padding: 0; }
/* Semantic gives the content \`flex: 1\`, which in a column pushes it to the top. */
.modern-deposit .md-access-side .ui.icon.message > .content,
.modern-deposit .md-access-side .ui.icon.message > .icon:not(.close) { flex: 0 0 auto !important; }
.modern-deposit .md-access-side .ui.icon.message > .icon:not(.close) { align-self: center; }
@media (max-width: 700px) { .modern-deposit .md-access-grid { grid-template-columns: minmax(0, 1fr); } }

/* Steps */
.modern-deposit .md-steps { display: flex; gap: 8px; margin-bottom: 16px; }
.modern-deposit .md-step { flex: 1; display: flex; align-items: center; gap: 10px; padding: 10px 14px; text-align: left;
  background: #fff; border: 1px solid var(--md-border); border-radius: var(--md-radius); cursor: pointer; font: inherit; color: inherit; }
.modern-deposit .md-step.active { border-color: var(--md-accent); background: var(--md-accent-soft); }
.modern-deposit .md-step:disabled { cursor: not-allowed; opacity: .55; }
.modern-deposit .md-step-num { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px;
  border-radius: 50%; background: #e2e8f0; font-weight: 700; font-size: 12px; flex: none; }
.modern-deposit .md-step.active .md-step-num { background: var(--md-accent); color: #fff; }
.modern-deposit .md-step.done .md-step-num { background: #059669; color: #fff; }
.modern-deposit .md-step-label { font-weight: 700; flex: 1; }
.modern-deposit .md-step-label small { display: block; font-weight: 400; color: var(--md-muted); }
.modern-deposit .md-footer { display: flex; align-items: center; gap: 12px; padding: 12px 0 24px; }
.modern-deposit .md-footer .md-spacer { flex: 1; }
.modern-deposit .md-needs { color: var(--md-muted); font-size: 13px; }
.modern-deposit .md-needs a { cursor: pointer; font-weight: 600; }

/* Refinement towards the airdec look: subtler type, soft shadows, blue top edge on cards. */
.modern-deposit {
  --md-bg: #f1f5f9; --md-border: #dbe3ee; --md-muted: #6b7a90; --md-text: #1e293b;
  --md-shadow: 0 1px 2px rgba(15, 23, 42, .04), 0 2px 8px rgba(15, 23, 42, .05);
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  font-size: 13px; -webkit-font-smoothing: antialiased;
}
.modern-deposit .ui, .modern-deposit .ui.form input, .modern-deposit .ui.form textarea,
.modern-deposit .ui.button, .modern-deposit .ui.dropdown, .modern-deposit .ui.accordion .title {
  font-family: inherit !important;
}
.modern-deposit .md-topbar { border-top: 2px solid var(--md-accent); box-shadow: 0 1px 2px rgba(15, 23, 42, .04); }
.modern-deposit .md-topbar .md-title { font-weight: 600; font-size: 14px; }
.modern-deposit .md-card, .modern-deposit .ui.card, .modern-deposit .ui.cards > .card,
.modern-deposit .ui.accordion.invenio-accordion-field {
  box-shadow: var(--md-shadow) !important; border-top: 2px solid var(--md-accent) !important;
}
.modern-deposit .ui.accordion.invenio-accordion-field.error { border-top-color: var(--md-danger) !important; }
.modern-deposit .ui.accordion.invenio-accordion-field > .title { font-weight: 600 !important; font-size: 13.5px !important; }
.modern-deposit .ui.accordion.invenio-accordion-field > .title.active { background: #f8fafc !important; }
.modern-deposit .ui.form .field > label, .modern-deposit .ui.form label.field-label {
  font-weight: 500; font-size: 12.5px; color: var(--md-text);
}
.modern-deposit .ui.form input[type="text"], .modern-deposit .ui.form textarea, .modern-deposit .ui.form .ui.dropdown,
.modern-deposit .ui.input > input, .modern-deposit .ui.selection.dropdown {
  background: #f8fafc; font-size: 13px !important; border-color: var(--md-border) !important;
}
.modern-deposit .ui.form input:focus, .modern-deposit .ui.form textarea:focus {
  background: #fff; box-shadow: 0 0 0 3px rgba(37, 99, 235, .12) !important;
}
.modern-deposit .ui.button { font-weight: 500; font-size: 12.5px; }
.modern-deposit .ui.basic.button, .modern-deposit .ui.button:not(.primary):not(.positive):not(.negative) {
  box-shadow: 0 0 0 1px var(--md-border) inset !important; background: #fff; color: var(--md-text);
}
/* Top bar buttons: one line, same height ("Submitted for review" used to wrap). */
.modern-deposit .md-topbar .md-actions .ui.button {
  white-space: nowrap; min-width: max-content; height: 34px; padding-top: 0; padding-bottom: 0;
  display: inline-flex; align-items: center; justify-content: center;
}
.modern-deposit .md-choice { box-shadow: 0 1px 2px rgba(15, 23, 42, .03); }
.modern-deposit .md-step { box-shadow: var(--md-shadow); }
.modern-deposit .md-step-label { font-weight: 600; }

/* Visibility: a tinted summary row with a big lock badge; the controls open on request. */
.modern-deposit .md-vis { padding: 14px 18px; border-left: 4px solid #059669 !important; background: #f0fdf4; }
.modern-deposit .md-vis.warning { border-left-color: #d97706 !important; border-top-color: #d97706 !important; background: #fffbeb; }
.modern-deposit .md-vis.negative { border-left-color: var(--md-danger) !important; border-top-color: var(--md-danger) !important; background: #fef2f2; }
.modern-deposit .md-vis.positive { border-top-color: #059669 !important; }
.modern-deposit .md-vis-row { display: flex; align-items: center; gap: 16px; }
.modern-deposit .md-vis-badge { flex: none; width: 48px; height: 48px; border-radius: 50%; display: inline-flex;
  align-items: center; justify-content: center; font-size: 20px; color: #fff; background: #059669;
  animation: md-pop .35s ease; }
.modern-deposit .md-vis.warning .md-vis-badge { background: #d97706; }
.modern-deposit .md-vis.negative .md-vis-badge { background: var(--md-danger); }
.modern-deposit .md-vis-badge .icon { margin: 0 !important; font-size: 1em; width: auto; height: auto; }
.modern-deposit .md-vis-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.modern-deposit .md-vis-text strong { font-size: 15px; }
.modern-deposit .md-vis-text span { color: var(--md-text); font-size: 12.5px; }
.modern-deposit .md-vis-caption { color: var(--md-muted); font-size: 11px; text-transform: uppercase; letter-spacing: .04em; font-weight: 600; }
.modern-deposit .md-vis-caption .icon { margin-right: 2px; }
.modern-deposit .md-vis-notice { margin-top: 10px; padding: 6px 10px; border-radius: 6px; background: #fff;
  border: 1px solid #fde68a; color: #92400e; font-size: 12.5px; }
.modern-deposit .md-vis-editor { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--md-border); }
.modern-deposit .md-vis-label { font-weight: 600; font-size: 12.5px; margin: 0 0 4px; }
@keyframes md-pop { 0% { transform: scale(.7); } 60% { transform: scale(1.12); } 100% { transform: scale(1); } }

/* Lock chip in the top bar. */
.modern-deposit .md-lock { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px;
  border-radius: 999px; border: 1px solid #059669; background: #ecfdf5; color: #047857; font: inherit;
  font-weight: 600; font-size: 12.5px; white-space: nowrap; cursor: pointer; }
.modern-deposit .md-lock .icon { margin: 0; }
.modern-deposit .md-lock.warning { border-color: #d97706; background: #fffbeb; color: #b45309; }
.modern-deposit .md-lock.negative { border-color: var(--md-danger); background: #fef2f2; color: var(--md-danger); }

/* Feedback panel */
.modern-deposit .md-feedback li { cursor: pointer; margin-bottom: 6px; }
.modern-deposit .md-feedback li:hover { text-decoration: underline; }
.modern-deposit .md-feedback ul { padding-left: 18px; margin: 6px 0 0; }
`;

const ID = "form-v3-styles";

/** Adds the stylesheet once. */
export const injectStyles = () => {
  if (document.getElementById(ID)) return;
  const style = document.createElement("style");
  style.id = ID;
  style.textContent = CSS;
  document.head.appendChild(style);
};
