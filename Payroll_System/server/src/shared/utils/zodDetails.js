export function zodDetails(error, fallbackKey = '') {
  return (error.issues ?? []).flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ field: key, message: 'Unknown field' }));
    }
    return [
      {
        field: issue.path.join('.') || fallbackKey,
        message: issue.message,
      },
    ];
  });
}
