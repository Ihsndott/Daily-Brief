export default function SessionWarning({ visible }) {
  if (!visible) return null;
  return <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
    Your session expires within five minutes. Save any unsaved changes and sign in again when prompted.
  </p>;
}
