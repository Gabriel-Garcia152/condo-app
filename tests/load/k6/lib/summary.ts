export function handleSummary(data: unknown) {
  const testId = __ENV.TEST_ID ?? 'local';
  const dir = __ENV.SUMMARY_DIR ?? `artifacts/reports/k6/${testId}`;

  return {
    [`${dir}/summary.json`]: JSON.stringify(data, null, 2),
  };
}
