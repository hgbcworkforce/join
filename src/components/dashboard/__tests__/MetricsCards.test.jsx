import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MetricsCards from '../MetricsCards';

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock('../../../api/axios', () => ({
  default: { get: mockGet },
}));

describe('dashboard metrics cards', () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it('displays valid zero metrics without requesting a paginated submissions list', async () => {
    mockGet.mockResolvedValue({
      data: {
        data: {
          totalSubmissions: 0,
          totalAccounts: 0,
          retainedSubmissions: 0,
          dailySubmissions: 0,
          followedUp: 0,
          followUpCompletion: 0,
          topDiscoverySource: 'None',
          topDiscoveryCount: 0,
          topDiscoveryShare: 0,
          discoverySourcesBreakdown: {},
        },
      },
    });

    render(<MetricsCards />);

    expect(await screen.findAllByText('0')).toHaveLength(3);
    for (const heading of ['Total Submissions', 'Total Accounts', 'Submissions Today']) {
      expect(within(screen.getByRole('heading', { name: heading }).parentElement).getByText('0')).toBeInTheDocument();
    }
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledWith('/metrics');
  });

  it('shows an unavailable state when metrics fail instead of using page-level totals', async () => {
    mockGet.mockRejectedValue(new Error('Metrics service unavailable'));

    render(<MetricsCards />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Dashboard metrics are unavailable');
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledWith('/metrics');
  });
});
