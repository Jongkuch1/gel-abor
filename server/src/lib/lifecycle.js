/*
 * Report lifecycle rules (proposal section 3.6.3, Table 3.12).
 * Awaiting -> Verified -> Help sent -> Resolved, Verified -> Resolved (with a note),
 * Awaiting -> Rejected (with a reason). Rejected and Resolved are final.
 */

const STATUSES = ['Awaiting', 'Verified', 'Help sent', 'Resolved', 'Rejected'];
const FINAL = ['Resolved', 'Rejected'];

const TRANSITIONS = {
  Awaiting: ['Verified', 'Rejected'],
  Verified: ['Help sent', 'Resolved'],
  'Help sent': ['Resolved'],
  Resolved: [],
  Rejected: [],
};

const REJECT_REASONS = [
  'duplicate',
  'outside_county',
  'not_flooding',
  'could_not_confirm',
  'test_or_prank',
  'other',
];

/** SMS template sent to the reporter for each new status. */
const TEMPLATE_FOR_STATUS = {
  Awaiting: 'T1',
  Verified: 'T2',
  Rejected: 'T3',
  'Help sent': 'T4',
  Resolved: 'T5',
};

class TransitionError extends Error {
  constructor(code, message, status = 422) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function allowedNext(from) {
  return TRANSITIONS[from] || [];
}

/**
 * Checks whether `actor` may move `report` to `to`.
 * report: { status, county_id, reporter_id, county_status }
 * actor:  { id, role, county_id }
 * input:  { to, expectedFrom, reason, note }
 * Returns { fallback: boolean } on success or throws TransitionError.
 */
function checkTransition(report, actor, input) {
  const { to, expectedFrom, reason, note } = input;
  if (!STATUSES.includes(to)) throw new TransitionError('invalid_status', `Unknown status "${to}"`);

  if (expectedFrom && expectedFrom !== report.status) {
    throw new TransitionError(
      'stale_status',
      `This report is now "${report.status}". Someone else changed it a moment ago.`,
      409
    );
  }
  if (FINAL.includes(report.status)) {
    throw new TransitionError(
      'final_status',
      `A ${report.status.toLowerCase()} report cannot change.`
    );
  }
  if (!allowedNext(report.status).includes(to)) {
    throw new TransitionError(
      'invalid_transition',
      `Cannot move a report from "${report.status}" to "${to}".`
    );
  }

  let fallback = false;
  if (actor.role === 'county_authority') {
    if (actor.county_id !== report.county_id) {
      throw new TransitionError('not_found', 'Report not found', 404);
    }
  } else if (actor.role === 'state_admin') {
    if (report.county_status === 'live') {
      throw new TransitionError(
        'county_has_authority',
        'This county has an active county authority. Only they can change this report.',
        403
      );
    }
    fallback = true;
  } else {
    throw new TransitionError('forbidden', 'Your role cannot change report status.', 403);
  }

  if (actor.id === report.reporter_id) {
    throw new TransitionError(
      'separation_of_duty',
      'You cannot verify or update a report you submitted.',
      403
    );
  }
  if (to === 'Rejected' && !(reason && String(reason).trim())) {
    throw new TransitionError('reason_required', 'Choose a reason for rejecting this report.');
  }
  if (report.status === 'Verified' && to === 'Resolved' && !(note && String(note).trim())) {
    throw new TransitionError('note_required', 'Add a note explaining why no help was needed.');
  }
  return { fallback };
}

module.exports = {
  STATUSES,
  FINAL,
  TRANSITIONS,
  REJECT_REASONS,
  TEMPLATE_FOR_STATUS,
  TransitionError,
  allowedNext,
  checkTransition,
};
