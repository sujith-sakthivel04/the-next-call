// What the live view shows before there is anything to show. Sample data never stands in.
import { API } from './api'

export default function LiveStatus({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <div className="page py-16">
      {error ? (
        <div role="alert">
          <h2 className="headline">The recorded run is not available.</h2>
          <p className="mt-4 text-xl">{error}</p>
          <p className="mt-2 max-w-3xl">
            The screen reads it from the API behind {API}. Nothing is shown in its place. Start the API, then try
            again.
          </p>
          <button type="button" onClick={onRetry} className="mt-6 border border-ink px-8 py-2 text-xl hover:bg-rule">
            Try again
          </button>
        </div>
      ) : (
        <p role="status" className="text-xl">Loading the recorded live run…</p>
      )}
    </div>
  )
}
