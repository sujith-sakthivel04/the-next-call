// What the live view shows before there is anything to show. Sample data never stands in.
import { API } from './api'
import { Rope } from './canvas'

export default function LiveStatus({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <section className="part status-page">
      {error ? (
        <div role="alert" className="w">
          <h1>The recorded run is not available.</h1>
          <p className="lead">{error}</p>
          <p className="lead">The app reads it from the API behind {API}. Nothing is shown in its place. Start the API, then try again.</p>
          <button type="button" onClick={onRetry} className="btn go">
            Try again
          </button>
        </div>
      ) : (
        <>
          <h1 role="status" className="w">
            Connecting the calls…
          </h1>
          <Rope state="ringing" tone="cream" />
        </>
      )}
    </section>
  )
}
