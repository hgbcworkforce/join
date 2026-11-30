import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SubmissionModal from '../SubmissionModal';

const { mockGet, mockPost } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
}));

vi.mock('../../../api/axios', () => ({
  default: { get: mockGet, post: mockPost },
}));

const submission = {
  id: 'guest-1',
  fullName: 'Amina Guest',
  status: 'student',
  gender: 'female',
};

const renderModal = ({ onToggleFollowed = vi.fn() } = {}) => render(
  <SubmissionModal
    data={submission}
    onClose={vi.fn()}
    isAdmin={false}
    canUpdateFollowUp
    onToggleFollowed={onToggleFollowed}
    onDelete={vi.fn()}
  />
);

describe('submission follow-up history', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  it('displays saved interactions with outcome, method, author, and timestamp', async () => {
    mockGet.mockResolvedValue({
      data: {
        data: [{
          id: 'note-1',
          note: 'Invited Amina to the newcomers gathering.',
          contactMethod: 'phone',
          outcome: 'reached',
          createdAt: '2026-03-01T10:00:00.000Z',
          author: { id: 'staff-1', fullName: 'Tina Team' },
        }],
      },
    });

    renderModal();

    expect(await screen.findByText('Invited Amina to the newcomers gathering.')).toBeInTheDocument();
    expect(screen.getByText('Reached', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Phone', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Recorded by Tina Team')).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledWith('/first-timers/guest-1/follow-up-notes');
  });

  it('records an interaction without changing follow-up status', async () => {
    const user = userEvent.setup();
    const onToggleFollowed = vi.fn();
    mockGet.mockResolvedValue({ data: { data: [] } });
    mockPost.mockResolvedValue({
      data: {
        data: {
          id: 'note-2',
          note: 'Sent a message.',
          contactMethod: 'whatsapp',
          outcome: 'message_left',
          createdAt: '2026-03-02T10:00:00.000Z',
          author: { id: 'staff-1', fullName: 'Tina Team' },
        },
      },
    });

    renderModal({ onToggleFollowed });

    await screen.findByText('No follow-up interactions have been recorded.');
    await user.type(screen.getByLabelText('Note'), 'Sent a message.');
    await user.selectOptions(screen.getByLabelText('Contact method'), 'whatsapp');
    await user.selectOptions(screen.getByLabelText('Outcome'), 'message_left');
    await user.click(screen.getByRole('button', { name: 'Save interaction' }));

    expect(mockPost).toHaveBeenCalledWith('/first-timers/guest-1/follow-up-notes', {
      note: 'Sent a message.',
      contactMethod: 'whatsapp',
      outcome: 'message_left',
    });
    expect(onToggleFollowed).not.toHaveBeenCalled();
    expect(await screen.findByText('Sent a message.')).toBeInTheDocument();
    expect(screen.getByText('Message left', { selector: 'span' })).toBeInTheDocument();
  });
});
