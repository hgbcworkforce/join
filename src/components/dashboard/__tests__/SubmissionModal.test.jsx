import { fireEvent, render, screen } from '@testing-library/react';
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
  createdAt: '2026-01-03T00:00:00.000Z',
};

const renderModal = ({
  onToggleFollowed = vi.fn(),
  canConfirmFormalMembership = false,
  isTeamMember = true,
} = {}) => render(
  <SubmissionModal
    data={submission}
    onClose={vi.fn()}
    isAdmin={false}
    canUpdateFollowUp
    canConfirmFormalMembership={canConfirmFormalMembership}
    isTeamMember={isTeamMember}
    onToggleFollowed={onToggleFollowed}
    onDelete={vi.fn()}
  />
);

describe('submission follow-up history', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockGet.mockImplementation(() => Promise.resolve({ data: { data: [] } }));
  });

  it('displays saved interactions with outcome, method, author, and timestamp', async () => {
    mockGet.mockImplementation((path) => Promise.resolve({
      data: {
        data: path.endsWith('/follow-up-notes') ? [{
          id: 'note-1',
          note: 'Invited Amina to the newcomers gathering.',
          contactMethod: 'phone',
          outcome: 'reached',
          createdAt: '2026-03-01T10:00:00.000Z',
          author: { id: 'staff-1', fullName: 'Tina Team' },
        }] : [],
      },
    }));

    renderModal();

    expect(await screen.findByText('Invited Amina to the newcomers gathering.')).toBeInTheDocument();
    expect(screen.getByText('Reached', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Phone', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Recorded by Tina Team')).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledWith('/first-timers/guest-1/follow-up-notes');
    expect(mockGet).toHaveBeenCalledWith('/first-timers/guest-1/engagement-events');
  });

  it('records an interaction without changing follow-up status', async () => {
    const onToggleFollowed = vi.fn();
    mockGet.mockImplementation(() => Promise.resolve({ data: { data: [] } }));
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
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Sent a message.' } });
    fireEvent.change(screen.getByLabelText('Contact method'), { target: { value: 'whatsapp' } });
    fireEvent.change(screen.getByLabelText('Outcome'), { target: { value: 'message_left' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save interaction' }));

    expect(mockPost).toHaveBeenCalledWith('/first-timers/guest-1/follow-up-notes', {
      note: 'Sent a message.',
      contactMethod: 'whatsapp',
      outcome: 'message_left',
    });
    expect(onToggleFollowed).not.toHaveBeenCalled();
    expect(await screen.findByText('Sent a message.')).toBeInTheDocument();
    expect(screen.getByText('Message left', { selector: 'span' })).toBeInTheDocument();
  });

  it('requires complete interaction details before a team member marks a guest as followed', async () => {
    const user = userEvent.setup();
    const onToggleFollowed = vi.fn().mockResolvedValue({
      id: 'status-note-1',
      note: 'Called Amina and invited her.',
      contactMethod: 'whatsapp',
      outcome: 'reached',
      createdAt: '2026-03-03T10:00:00.000Z',
      author: { id: 'staff-1', fullName: 'Tina Team' },
    });
    renderModal({ onToggleFollowed });

    await screen.findByText('No follow-up interactions have been recorded.');
    const markFollowedButton = screen.getByRole('button', {
      name: 'Save interaction & Mark as Followed',
    });
    await user.click(markFollowedButton);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter an interaction note before marking this guest as followed.'
    );
    expect(onToggleFollowed).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Note'), 'Called Amina and invited her.');
    await user.selectOptions(screen.getByLabelText('Contact method'), 'whatsapp');
    await user.selectOptions(screen.getByLabelText('Outcome'), 'reached');
    await user.click(markFollowedButton);

    expect(onToggleFollowed).toHaveBeenCalledWith(submission, {
      note: 'Called Amina and invited her.',
      contactMethod: 'whatsapp',
      outcome: 'reached',
    });
    expect(await screen.findByText('Called Amina and invited her.')).toBeInTheDocument();
  });

  it('preserves direct follow-up status updates for non-team roles', async () => {
    const user = userEvent.setup();
    const onToggleFollowed = vi.fn().mockResolvedValue(null);
    renderModal({ onToggleFollowed, isTeamMember: false });

    await screen.findByText('No follow-up interactions have been recorded.');
    await user.click(screen.getByRole('button', { name: 'Mark as Followed' }));

    expect(onToggleFollowed).toHaveBeenCalledWith(submission);
  });

  it('records journey events and only exposes formal membership to authorized roles', async () => {
    const user = userEvent.setup();
    const occurredAt = '2026-03-05T12:00';
    mockGet.mockImplementation(() => Promise.resolve({ data: { data: [] } }));
    mockPost.mockResolvedValue({
      data: {
        data: {
          id: 'event-1',
          eventType: 'connected_with_team',
          occurredAt: new Date(occurredAt).toISOString(),
          recordedBy: { id: 'staff-1', fullName: 'Tina Team' },
        },
      },
    });

    renderModal();

    expect(await screen.findByText('No engagement events have been recorded.')).toBeInTheDocument();
    const eventSelect = screen.getByLabelText('Event');
    expect(screen.queryByRole('option', { name: 'Formal member' })).not.toBeInTheDocument();
    await user.selectOptions(eventSelect, 'connected_with_team');
    fireEvent.change(screen.getByLabelText('When did it happen?'), { target: { value: occurredAt } });
    await user.click(screen.getByRole('button', { name: 'Save journey event' }));

    expect(mockPost).toHaveBeenCalledWith('/first-timers/guest-1/engagement-events', {
      eventType: 'connected_with_team',
      occurredAt: new Date(occurredAt).toISOString(),
    });
    expect(await screen.findByText('Connected with a follow-up team', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('Recorded by Tina Team')).toBeInTheDocument();
  });

  it('offers formal-membership confirmation to authorized roles', async () => {
    const user = userEvent.setup();
    renderModal({ canConfirmFormalMembership: true });

    await user.selectOptions(await screen.findByLabelText('Event'), 'formal_member');

    expect(screen.getByLabelText('Event')).toHaveValue('formal_member');
  });
});
