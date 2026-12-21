import { Component, type ErrorInfo, type ReactNode } from 'react'

// Keeps one broken section from blanking the whole app. If a screen throws while
// drawing (say a feed sent something unexpected), only that screen shows a short
// note with a retry button; the tab bar, the logo switcher and every other screen
// keep working. Moving to another screen (a new `reset` value) clears it.
interface Props { children: ReactNode; reset?: string; whole?: boolean }
interface State { error: Error | null; reset?: string }

export class Guard extends Component<Props, State> {
  state: State = { error: null, reset: this.props.reset }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State) {
    return props.reset !== state.reset ? { error: null, reset: props.reset } : null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen error', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="empty" role="alert" style={{ padding: '32px 20px', textAlign: 'center' }}>
        <p>{this.props.whole ? 'Something went wrong loading the app.' : 'This section couldn’t load just now.'}</p>
        <button className="chip" onClick={() => (this.props.whole ? location.reload() : this.setState({ error: null }))}>
          Try again
        </button>
      </div>
    )
  }
}
