/**
 * موجه المسارات (Hash Router) — تنقل حر ١٠٠٪ بدون أي أقفال
 * أمثلة:
 *   #/
 *   #/religion
 *   #/religion/u1/l1
 *   #/math/u1/l1
 *   #/foundation/repeated-addition
 *   #/report
 */

export function parseRoute(hashStr = window.location.hash) {
  const cleaned = String(hashStr || '')
    .replace(/^#\/?/, '')
    .replace(/\/+$/, '')
    .trim();

  if (!cleaned) {
    return { name: 'home', parts: [], raw: '#/' };
  }

  const parts = cleaned.split('/').filter(Boolean);
  if (parts[0] === 'report') {
    return { name: 'report', parts, raw: `#/${cleaned}` };
  }
  if (parts[0] === 'journey') {
    return { name: 'journey', parts, raw: `#/${cleaned}` };
  }
  if (parts[0] === 'foundation' && parts.length >= 2) {
    return {
      name: 'foundation',
      subject: 'foundation',
      slug: parts[1],
      parts,
      raw: `#/${cleaned}`
    };
  }
  if (parts.length === 1) {
    return {
      name: 'subject',
      subject: parts[0],
      parts,
      raw: `#/${cleaned}`
    };
  }
  if (parts.length >= 3) {
    return {
      name: 'lesson',
      subject: parts[0],
      unit: parts[1],
      lesson: parts[2],
      parts,
      raw: `#/${cleaned}`
    };
  }
  return { name: 'home', parts: [], raw: '#/' };
}

export function navigate(route) {
  const target = route.startsWith('#') ? route : `#${route.startsWith('/') ? '' : '/'}${route}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}
