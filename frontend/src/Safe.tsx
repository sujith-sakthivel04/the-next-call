// If a part of the screen fails, the rest keeps working and the visitor is told what to do.
import { Component, type ReactNode } from 'react'

export default class Safe extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="part status-page">
        <div role="alert" className="w">
          <h1>This page stopped working.</h1>
          <p className="lead">Nothing was changed. Load it again, or open another page.</p>
          <button type="button" className="btn go" onClick={() => location.reload()}>
            Load again
          </button>
        </div>
      </section>
    )
  }
}
