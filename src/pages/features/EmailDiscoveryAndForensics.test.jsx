import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import EmailForensicsLab from './EmailForensicsLab';
import EmailAccountDiscovery from './EmailAccountDiscovery';
import * as discoveryService from '../../services/emailDiscoveryService';

describe('EmailForensicsLab and EmailAccountDiscovery UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates empty/email-only input and renders working severity filter pills in EmailForensicsLab', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/app/email-forensics']}>
        <Routes>
          <Route path="/app/email-forensics" element={<EmailForensicsLab />} />
          <Route path="/app/email-account-discovery" element={<div>Discovery Route</div>} />
        </Routes>
      </MemoryRouter>
    );

    const analyzeBtn = screen.getByRole('button', { name: /analyze email/i });
    expect(analyzeBtn).toBeDisabled();

    const textarea = screen.getByPlaceholderText(/Paste raw email headers here/i);
    await user.type(textarea, 'attacker@evil.test');
    expect(analyzeBtn).toBeEnabled();
    await user.click(analyzeBtn);
    expect(
      screen.getByText(/An email address alone cannot be evaluated/i)
    ).toBeInTheDocument();

    fireEvent.change(textarea, {
      target: {
        value: [
          'Authentication-Results: mx.example.com; spf=fail; dkim=pass; dmarc=fail',
          'From: "PayPal Security" <alert@evil-domain.test>',
          'Reply-To: drop@gmail.com',
          'Subject: Account Suspended',
        ].join('\n'),
      },
    });

    await user.click(screen.getByRole('button', { name: /analyze email/i }));

    expect(
      await screen.findByText('Sender & Domain Inconsistencies')
    ).toBeInTheDocument();

    // Case-insensitive severity pills should now render with accurate counts
    const highPill = screen.getByRole('button', { name: /^High \(\d+\)$/i });
    expect(highPill).toBeInTheDocument();
    await user.click(highPill);
    expect(
      screen.getByRole('heading', { name: 'SPF Authorization Failure' })
    ).toBeInTheDocument();
  });

  it('validates input, supports retry on error, and prevents reset re-trigger loop in EmailAccountDiscovery', async () => {
    const user = userEvent.setup();
    const discoverSpy = vi
      .spyOn(discoveryService, 'discoverEmailFootprint')
      .mockRejectedValueOnce(new Error('Upstream lookup error'))
      .mockResolvedValueOnce({
        email: 'alice@example.com',
        timestamp: '2026-12-13T10:00:00.000Z',
        isSample: false,
        emailIntelligence: { email: 'alice@example.com', hasSubaddress: false },
        domainInfo: { domain: 'example.com', isDisposable: false, providerName: 'Custom' },
        services: [
          {
            id: 'openpgp',
            name: 'OpenPGP Public Key Registry',
            category: 'Cryptographic Registries',
            status: 'NO_MATCH',
            sourceType: 'live_api',
            evidence: 'HTTP 404',
            explanation: 'No key listed.',
            limitations: 'None.',
          },
          {
            id: 'google',
            name: 'Google / Gmail Ecosystem',
            category: 'Consumer & Workspace',
            status: 'UNKNOWN',
            sourceType: 'local_analysis',
            evidence: 'DNS MX not queried',
            explanation: 'Inconclusive.',
            limitations: 'No DNS lookup.',
          },
        ],
        publicProfiles: [],
        exposure: { status: 'UNAVAILABLE', summary: 'Unavailable', records: [] },
        counts: { confirmed: 0, possible: 0, noMatch: 1, unknown: 1, unavailable: 0 },
      });

    render(
      <MemoryRouter initialEntries={['/app/email-account-discovery?email=alice@example.com']}>
        <Routes>
          <Route path="/app/email-account-discovery" element={<EmailAccountDiscovery />} />
        </Routes>
      </MemoryRouter>
    );

    // Wait for initial auto-analyze error & Retry button
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Upstream lookup error');
    expect(discoverSpy).toHaveBeenCalledTimes(1);

    // Click Retry and recover cleanly
    await user.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => {
      expect(screen.getByText('Discovered Online Services')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Not Checked \(1\)/i })).toBeInTheDocument();
    expect(screen.getByDisplayValue('alice@example.com')).toBeInTheDocument();

    // Clicking New Lookup clears results and does NOT re-trigger ?email= auto-analyze
    await user.click(screen.getByRole('button', { name: /new lookup/i }));
    expect(screen.getByText('Ready to Investigate')).toBeInTheDocument();
    expect(discoverSpy).toHaveBeenCalledTimes(2);

    // Invalid email syntax shows validation error without hitting discoverEmailFootprint
    const input = screen.getByLabelText(/Email Address to Investigate/i);
    await user.clear(input);
    await user.type(input, 'bad-email');
    await user.click(screen.getByRole('button', { name: /investigate email/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email/i);
    expect(discoverSpy).toHaveBeenCalledTimes(2);
  });
});

