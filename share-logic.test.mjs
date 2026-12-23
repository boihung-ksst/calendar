import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  isPlaceholderPeerName,
  resolvePeerName,
  isPeerAccepted,
  getAcceptedPeers,
  getPendingInvites,
  collectSharedEventsForDate,
  collectUpcomingSharedEvents,
  hasSharedEventOnDate,
  maskDisplayName,
  buildShareCandidates,
  filterShareCandidates,
  parseDateInputValue,
  formatDateInputValue,
  computeSwipeDragOffset,
  resolveSwipeNavigation
} from './share-logic.js';

test('getAcceptedPeers returns peers accepted via invitesOut (sender sees receiver events)', () => {
  const invitesIn = {};
  const invitesOut = {
    userB: { targetName: 'Minh Anh', targetShareId: '2345', status: 'accepted' }
  };

  assert.equal(isPeerAccepted('userB', invitesIn, invitesOut), true);
  const peers = getAcceptedPeers(invitesIn, invitesOut);
  assert.deepEqual(Object.keys(peers), ['userB']);
  assert.equal(peers.userB.name, 'Minh Anh');
});

test('getAcceptedPeers returns peers accepted via invitesIn (receiver sees sender events)', () => {
  const invitesIn = {
    userA: { senderName: 'Hùng', status: 'accepted' }
  };
  const invitesOut = {};

  assert.equal(isPeerAccepted('userA', invitesIn, invitesOut), true);
  const peers = getAcceptedPeers(invitesIn, invitesOut);
  assert.deepEqual(Object.keys(peers), ['userA']);
  assert.equal(peers.userA.name, 'Hùng');
});

test('getAcceptedPeers deduplicates mutual invites and prefers real name over placeholder', () => {
  const invitesIn = {
    userB: { senderName: 'Minh Anh', status: 'accepted' }
  };
  const invitesOut = {
    userB: { targetName: 'Người dùng ID 2345', status: 'accepted' }
  };

  const peers = getAcceptedPeers(invitesIn, invitesOut);
  assert.deepEqual(Object.keys(peers), ['userB']);
  assert.equal(peers.userB.name, 'Minh Anh');
});

test('pending invites are never treated as accepted and are excluded once connected', () => {
  const invitesIn = {
    userC: { senderName: 'Lan', status: 'pending' },
    userB: { senderName: 'Minh Anh', status: 'accepted' }
  };
  const invitesOut = {
    userD: { targetName: 'Nam', targetShareId: '8888', status: 'pending' },
    userB: { targetName: 'Minh Anh', targetShareId: '2345', status: 'pending' }
  };

  assert.equal(isPeerAccepted('userC', invitesIn, invitesOut), false);
  assert.equal(isPeerAccepted('userD', invitesIn, invitesOut), false);
  assert.equal(isPeerAccepted('userB', invitesIn, invitesOut), true);

  const pending = getPendingInvites(invitesIn, invitesOut);
  assert.deepEqual(pending.incoming.map(p => p.peerId), ['userC']);
  assert.deepEqual(pending.outgoing.map(p => p.peerId), ['userD']);
});

test('sender sees receiver events on exact date, upcoming list, and calendar dot', () => {
  const invitesIn = {};
  const invitesOut = {
    userB: { targetName: 'Người dùng ID 2345', status: 'accepted' }
  };
  const peerNames = { userB: 'Minh Anh' };
  const sharedEvents = {
    userB: {
      name: 'Người dùng ID 2345',
      events: {
        ev1: { id: 'ev1', title: 'Đi siêu thị', date: '2026-12-18', desc: 'Mua rau' },
        ev2: { id: 'ev2', title: 'Ăn tối cuối tuần', date: '2026-12-20', desc: '' }
      }
    }
  };

  const todayEvents = collectSharedEventsForDate(sharedEvents, invitesIn, invitesOut, '2026-12-18', peerNames);
  assert.equal(todayEvents.length, 1);
  assert.equal(todayEvents[0].title, 'Đi siêu thị');
  assert.equal(todayEvents[0]._senderName, 'Minh Anh');

  const upcoming = collectUpcomingSharedEvents(sharedEvents, invitesIn, invitesOut, '2026-12-18', peerNames);
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].title, 'Ăn tối cuối tuần');
  assert.equal(upcoming[0]._senderName, 'Minh Anh');

  assert.equal(hasSharedEventOnDate(sharedEvents, invitesIn, invitesOut, '2026-12-18'), true);
  assert.equal(hasSharedEventOnDate(sharedEvents, invitesIn, invitesOut, '2026-12-19'), false);
});

test('disconnected peer events disappear immediately', () => {
  const sharedEvents = {
    userB: {
      name: 'Minh Anh',
      events: {
        ev1: { id: 'ev1', title: 'Họp gia đình', date: '2026-12-18' }
      }
    }
  };

  assert.equal(collectSharedEventsForDate(sharedEvents, {}, {}, '2026-12-18').length, 0);
  assert.equal(hasSharedEventOnDate(sharedEvents, {}, {}, '2026-12-18'), false);
});

test('isPlaceholderPeerName and resolvePeerName handle fallback names cleanly', () => {
  assert.equal(isPlaceholderPeerName('Người dùng ID 1234'), true);
  assert.equal(isPlaceholderPeerName('Minh Anh'), false);
  assert.equal(resolvePeerName('u1', {}, { u1: { targetName: 'Người dùng ID 1234' } }, { u1: 'Thảo' }), 'Thảo');
});

test('escapeHtml escapes special characters', () => {
  assert.equal(escapeHtml('<script>"a" & \'b\'</script>'), '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;');
});

test('maskDisplayName hides part of each word while keeping initials recognizable', () => {
  assert.equal(maskDisplayName('Nguyễn Bội Hùng'), 'N**** B** H***');
  assert.equal(maskDisplayName('Minh Anh'), 'M*** A**');
  assert.equal(maskDisplayName('An'), 'A*');
  assert.equal(maskDisplayName('A'), '*');
  assert.equal(maskDisplayName('Trần   Văn   Nam'), 'T*** V** N**');
  assert.equal(maskDisplayName('   '), '***');
  assert.equal(maskDisplayName(''), '***');
  assert.equal(maskDisplayName(null), '***');
});

test('buildShareCandidates excludes current user, masks names, sets statuses, and sorts cleanly', () => {
  const allUsers = {
    me: { authUid: 'me', name: 'Tài Khoản Tôi', shareId: '1000' },
    uAvail2: { authUid: 'uAvail2', name: 'Nguyễn Minh Quân', shareId: '5021' },
    uAccepted: { authUid: 'uAccepted', name: 'Lê Thị Hoa', shareId: '1100' },
    uOutgoing: { authUid: 'uOutgoing', name: 'Trần Gia Bảo', shareId: '2200' },
    uIncoming: { authUid: 'uIncoming', name: 'Phạm Thùy Linh', shareId: '4400' },
    uAvail1: { authUid: 'uAvail1', name: 'Đặng An', shareId: '3001' },
    malformed: { authUid: 'malformed', name: '', shareId: '9999' }
  };
  const invitesIn = {
    uIncoming: { senderName: 'Phạm Thùy Linh', status: 'pending' },
    uAccepted: { senderName: 'Lê Thị Hoa', status: 'accepted' }
  };
  const invitesOut = {
    uOutgoing: { targetName: 'T*** G** B**', targetShareId: '2200', status: 'pending' }
  };

  const list = buildShareCandidates(allUsers, 'me', invitesIn, invitesOut);
  assert.deepEqual(
    list.map(item => [item.uid, item.shareId, item.maskedName, item.status, item.selectable]),
    [
      ['uIncoming', '4400', 'P*** T*** L***', 'incoming_pending', true],
      ['uAvail1', '3001', 'Đ*** A*', 'available', true],
      ['uAvail2', '5021', 'N**** M*** Q***', 'available', true],
      ['uOutgoing', '2200', 'T*** G** B**', 'outgoing_pending', false],
      ['uAccepted', '1100', 'L* T** H**', 'accepted', false]
    ]
  );
  // Ensure raw unmasked name is never attached to candidate objects
  assert.equal('name' in list[0], false);
});

test('filterShareCandidates matches by ID and masked name without leaking hidden full names', () => {
  const candidates = buildShareCandidates(
    {
      u1: { authUid: 'u1', name: 'Minh Anh', shareId: '2345' },
      u2: { authUid: 'u2', name: 'Hoàng Nam', shareId: '7890' }
    },
    'me'
  );

  assert.deepEqual(filterShareCandidates(candidates, '').map(c => c.uid), ['u1', 'u2']);
  assert.deepEqual(filterShareCandidates(candidates, '234').map(c => c.uid), ['u1']);
  assert.deepEqual(filterShareCandidates(candidates, 'H****').map(c => c.uid), ['u2']);
  assert.deepEqual(filterShareCandidates(candidates, 'Minh').map(c => c.uid), []);
  assert.deepEqual(filterShareCandidates(candidates, 'Hoàng').map(c => c.uid), []);
});

test('parseDateInputValue validates real calendar dates and formatDateInputValue formats cleanly', () => {
  assert.deepEqual(parseDateInputValue('2027-02-15'), { day: 15, month: 2, year: 2027 });
  assert.deepEqual(parseDateInputValue('2028-02-29'), { day: 29, month: 2, year: 2028 });
  assert.equal(parseDateInputValue('2026-02-29'), null);
  assert.equal(parseDateInputValue('2026-04-31'), null);
  assert.equal(parseDateInputValue('1899-12-31'), null);
  assert.equal(parseDateInputValue('2101-01-01'), null);
  assert.equal(parseDateInputValue(''), null);
  assert.equal(parseDateInputValue('not-a-date'), null);

  assert.equal(formatDateInputValue({ day: 5, month: 3, year: 2027 }), '2027-03-05');
});

test('computeSwipeDragOffset applies smooth tracking and rubber-band edge resistance', () => {
  // Leading edge resistance on first tab swiping right
  const edgeRight = computeSwipeDragOffset(100, 0, 4, 390);
  assert.equal(edgeRight, 22);
  // Clamped edge resistance on huge drag
  assert.equal(computeSwipeDragOffset(500, 0, 4, 390), 48);
  // Trailing edge resistance on last tab swiping left
  assert.equal(computeSwipeDragOffset(-100, 3, 4, 390), -22);
  // Normal drag toward an adjacent tab tracks smoothly
  assert.equal(computeSwipeDragOffset(-80, 1, 4, 390), -68);
});

test('resolveSwipeNavigation handles distance, fast flicks, vertical scroll, and boundaries', () => {
  // Standard horizontal swipe left -> forward
  assert.deepEqual(
    resolveSwipeNavigation({ dx: -70, dy: 8, elapsedMs: 220, currentIndex: 0, tabCount: 4 }),
    { shouldSwitch: true, nextIndex: 1, direction: 'forward' }
  );
  // Fast short flick right -> backward
  assert.deepEqual(
    resolveSwipeNavigation({ dx: 36, dy: 4, elapsedMs: 80, currentIndex: 2, tabCount: 4 }),
    { shouldSwitch: true, nextIndex: 1, direction: 'backward' }
  );
  // Slow short drag -> does not switch
  assert.deepEqual(
    resolveSwipeNavigation({ dx: -30, dy: 5, elapsedMs: 400, currentIndex: 1, tabCount: 4 }),
    { shouldSwitch: false, nextIndex: 1, direction: null }
  );
  // Vertical scroll dominates -> does not switch
  assert.deepEqual(
    resolveSwipeNavigation({ dx: -60, dy: 80, elapsedMs: 180, currentIndex: 1, tabCount: 4 }),
    { shouldSwitch: false, nextIndex: 1, direction: null }
  );
  // Boundary clamp on first and last tabs
  assert.deepEqual(
    resolveSwipeNavigation({ dx: 90, dy: 5, elapsedMs: 150, currentIndex: 0, tabCount: 4 }),
    { shouldSwitch: false, nextIndex: 0, direction: null }
  );
  assert.deepEqual(
    resolveSwipeNavigation({ dx: -90, dy: 5, elapsedMs: 150, currentIndex: 3, tabCount: 4 }),
    { shouldSwitch: false, nextIndex: 3, direction: null }
  );
});



