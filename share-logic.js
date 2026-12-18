export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isPlaceholderPeerName(name) {
  if (!name || typeof name !== 'string') return true;
  const trimmed = name.trim();
  return trimmed.length === 0 || /^Người dùng ID\s+\d+$/i.test(trimmed);
}

export function resolvePeerName(peerId, invitesIn = {}, invitesOut = {}, peerNames = {}) {
  const candidates = [
    peerNames?.[peerId],
    invitesIn?.[peerId]?.senderName,
    invitesOut?.[peerId]?.targetName
  ].filter(v => typeof v === 'string' && v.trim().length > 0);

  const realName = candidates.find(name => !isPlaceholderPeerName(name));
  if (realName) return realName.trim();
  if (candidates.length > 0) return candidates[0].trim();
  return 'Người thân';
}

export function isPeerAccepted(peerId, invitesIn = {}, invitesOut = {}) {
  if (!peerId) return false;
  return (
    invitesIn?.[peerId]?.status === 'accepted' ||
    invitesOut?.[peerId]?.status === 'accepted'
  );
}

export function getAcceptedPeers(invitesIn = {}, invitesOut = {}, peerNames = {}) {
  const peers = {};
  const allIds = new Set([
    ...Object.keys(invitesIn || {}),
    ...Object.keys(invitesOut || {})
  ]);

  for (const peerId of allIds) {
    if (isPeerAccepted(peerId, invitesIn, invitesOut)) {
      peers[peerId] = {
        peerId,
        name: resolvePeerName(peerId, invitesIn, invitesOut, peerNames),
        hasIn: invitesIn?.[peerId]?.status === 'accepted',
        hasOut: invitesOut?.[peerId]?.status === 'accepted'
      };
    }
  }
  return peers;
}

export function getPendingInvites(invitesIn = {}, invitesOut = {}, peerNames = {}) {
  const incoming = [];
  const outgoing = [];

  for (const [peerId, inv] of Object.entries(invitesIn || {})) {
    if (inv && inv.status === 'pending' && !isPeerAccepted(peerId, invitesIn, invitesOut)) {
      incoming.push({
        peerId,
        name: resolvePeerName(peerId, invitesIn, invitesOut, peerNames)
      });
    }
  }

  for (const [peerId, inv] of Object.entries(invitesOut || {})) {
    if (inv && inv.status === 'pending' && !isPeerAccepted(peerId, invitesIn, invitesOut)) {
      outgoing.push({
        peerId,
        name: resolvePeerName(peerId, invitesIn, invitesOut, peerNames),
        targetShareId: inv.targetShareId || ''
      });
    }
  }

  return { incoming, outgoing };
}

export function collectSharedEventsForDate(sharedEvents = {}, invitesIn = {}, invitesOut = {}, dateKey, peerNames = {}) {
  const accepted = getAcceptedPeers(invitesIn, invitesOut, peerNames);
  const results = [];

  for (const [peerId, peerInfo] of Object.entries(accepted)) {
    const bucket = sharedEvents?.[peerId];
    if (!bucket || !bucket.events) continue;
    const senderName = !isPlaceholderPeerName(bucket.name) ? bucket.name : peerInfo.name;
    for (const ev of Object.values(bucket.events)) {
      if (ev && ev.date === dateKey) {
        results.push({ ...ev, _senderId: peerId, _senderName: senderName });
      }
    }
  }
  return results;
}

export function collectUpcomingSharedEvents(sharedEvents = {}, invitesIn = {}, invitesOut = {}, todayKey, peerNames = {}) {
  const accepted = getAcceptedPeers(invitesIn, invitesOut, peerNames);
  const results = [];

  for (const [peerId, peerInfo] of Object.entries(accepted)) {
    const bucket = sharedEvents?.[peerId];
    if (!bucket || !bucket.events) continue;
    const senderName = !isPlaceholderPeerName(bucket.name) ? bucket.name : peerInfo.name;
    for (const ev of Object.values(bucket.events)) {
      if (ev && typeof ev.date === 'string' && ev.date > todayKey) {
        results.push({ ...ev, _type: 'shared', _senderId: peerId, _senderName: senderName });
      }
    }
  }
  return results;
}

export function hasSharedEventOnDate(sharedEvents = {}, invitesIn = {}, invitesOut = {}, dateKey) {
  for (const [peerId, bucket] of Object.entries(sharedEvents || {})) {
    if (!isPeerAccepted(peerId, invitesIn, invitesOut)) continue;
    if (Object.values(bucket?.events || {}).some(ev => ev && ev.date === dateKey)) {
      return true;
    }
  }
  return false;
}
