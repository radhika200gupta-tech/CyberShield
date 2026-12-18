import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InvestigationWorkspace from './InvestigationWorkspace';

function renderWorkspace() {
  return render(
    <MemoryRouter>
      <InvestigationWorkspace />
    </MemoryRouter>
  );
}

describe('InvestigationWorkspace BoundaryDNS REST workflow', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('disables submit when empty and validates invalid domain format before calling BoundaryDNS API', async () => {
    const boundaryFetch = vi.fn();
    globalThis.fetch = vi.fn((url, opts) => {
      if (String(url).includes('/api/health')) {
        return Promise.resolve({ ok: true, json: async () => ({ ok: true, apiConfigured: false }) });
      }
      return boundaryFetch(url, opts);
    });

    renderWorkspace();
    const checkBtn = screen.getByRole('button', { name: /Check Domain/i });
    expect(checkBtn).toBeDisabled();

    const input = screen.getByPlaceholderText(/Enter domain or URL to evaluate/i);
    fireEvent.change(input, { target: { value: 'invalid host' } });
    fireEvent.click(checkBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Invalid domain format/i);
    expect(boundaryFetch).not.toHaveBeenCalled();
  });

  it('shows loading state, renders BoundaryDNS threat verdict, and recovers from failure via Retry', async () => {
    const boundaryFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({ error: 'Too many requests' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          domain: 'phish-login.example',
          blocked: true,
          action: 'block',
          reason: 'Known credential harvester',
        }),
      });

    globalThis.fetch = vi.fn((url, opts) => {
      if (String(url).includes('/api/health')) {
        return Promise.resolve({ ok: true, json: async () => ({ ok: true, apiConfigured: false }) });
      }
      return boundaryFetch(url, opts);
    });

    renderWorkspace();

    const input = screen.getByPlaceholderText(/Enter domain or URL to evaluate/i);
    fireEvent.change(input, { target: { value: 'https://phish-login.example/auth' } });
    fireEvent.click(screen.getByRole('button', { name: /Check Domain/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/rate limit/i);

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/BLOCKED \/ THREAT DETECTED/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Known credential harvester/i)).toBeInTheDocument();
    expect(boundaryFetch).toHaveBeenCalledWith(
      'https://dns.boundarylogiclabs.com/check?name=phish-login.example',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });
});
