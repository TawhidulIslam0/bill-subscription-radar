import React, { Component, type ErrorInfo, type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./settings.css";

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Radar UI error", { error: error.message, componentStack: info.componentStack });
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="error-screen">
          <div className="error-screen-card">
            <h1>Radar hit an unexpected problem</h1>
            <p>Reload the page to continue. Your account data has not been deleted.</p>
            <button className="primary" onClick={() => window.location.reload()}>Reload Radar</button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </React.StrictMode>
);
