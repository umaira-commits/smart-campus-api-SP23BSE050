// Request life cycle: Submitted -> Assigned -> In Progress -> Resolved -> Closed
const STATUSES = ['Submitted', 'Assigned', 'In Progress', 'Resolved', 'Closed'];

// A request may only move forward by exactly one step.
function canTransition(from, to) {
  const current = STATUSES.indexOf(from);
  const next = STATUSES.indexOf(to);
  if (current === -1 || next === -1) return false;
  return next === current + 1;
}

module.exports = { STATUSES, canTransition };
