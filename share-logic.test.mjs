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
  hasSharedEventOnDate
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
