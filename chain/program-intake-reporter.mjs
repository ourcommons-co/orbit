// Keep failure locations separate from test output, which is discovery data rather than proof.
export default async function* intakeReporter(source) {
  for await (const { type, data } of source) {
    if (type === 'test:fail') {
      const error = data.details.error;
      yield JSON.stringify({ type, file: data.file, line: data.line, name: data.name,
        failureType: error.failureType, stack: error.cause?.stack ?? error.stack }) + '\n';
    } else if (type === 'test:stdout' || type === 'test:stderr') {
      yield JSON.stringify({ type, message: data.message }) + '\n';
    } else if (type === 'test:summary' && data.file) {
      yield JSON.stringify({ type, file: data.file, cancelled: data.counts.cancelled }) + '\n';
    }
  }
  yield JSON.stringify({ type: 'intake:complete' }) + '\n';
}
