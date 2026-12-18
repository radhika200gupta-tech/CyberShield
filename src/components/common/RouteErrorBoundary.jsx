import { Component } from 'react';
import { FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';
import Button from './Button';

export default class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unable to load this security module.',
    };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(error, errorInfo) {
    console.error('Lazy route loading error:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-[50vh] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full rounded-2xl border border-danger/30 bg-surface p-6 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-danger/10 border border-danger/30 flex items-center justify-center mx-auto text-danger">
              <FiAlertTriangle size={22} />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-text-primary">
                Module Failed to Load
              </h2>
              <p className="text-xs text-text-secondary leading-relaxed">
                {this.state.errorMessage}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-1">
              <Button variant="outline" size="sm" onClick={this.handleRetry}>
                <FiRefreshCw size={14} className="mr-1.5" />
                Try Again
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => window.location.reload()}
              >
                Reload Page
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

