import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Overview from '../Overview';

const { mockGet, mockUseAuth } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockUseAuth: vi.fn(),
}));

vi.mock('../../../api/axios', () => ({
  default: { get: mockGet },
}));

vi.mock('../../../context/useAuth', () => ({
  useAuth: mockUseAuth,
}));

vi.mock('../../../components/dashboard/DashboardAnalytics', () => ({
  default: () => <div data-testid="dashboard-analytics" />,
}));

describe('dashboard overview', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockUseAuth.mockReset();
  });

  it('shows assigned results for team members without organization-wide metrics', async () => {
    mockUseAuth.mockReturnValue({ user: { role: 'team_member' } });
    mockGet.mockResolvedValue({
      data: {
        data: [{
          id: 'guest-1',
          fullName: 'Jordan Example',
          gender: 'female',
          email: 'jordan@example.org',
          phoneNumber: '08000000000',
          status: 'student',
          membershipInterest: 'interested',
        }],
      },
    });

    render(<Overview />);

    expect(await screen.findByText('Jordan Example')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-analytics')).not.toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledWith('/first-timers?page=1&limit=5');
  });

  it('shows metrics and the empty state to an administrator when no submissions exist', async () => {
    mockUseAuth.mockReturnValue({ user: { role: 'admin' } });
    mockGet.mockResolvedValue({ data: { data: [] } });

    render(<Overview />);

    expect(await screen.findByText('No submissions found.')).toBeInTheDocument();
    expect(screen.getByTestId('dashboard-analytics')).toBeInTheDocument();
  });
});
