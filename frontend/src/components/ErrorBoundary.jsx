import React from 'react';
import { ErrorState } from './ui/error-state.jsx';

/**
 * Reusable Error Boundary catching React runtime exceptions.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Log telemetry error details
    console.error('Captured React Runtime Exception:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-950 text-slate-100">
          <ErrorState
            title="A frontend application crash occurred"
            description={this.state.error?.message || 'An unexpected rendering error caused this page to fail.'}
            onRetry={this.handleReset}
          />
        </div>
      );
    }

    return this.props.children;
  }
}
