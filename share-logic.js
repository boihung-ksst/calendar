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

export function maskDisplayName(name) {
  if (!name || typeof name !== 'string') return '***';
  const trimmed = name.trim();
  if (!trimmed) return '***';

  return trimmed
    .split(/\s+/)
    .map(word => {
      const chars = Array.from(word);
      if (chars.length <= 1) return '*';
      const maskLen = Math.min(chars.length - 1, 4);
      return chars[0] + '*'.repeat(maskLen);
    })
    .join(' ');
}

const CANDIDATE_ORDER = {
  incoming_pending: 0,
  available: 1,
  outgoing_pending: 2,
  accepted: 3
};

export function buildShareCandidates(allUsers = {}, currentUid, invitesIn = {}, invitesOut = {}) {
  const candidates = [];

  for (const [uid, userData] of Object.entries(allUsers || {})) {
    if (!uid || uid === currentUid || !userData) continue;
    const shareId = String(userData.shareId || '').trim();
    const rawName = String(userData.name || '').trim();
    if (!shareId || !rawName) continue;

    let status = 'available';
    if (isPeerAccepted(uid, invitesIn, invitesOut)) {
      status = 'accepted';
    } else if (invitesIn?.[uid]?.status === 'pending') {
      status = 'incoming_pending';
    } else if (invitesOut?.[uid]?.status === 'pending') {
      status = 'outgoing_pending';
    }

    candidates.push({
      uid,
      shareId,
      maskedName: maskDisplayName(rawName),
      status,
      selectable: status === 'available' || status === 'incoming_pending'
    });
  }

  return candidates.sort((a, b) => {
    const rankDiff = CANDIDATE_ORDER[a.status] - CANDIDATE_ORDER[b.status];
    if (rankDiff !== 0) return rankDiff;
    return a.shareId.localeCompare(b.shareId);
  });
}

export function filterShareCandidates(candidates = [], query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return candidates;
  return candidates.filter(item =>
    item.shareId.toLowerCase().includes(q) ||
    item.maskedName.toLowerCase().includes(q)
  );
}

export function parseDateInputValue(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { day, month, year };
}

export function formatDateInputValue(dateObj) {
  if (!dateObj) return '';
  const y = String(dateObj.year).padStart(4, '0');
  const m = String(dateObj.month).padStart(2, '0');
  const d = String(dateObj.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeSwipeDragOffset(dx, currentIndex, tabCount, viewportWidth = 390) {
  if (!Number.isFinite(dx) || tabCount <= 1) return 0;
  const isAtLeadingEdge = currentIndex <= 0 && dx > 0;
  const isAtTrailingEdge = currentIndex >= tabCount - 1 && dx < 0;

  if (isAtLeadingEdge || isAtTrailingEdge) {
    const dampened = dx * 0.22;
    return Math.max(-48, Math.min(48, dampened));
  }

  const maxOffset = Math.max(120, viewportWidth * 0.42);
  return Math.max(-maxOffset, Math.min(maxOffset, dx * 0.85));
}

export function resolveSwipeNavigation({ dx = 0, dy = 0, elapsedMs = 200, currentIndex = 0, tabCount = 4 } = {}) {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < 24 || absX < absY * 1.15 || elapsedMs > 1000) {
    return { shouldSwitch: false, nextIndex: currentIndex, direction: null };
  }

  const velocity = absX / Math.max(elapsedMs, 16);
  const passedThreshold = absX >= 54 || (absX >= 28 && velocity >= 0.32);
  if (!passedThreshold) {
    return { shouldSwitch: false, nextIndex: currentIndex, direction: null };
  }

  const direction = dx < 0 ? 'forward' : 'backward';
  const candidateIndex = direction === 'forward' ? currentIndex + 1 : currentIndex - 1;
  if (candidateIndex < 0 || candidateIndex >= tabCount) {
    return { shouldSwitch: false, nextIndex: currentIndex, direction: null };
  }

  return { shouldSwitch: true, nextIndex: candidateIndex, direction };
}



