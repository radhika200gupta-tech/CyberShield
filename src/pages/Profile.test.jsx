import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Profile from './Profile';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';

const { mockUseAuthState } = vi.hoisted(() => ({
  mockUseAuthState: { override: null },
}));

vi.mock('../context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAuth: () => mockUseAuthState.override || actual.useAuth(),
  };
});

function renderProfileWithProviders(initialUser = {
  id: 'u-1',
  name: 'Demo User',
  email: 'demo@cybershield.test',
  avatarInitials: 'DU',
  plan: 'Pro',
}) {
  if (initialUser) {
    localStorage.setItem('cybershield-user', JSON.stringify(initialUser));
  }
  return render(
    <AuthProvider>
      <ToastProvider>
        <Profile />
      </ToastProvider>
    </AuthProvider>
  );
}

describe('Profile Form Validation & UX', () => {
  beforeEach(() => {
    localStorage.clear();
    mockUseAuthState.override = null;
  });

  afterEach(() => {
    mockUseAuthState.override = null;
    vi.restoreAllMocks();
  });

  it('trims valid inputs, updates AuthContext/localStorage, and shows success toast', async () => {
    renderProfileWithProviders();

    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));

    const nameInput = screen.getByLabelText(/Full Name/i);
    const emailInput = screen.getByLabelText(/Email Address/i);

    fireEvent.change(nameInput, { target: { value: '  Radhika Gupta  ' } });
    fireEvent.change(emailInput, { target: { value: '  radhika@cybershield.edu  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Edit Profile/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('status')).toHaveTextContent(/Profile updated successfully/i);
    expect(screen.getByText('Radhika Gupta')).toBeInTheDocument();
    expect(screen.getByText('RG')).toBeInTheDocument();

    const persisted = JSON.parse(localStorage.getItem('cybershield-user'));
    expect(persisted.name).toBe('Radhika Gupta');
    expect(persisted.email).toBe('radhika@cybershield.edu');
    expect(persisted.avatarInitials).toBe('RG');
  });

  it('prevents submission and links accessible inline errors for empty and whitespace-only inputs', async () => {
    const updateSpy = vi.fn();
    mockUseAuthState.override = {
      user: { name: 'Demo User', email: 'demo@cybershield.test', avatarInitials: 'DU', plan: 'Pro' },
      updateUser: updateSpy,
    };

    render(
      <ToastProvider>
        <Profile />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));

    const nameInput = screen.getByLabelText(/Full Name/i);
    const emailInput = screen.getByLabelText(/Email Address/i);

    // Empty inputs
    fireEvent.change(nameInput, { target: { value: '' } });
    fireEvent.change(emailInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    expect(await screen.findByText(/Full name is required\./i)).toBeInTheDocument();
    expect(screen.getByText(/Email address is required\./i)).toBeInTheDocument();
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput).toHaveAttribute('aria-describedby', 'profile-name-error');
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(emailInput).toHaveAttribute('aria-describedby', 'profile-email-error');
    expect(screen.getByRole('status')).toHaveTextContent(/fix the highlighted profile fields/i);
    expect(updateSpy).not.toHaveBeenCalled();

    // Whitespace-only inputs remain rejected
    fireEvent.change(nameInput, { target: { value: '    ' } });
    fireEvent.change(emailInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    expect(screen.getByText(/Full name is required\./i)).toBeInTheDocument();
    expect(screen.getByText(/Email address is required\./i)).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('rejects invalid email formats and clears field errors when user edits or cancels', async () => {
    renderProfileWithProviders();

    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));
    const emailInput = screen.getByLabelText(/Email Address/i);

    fireEvent.change(emailInput, { target: { value: 'invalid-email-format' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    expect(await screen.findByText(/Please enter a valid email address\./i)).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');

    // Editing clears that field's error immediately
    fireEvent.change(emailInput, { target: { value: 'valid@example.com' } });
    expect(screen.queryByText(/Please enter a valid email address\./i)).not.toBeInTheDocument();

    // Cancelling restores original stored values
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(screen.getByLabelText(/Email Address/i)).toHaveValue('demo@cybershield.test');
  });

  it('prevents duplicate submissions while saving and displays error toast if save fails', async () => {
    let resolveSave;
    const slowUpdateUser = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        })
    );
    mockUseAuthState.override = {
      user: { name: 'Demo User', email: 'demo@cybershield.test', avatarInitials: 'DU', plan: 'Pro' },
      updateUser: slowUpdateUser,
    };

    const { rerender } = render(
      <ToastProvider>
        <Profile />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));
    const nameInput = screen.getByLabelText(/Full Name/i);
    fireEvent.change(nameInput, { target: { value: 'Alice Analyst' } });

    const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveBtn);
    fireEvent.click(saveBtn);

    expect(slowUpdateUser).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Saving\.\.\./i })).toBeDisabled();

    resolveSave();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Edit Profile/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('status')).toHaveTextContent(/Profile updated successfully/i);

    // Failed persistence displays error feedback and stays in edit mode
    const failingUpdate = vi.fn(() => Promise.reject(new Error('Storage quota exceeded')));
    mockUseAuthState.override = {
      user: { name: 'Alice Analyst', email: 'demo@cybershield.test', avatarInitials: 'AA', plan: 'Pro' },
      updateUser: failingUpdate,
    };
    rerender(
      <ToastProvider>
        <Profile />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.getAllByRole('status').some((el) => /Storage quota exceeded/i.test(el.textContent))).toBe(true);
    });
    expect(screen.getByRole('button', { name: /Save Changes/i })).toBeInTheDocument();
    // Ensure imported hook stays referenced cleanly
    expect(typeof useAuth).toBe('function');
  });
});

