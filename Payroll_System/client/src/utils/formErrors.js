export function fieldErrors(error) {
  const errors = {};
  for (const detail of error?.details ?? []) {
    if (detail?.field) {
      errors[detail.field] = detail.message;
    }
  }
  return errors;
}

export function firstError(error) {
  const details = error?.details ?? [];
  return details[0]?.message || error?.message || 'Something went wrong.';
}

export function errorMessage(error) {
  if (error?.status === 403) {
    return 'You do not have access to this action.';
  }
  if (error?.code === 'PAYROLL_LOCKED') {
    return 'This period is locked because payroll has been calculated.';
  }
  if (error?.code === 'INVALID_STATE') {
    return error.message || 'That action is not allowed in the current state.';
  }
  if (error?.code === 'DUPLICATE') {
    return error.message || 'That record already exists.';
  }
  return error?.message || 'Something went wrong.';
}
