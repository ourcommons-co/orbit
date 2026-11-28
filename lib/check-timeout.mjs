/** Validate declared criterion budgets on the task shapes returned by backlog CLIs. */
export function checkTimeoutErrors(task) {
  const errors = [];
  const criteria = Array.isArray(task?.acceptance_criteria) ? task.acceptance_criteria : [];
  criteria.forEach((a, i) => {
    const check = a?.check;
    if (check && Object.hasOwn(check, 'timeout_s')
      && !(Number.isInteger(check.timeout_s) && check.timeout_s >= 1 && check.timeout_s <= 900)) {
      errors.push(`acceptance_criteria[${i}].check.timeout_s: an integer from 1 through 900`);
    }
  });
  return errors;
}
