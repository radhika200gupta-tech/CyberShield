import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PasswordSecurity from './PasswordSecurity';

function renderPasswordSecurity() {
  return render(
    <MemoryRouter>
      <PasswordSecurity />
    </MemoryRouter>
  );
}

// Known SHA-1 for deterministic test input via mocked Web Crypto digest:
// prefix = A94A8, suffix = FE5CCB19BA61C4C0873D391E987982FBBD3
const MOCK_DIGEST_BYTES = new Uint8Array([
  0xa9, 0x4a, 0x8f, 0xe5, 0xcc, 0xb1, 0x9b, 0xa6, 0x1c, 0x4c,
  0x08, 0x73, 0xd3, 0x91, 0xe9, 0x87, 0x98, 0x2f, 0xbb, 0xd3,
]).buffer;

describe('PasswordSecurity HIBP k-Anonymity REST workflow', () => {
  const originalFetch = globalThis.fetch;
  let digestSpy;

  beforeEach(() => {
    if (!globalThis.crypto?.subtle) {
      Object.defineProperty(globalThis, 'crypto', {
        value: { subtle: { digest: vi.fn() } },
        configurable: true,
      });
    }
    digestSpy = vi.spyOn(globalThis.crypto.subtle, 'digest').mockResolvedValue(MOCK_DIGEST_BYTES);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    digestSpy?.mockRestore();
    vi.restoreAllMocks();
  });

  it('shows loading state and displays compromise count when hash suffix matches HIBP range', async () => {
    let resolveFetch;
    globalThis.fetch = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    renderPasswordSecurity();

    const input = screen.getByPlaceholderText(/Type or paste a password to analyze/i);
    fireEvent.change(input, { target: { value: 'test-pw-123!' } });

    const checkBtn = screen.getByRole('button', { name: /Check Data Breaches/i });
    fireEvent.click(checkBtn);

    expect(await screen.findByRole('button', { name: /Checking Breach Records/i })).toBeDisabled();

    resolveFetch({
      ok: true,
      status: 200,
      text: async () => '00000000000000000000000000000000000:1\nFE5CCB19BA61C4C0873D391E987982FBBD3:42\n',
    });

    expect(await screen.findByText(/Compromised in Known Data Breaches!/i)).toBeInTheDocument();
    expect(screen.getByText(/42/)).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      'https://api.pwnedpasswords.com/range/A94A8',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('displays clean result when HIBP range does not contain the hash suffix', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:3\n',
    });

    renderPasswordSecurity();

    const input = screen.getByPlaceholderText(/Type or paste a password to analyze/i);
    fireEvent.change(input, { target: { value: 'UniqueStrong!99#' } });
    fireEvent.click(screen.getByRole('button', { name: /Check Data Breaches/i }));

    expect(await screen.findByText(/Not Found in Known Breach Records/i)).toBeInTheDocument();
  });

  it('handles HTTP 429 rate limiting and recovers cleanly on Retry', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => 'Rate limit exceeded',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB:5\n',
      });

    renderPasswordSecurity();

    const input = screen.getByPlaceholderText(/Type or paste a password to analyze/i);
    fireEvent.change(input, { target: { value: 'RetryPass!42' } });
    fireEvent.click(screen.getByRole('button', { name: /Check Data Breaches/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/429|rate limit/i);

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/Not Found in Known Breach Records/i)).toBeInTheDocument();
    });
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });
});
