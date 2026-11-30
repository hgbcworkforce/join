import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { USER_ROLE } from '../../../../shared/userRoles.js';
import TeamMembers from '../TeamMembers';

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

describe('team member role display', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockUseAuth.mockReset();
  });

  it('displays the supported roles without a super-admin role', async () => {
    mockUseAuth.mockReturnValue({ user: null });
    mockGet.mockResolvedValue({
      data: {
        data: [
          {
            id: 'admin-user',
            fullName: 'Amina Admin',
            email: 'admin@example.org',
            role: USER_ROLE.ADMIN,
            isActive: true,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'pastor-user',
            fullName: 'Peter Pastor',
            email: 'pastor@example.org',
            role: USER_ROLE.PASTOR,
            isActive: true,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'team-user',
            fullName: 'Tina Team',
            email: 'team@example.org',
            role: USER_ROLE.TEAM_MEMBER,
            isActive: true,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    });

    render(<TeamMembers />);

    const adminName = await screen.findByText('Amina Admin');
    const adminRow = adminName.closest('tr');
    const pastorRow = screen.getByText('Peter Pastor').closest('tr');
    const teamMemberRow = screen.getByText('Tina Team').closest('tr');

    expect(within(adminRow).getByText('Administrator')).toBeInTheDocument();
    expect(within(pastorRow).getByText('Pastor / Minister')).toBeInTheDocument();
    expect(within(teamMemberRow).getByText('Team Member')).toBeInTheDocument();
    expect(screen.queryByText('Super Admin')).not.toBeInTheDocument();
  });
});
