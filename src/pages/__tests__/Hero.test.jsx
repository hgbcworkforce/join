import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Hero from '../Hero';

const { mockPost } = vi.hoisted(() => ({ mockPost: vi.fn() }));

vi.mock('../../api/axios', () => ({
  default: { post: mockPost },
}));

const renderHero = () => {
  vi.useFakeTimers();
  const view = render(
    <MemoryRouter>
      <Hero />
    </MemoryRouter>
  );
  act(() => {
    vi.advanceTimersByTime(8000);
  });
  vi.useRealTimers();
  return view;
};

const setField = (container, name, value) => {
  fireEvent.change(container.querySelector(`[name="${name}"]`), {
    target: { value },
  });
};

const fillValidForm = (container) => {
  setField(container, 'fullName', 'Jordan Example');
  setField(container, 'gender', 'male');
  setField(container, 'dateOfBirth', '1995-03-12');
  setField(container, 'phoneNumber', '08000000000');
  setField(container, 'email', 'jordan@example.org');
  setField(container, 'residenceAddress', '12 Example Street');
  setField(container, 'status', 'other');
  setField(container, 'otherStatus', 'Community volunteer');
  setField(container, 'howDidYouHear', 'friend');
};

describe('first-timer submission form', () => {
  beforeEach(() => {
    mockPost.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows validation errors and does not send an incomplete submission', async () => {
    renderHero();

    fireEvent.click(screen.getByRole('button', { name: 'Complete Registration' }));

    expect(await screen.findByText('Full name is required')).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('displays the privacy notice and keeps prayer requests optional', () => {
    const { container } = renderHero();
    const privacyNotice = screen.getByRole('region', { name: 'Privacy and data use' });
    const prayerRequest = container.querySelector('[name="prayerRequests"]');

    expect(privacyNotice).toHaveTextContent('13 months');
    expect(within(privacyNotice).getByRole('link', { name: 'contacthgbc@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:contacthgbc@gmail.com'
    );
    expect(prayerRequest).not.toHaveAttribute('required');
  });

  it('shows success after submission and resets the form', async () => {
    mockPost.mockResolvedValue({ data: { success: true } });
    const { container } = renderHero();
    fillValidForm(container);

    fireEvent.click(screen.getByRole('button', { name: 'Complete Registration' }));

    expect(await screen.findByRole('heading', { name: "You're part of the family!" })).toBeInTheDocument();
    expect(mockPost).toHaveBeenCalledWith('/first-timers', expect.objectContaining({
      fullName: 'Jordan Example',
      email: 'jordan@example.org',
      status: 'other',
    }));
    expect(container.querySelector('[name="fullName"]').value).toBe('');
  });

  it('displays API errors and allows the form to be retried', async () => {
    mockPost.mockRejectedValue({
      response: { data: { message: 'Submission service unavailable' } },
    });
    const { container } = renderHero();
    fillValidForm(container);

    fireEvent.click(screen.getByRole('button', { name: 'Complete Registration' }));

    expect(await screen.findByText('Submission service unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Complete Registration' })).toBeEnabled();
  });
});
