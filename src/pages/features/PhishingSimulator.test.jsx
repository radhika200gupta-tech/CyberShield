import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import sampleCasesReducer from '../../store/sampleCasesSlice';
import phishingReducer, { createInitialPhishingState } from '../../store/phishingSlice';
import { AuthProvider } from '../../context/AuthContext';
import { ToastProvider } from '../../context/ToastContext';
import PhishingSimulator from './PhishingSimulator';
import Dashboard from '../Dashboard';

vi.mock('framer-motion', async () => {
  const React = await import('react');
  const stripMotionProps = ({
    initial,
    animate,
    exit,
    transition,
    whileHover,
    whileTap,
    variants,
    ...rest
  }) => {
    void initial;
    void animate;
    void exit;
    void transition;
    void whileHover;
    void whileTap;
    void variants;
    return rest;
  };
  return {
    AnimatePresence: ({ children }) => React.createElement(React.Fragment, null, children),
    motion: new Proxy(
      {},
      {
        get: (_, tag) =>
          React.forwardRef(({ children, ...props }, ref) =>
            React.createElement(tag, { ...stripMotionProps(props), ref }, children)
          ),
      }
    ),
  };
});

vi.mock('recharts', async () => {
  const React = await import('react');
  const Container = ({ children }) => React.createElement('div', null, children);
  const EmptyChart = () => null;
  return {
    ResponsiveContainer: Container,
    AreaChart: EmptyChart,
    BarChart: EmptyChart,
    PieChart: EmptyChart,
    Area: EmptyChart,
    Bar: EmptyChart,
    Pie: EmptyChart,
    Cell: EmptyChart,
    XAxis: EmptyChart,
    YAxis: EmptyChart,
    CartesianGrid: EmptyChart,
    Tooltip: EmptyChart,
    Legend: EmptyChart,
  };
});

function createIntegrationStore() {
  return configureStore({
    reducer: {
      sampleCases: sampleCasesReducer,
      phishing: phishingReducer,
    },
    preloadedState: {
      phishing: createInitialPhishingState(),
    },
  });
}

function renderWithAppProviders(ui, store = createIntegrationStore()) {
  return {
    store,
    ...render(
      <Provider store={store}>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter>{ui}</MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </Provider>
    ),
  };
}

describe('PhishingSimulator and Redux integration', () => {
  it('supports inspection tools, answering correctly, advancing scenarios, and resetting progress', async () => {
    const user = userEvent.setup();
    const { store } = renderWithAppProviders(<PhishingSimulator />);

    expect(screen.getByText('Scenario 1 of 4')).toBeInTheDocument();
    expect(screen.getByText('Urgent: Verify Your Account Immediately')).toBeInTheDocument();

    // Open and close an inspection panel (local UI state)
    await user.click(screen.getByRole('button', { name: /inspect sender$/i }));
    expect(
      screen.getByText(/Sender domain 'account-verify\.test' does not match/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /close inspection panel/i }));
    expect(
      screen.queryByText(/Sender domain 'account-verify\.test' does not match/i)
    ).not.toBeInTheDocument();

    // Answer Scenario 1 correctly
    await user.click(screen.getByRole('button', { name: 'Report as suspicious' }));

    expect(screen.getByText('Correct Decision')).toBeInTheDocument();
    expect(screen.getByText('Progress saved locally')).toBeInTheDocument();
    expect(screen.getByText('(1/4 completed)')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(store.getState().phishing.stats).toEqual({
      completed: 1,
      correct: 1,
      streak: 1,
    });

    // Advance to Scenario 2 and answer incorrectly
    await user.click(screen.getByRole('button', { name: /next training scenario/i }));
    expect(screen.getByText('Scenario 2 of 4')).toBeInTheDocument();
    expect(screen.getByText('Payment Failed - Action Required')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Proceed normally' }));
    expect(screen.getByText('Incorrect Decision')).toBeInTheDocument();
    expect(screen.getByText('(2/4 completed)')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(store.getState().phishing.stats).toEqual({
      completed: 2,
      correct: 1,
      streak: 0,
    });

    // Reset progress restores Scenario 1 and clears stats
    await user.click(screen.getByRole('button', { name: /reset progress/i }));
    expect(screen.getByText('Scenario 1 of 4')).toBeInTheDocument();
    expect(screen.getByText('(0/4 completed)')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(store.getState().phishing.stats).toEqual({
      completed: 0,
      correct: 0,
      streak: 0,
    });
  });

  it('reflects Phishing Simulator Redux updates on the Dashboard dynamically', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'cybershield-user',
      JSON.stringify({ name: 'Radhika Gupta', email: 'radhika@example.com' })
    );

    const store = createIntegrationStore();
    renderWithAppProviders(
      <>
        <PhishingSimulator />
        <Dashboard />
      </>,
      store
    );

    expect(screen.getByText('Welcome back, Radhika')).toBeInTheDocument();
    expect(
      screen.getByText(/Consider completing pending Phishing Simulator training\./i)
    ).toBeInTheDocument();

    // Completing a scenario in PhishingSimulator updates Dashboard via Redux
    await user.click(screen.getByRole('button', { name: 'Report as suspicious' }));

    expect(
      screen.getByText(/Phishing Simulator: 1\/4 scenarios completed \(100% accuracy\)\./i)
    ).toBeInTheDocument();

    // Resetting progress reverts Dashboard message
    await user.click(screen.getByRole('button', { name: /reset progress/i }));
    expect(
      screen.getByText(/Consider completing pending Phishing Simulator training\./i)
    ).toBeInTheDocument();
  });
});
