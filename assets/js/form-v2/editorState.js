// This file is part of CDS RDM
// Copyright (C) 2026 CERN.
//
// CDS RDM is free software; you can redistribute it and/or modify it
// under the terms of the GPL-2.0 License; see LICENSE file for more details.

// Which publish-related buttons to show for a draft. A pure port of the stock
// `computeDepositState` (invenio_rdm_records deposit/state/reducers/deposit.js)
// so the rules stay identical; free of imports so it can be unit tested.

export const DepositStatus = {
  DRAFT: "draft",
  NEW_VERSION_DRAFT: "new_version_draft",
  NEW_VERSION_DRAFT_WITH_REVIEW: "new_version_draft_with_review",
  DRAFT_WITH_REVIEW: "draft_with_review",
  IN_REVIEW: "in_review",
  DECLINED: "declined",
  EXPIRED: "expired",
  PUBLISHED: "published",
};

const ALLOWS_REVIEW_DELETION = [
  DepositStatus.DRAFT_WITH_REVIEW,
  DepositStatus.DECLINED,
  DepositStatus.EXPIRED,
];
const ALLOWS_REVIEW_UPDATE = [...ALLOWS_REVIEW_DELETION, DepositStatus.DRAFT];
const DISALLOWS_SUBMIT_FOR_REVIEW = [DepositStatus.PUBLISHED, DepositStatus.IN_REVIEW];
const PUBLISHED_STATES = [DepositStatus.PUBLISHED, DepositStatus.NEW_VERSION_DRAFT];

const isEmpty = (v) =>
  v === undefined ||
  v === null ||
  (typeof v === "object" && Object.keys(v).length === 0);

const hasStatus = (record, statuses) => statuses.includes(record.status);

const isParentAlreadyPublished = (record) =>
  hasStatus(record, [DepositStatus.PUBLISHED]) || record.versions?.index > 1;

/** `selectedCommunity`: undefined = the draft's own, null = none, object = chosen. */
const selectedCommunityMetadata = (record, selectedCommunity) => {
  if (selectedCommunity === null) return null;
  if (selectedCommunity !== undefined) return selectedCommunity;
  const reviewId =
    record.parent?.review?.receiver?.community ?? record.review?.receiver?.community;
  const defaultId = record.parent?.communities?.default;
  if (!reviewId && !defaultId) return undefined;
  return isParentAlreadyPublished(record)
    ? record.expanded?.parent?.communities?.default
    : record.expanded?.parent?.review?.receiver;
};

export const computeEditorState = (record, selectedCommunity = undefined) => {
  const community = selectedCommunityMetadata(record, selectedCommunity);
  const communityIsSelected = !isEmpty(community);
  const parentAlreadyPublished = isParentAlreadyPublished(record);
  // With a published parent the review can only live on the record itself
  // (new-version reviews); otherwise it is on the parent.
  const draftReview = parentAlreadyPublished ? record.review : record.parent?.review;
  const reviewIsForCommunity = draftReview?.receiver?.community === community?.id;

  const reviewCreated =
    hasStatus(record, [DepositStatus.DRAFT_WITH_REVIEW]) && reviewIsForCommunity;
  const reviewDeclinedOrExpired =
    hasStatus(record, [DepositStatus.DECLINED, DepositStatus.EXPIRED]) &&
    reviewIsForCommunity;

  const communityResolved = communityIsSelected && community.is_ghost !== true;
  const publishedWithoutOrUnresolvedCommunity =
    hasStatus(record, PUBLISHED_STATES) &&
    (isEmpty(record.parent?.communities) || !communityResolved);

  const showDirectPublishButton =
    communityIsSelected &&
    !hasStatus(record, PUBLISHED_STATES) &&
    !!community.ui?.permissions?.can_include_directly;

  const showSubmitForReviewButton =
    communityIsSelected &&
    (!reviewDeclinedOrExpired || parentAlreadyPublished) &&
    !hasStatus(record, PUBLISHED_STATES);

  const disallowsSubmit = hasStatus(record, DISALLOWS_SUBMIT_FOR_REVIEW);

  const showCommunitySelectionButton =
    !hasStatus(record, [
      DepositStatus.PUBLISHED,
      DepositStatus.NEW_VERSION_DRAFT,
      DepositStatus.NEW_VERSION_DRAFT_WITH_REVIEW,
    ]) && !(reviewDeclinedOrExpired && parentAlreadyPublished);

  return {
    selectedCommunity: community,
    // Only meaningful once communities can be changed in the form.
    actions: {
      shouldUpdateReview:
        communityIsSelected &&
        hasStatus(record, ALLOWS_REVIEW_UPDATE) &&
        !reviewCreated &&
        !reviewDeclinedOrExpired &&
        !parentAlreadyPublished,
      shouldDeleteReview:
        !communityIsSelected && hasStatus(record, ALLOWS_REVIEW_DELETION),
    },
    ui: {
      showSubmitForReviewButton,
      showDirectPublishButton,
      disableSubmitForReviewButton:
        showSubmitForReviewButton && (disallowsSubmit || reviewDeclinedOrExpired),
      showChangeCommunityButton: reviewDeclinedOrExpired && record.versions?.index === 1,
      requireDeletionForDeclinedDraft:
        reviewDeclinedOrExpired && record.versions?.index !== 1,
      showCommunityHeader: !publishedWithoutOrUnresolvedCommunity,
      showCommunitySelectionButton,
      disableCommunitySelectionButton:
        showCommunitySelectionButton &&
        (reviewDeclinedOrExpired ||
          (disallowsSubmit && !publishedWithoutOrUnresolvedCommunity)),
    },
  };
};
