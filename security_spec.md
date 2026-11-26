# Security Specification: TeamPulse Communication Platform

## 1. Data Invariants
1. **User Profile & Presence Invariant**: A user document at `/users/{userId}` can only be created or modified by the authenticated user whose `request.auth.uid == userId`. Users cannot impersonate other users' presence or last seen timestamps.
2. **Channel Access Invariant**: Team channels can be read by authenticated team members. Direct message channels are restricted to participating members.
3. **Encrypted Message Invariant**: A message at `/channels/{channelId}/messages/{messageId}` can only be created by the authenticated author whose `request.auth.uid == incoming().senderId`. Messages cannot be edited once sent, preserving an immutable cryptographic audit trail.
4. **WebRTC Call Signaling Invariant**: A call session at `/calls/{callId}` can only be initiated by the authenticated user whose `request.auth.uid == incoming().callerId`. Call status can only be transitioned by participants (caller or intended receiver).
5. **ICE Candidate Invariant**: Caller candidates can only be written by the call initiator; receiver candidates can only be written by the target participant.
6. **Payload Size Guard**: No unbounded text strings or file blobs exceeding database limits are accepted. File payloads exceeding 800KB are rejected to prevent Denial of Wallet.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Impersonated Presence Spoof**: Attacker (UID `attacker_123`) writes to `/users/alice_456` setting alice's status to 'away' or updating her profile.
2. **Ghost Field Injection**: Attacker injects `{ role: "superadmin" }` or extra unknown keys during user profile update.
3. **Unauthenticated Read of Channel Messages**: Unauthenticated guest attempts to read `/channels/general/messages`.
4. **Spoofed Message Sender**: Attacker sends a message with `senderId: "ceo_999"` but `request.auth.uid == "attacker_123"`.
5. **Forged Message Mutation**: Attacker attempts to update an existing message's `encryptedText` to alter chat history.
6. **Malicious Call Hijack**: Non-participant writes to `/calls/{callId}` attempting to answer or terminate another team's call.
7. **Call Initiation with Fake Caller**: Attacker creates a call document where `callerId` is another user.
8. **Oversized String Payload**: Attacker sends a 5MB junk string in `encryptedText` or `name` field to cause resource exhaustion.
9. **Invalid Path Traversal / Poisoned ID**: Attacker attempts document operations with path variables containing invalid punctuation or non-alphanumeric chars (e.g. `../../admin`).
10. **Direct Message Snooping**: Attacker attempts to read private DM `/channels/{dmId}` where their UID is not in `members`.
11. **Caller Candidate Poisoning**: Receiver writes to `/calls/{callId}/callerCandidates/{id}` instead of receiverCandidates.
12. **Unverified Email Privilege Escalation**: Write attempt when user is not authenticated or email verification is violated where required.
