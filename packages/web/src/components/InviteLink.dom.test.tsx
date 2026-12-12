import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { InviteLink } from './InviteLink';

function setup(isOwner = true) {
  const invite = {
    link: 'https://example.org/s/party',
    copied: false,
    changing: false,
    sharingOff: false,
    needsPeople: true,
    copy: vi.fn(async () => {}),
  };
  const props = { groupName: 'Road trip', isOwner, invite, onRotate: vi.fn(), onRevoke: vi.fn() };
  const { rerender } = render(<InviteLink {...props} />);
  return { user: userEvent.setup(), props, rerender };
}

it('keeps copying and manual selection available to a member without granting link management', async () => {
  const { user, props, rerender } = setup(false);
  expect(screen.getByRole('heading', { name: 'Invite to Road trip' })).toBeInTheDocument();
  expect(screen.getByText(/choose your name and sign in/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Turn off' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Replace link' })).toBeNull();
  const link = screen.getByRole<HTMLInputElement>('textbox', { name: 'Share link' });
  await user.tab();
  expect(link).toHaveFocus();
  expect(link.readOnly).toBe(true);
  expect(link.selectionStart).toBe(0);
  expect(link.selectionEnd).toBe(props.invite.link.length);
  await user.click(screen.getByRole('button', { name: 'Copy invite link' }));
  expect(props.invite.copy).toHaveBeenCalledOnce();
  rerender(<InviteLink {...props} invite={{ ...props.invite, copied: true, needsPeople: false }} />);
  expect(screen.getByRole('status')).toHaveTextContent('Invite link copied.');
  expect(screen.queryByText(/choose your name and sign in/)).toBeNull();
});

it('routes owner actions separately and blocks copying and changes while replacing the link', async () => {
  const { user, props, rerender } = setup();
  await user.click(screen.getByRole('button', { name: 'Replace link' }));
  expect(props.onRotate).toHaveBeenCalledOnce();
  expect(props.onRevoke).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Turn off' }));
  expect(props.onRevoke).toHaveBeenCalledOnce();
  rerender(<InviteLink {...props} invite={{ ...props.invite, changing: true }} />);
  expect(screen.getByRole('status')).toHaveTextContent('Updating invite link');
  expect(screen.getByRole('textbox')).toBeDisabled();
  for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
  rerender(<InviteLink {...props} invite={{ ...props.invite, link: null, sharingOff: true }} />);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent('The invite link is off.');
});
