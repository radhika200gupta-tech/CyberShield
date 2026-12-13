import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardLayout from './DashboardLayout';
import Navbar from './Navbar';
import AICopilotChat from '../security/AICopilotChat';
import { AuthProvider } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeContext';

describe('Responsive layout, navigation, and dialog accessibility (M1)', () => {
  const originalScrollIntoView = Element.prototype.scrollIntoView;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'cybershield-user',
      JSON.stringify({ id: 'u1', name: 'Demo User', email: 'demo@cybershield.test', avatarInitials: 'DU', plan: 'Pro' })
    );
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView;
    vi.restoreAllMocks();
  });

  it('renders skip-to-content link, main landmark, and Escape-dismissible sidebar and notifications', async () => {
    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <ThemeProvider>
          <AuthProvider>
            <DashboardLayout>
              <div>Dashboard Panel Content</div>
            </DashboardLayout>
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    const skipLink = screen.getByRole('link', { name: /Skip to main content/i });
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByLabelText(/Sidebar navigation/i)).toBeInTheDocument();

    // Open mobile sidebar drawer and close with Escape
    const openSidebarBtn = screen.getByRole('button', { name: /Open sidebar/i });
    expect(openSidebarBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(openSidebarBtn);
    expect(openSidebarBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(openSidebarBtn).toHaveAttribute('aria-expanded', 'false');
    });

    // Open notifications dropdown and close with Escape
    const notifBtn = screen.getByRole('button', { name: /Notifications/i });
    expect(notifBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(notifBtn);
    expect(notifBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: /Recent notifications/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: /Recent notifications/i })).not.toBeInTheDocument();
    });
  });

  it('toggles mobile public Navbar menu and dismisses it with Escape', async () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <Navbar />
        </ThemeProvider>
      </MemoryRouter>
    );

    const menuBtn = screen.getByRole('button', { name: /Toggle menu/i });
    expect(menuBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menuBtn);
    expect(menuBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('exposes accessible dialogs, upload labels, session actions, and Escape dismissal in Security Copilot', async () => {
    render(
      <MemoryRouter>
        <AICopilotChat />
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/Ask CyberShield AI Security Copilot/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Upload screenshot or image/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Upload security document/i)).toBeInTheDocument();

    // Open sessions sidebar and confirm rename/delete controls have accessible names
    const sidebarToggle = screen.getByRole('button', { name: /Toggle conversations sidebar/i });
    expect(sidebarToggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(sidebarToggle);
    expect(sidebarToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /^Rename /i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Delete /i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(sidebarToggle).toHaveAttribute('aria-expanded', 'false');
    });

    // Open Voice Commands dialog and dismiss via Escape
    fireEvent.click(screen.getByRole('button', { name: /Voice Commands/i }));
    const dialog = await screen.findByRole('dialog', { name: /Voice Commands Reference Guide/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Voice Commands Reference Guide/i })).not.toBeInTheDocument();
    });

    // Open Tools drawer and dismiss via Escape
    const toolsBtn = screen.getByRole('button', { name: /Cybersecurity Tools/i });
    fireEvent.click(toolsBtn);
    const toolsDrawer = await screen.findByRole('dialog', { name: /Cybersecurity Tools & Playbooks/i });
    expect(toolsDrawer).toHaveAttribute('aria-modal', 'true');
    expect(toolsBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Cybersecurity Tools & Playbooks/i })).not.toBeInTheDocument();
    });
  });
});

