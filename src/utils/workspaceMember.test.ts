import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWorkspaceYouMember,
  isRemovedWorkspaceMember,
  getWorkspaceMemberCapabilities,
} from './workspaceMember.ts';

test('isWorkspaceYouMember identifies legacy "You" and "You (Workspace Member)" profiles', () => {
  assert.equal(
    isWorkspaceYouMember({
      id: 'ws_emp_12345',
      displayName: 'You (Workspace Member)',
      email: 'employee@teampulse.workspace',
    }),
    true
  );

  assert.equal(
    isWorkspaceYouMember({
      id: 'user_99',
      displayName: 'You',
      email: 'custom@company.com',
    }),
    true
  );
});

test('isRemovedWorkspaceMember identifies both "You" and "Sarah Chen" for removal', () => {
  assert.equal(
    isRemovedWorkspaceMember({
      id: 'ws_employee_primary',
      displayName: 'You',
      email: 'employee@teampulse.workspace',
    }),
    true
  );

  assert.equal(
    isRemovedWorkspaceMember({
      id: 'emp_sarah_chen_teampulse_work',
      displayName: 'Sarah Chen',
      email: 'sarah.chen@teampulse.work',
    }),
    true
  );

  assert.equal(
    isRemovedWorkspaceMember({
      displayName: 'Sarah Chen',
    }),
    true
  );

  assert.equal(
    isRemovedWorkspaceMember({
      id: 'user_avani',
      displayName: 'Avani Vekariya',
      email: 'avani@company.com',
    }),
    false
  );
});

test('getWorkspaceMemberCapabilities enables chat, voiceMessage, and fileSharing for remaining members', () => {
  const caps = getWorkspaceMemberCapabilities({
    id: 'user_avani',
    displayName: 'Avani Vekariya',
  });
  assert.equal(caps.chat, true);
  assert.equal(caps.voiceMessage, true);
  assert.equal(caps.fileSharing, true);
});
