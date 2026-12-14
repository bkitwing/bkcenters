import type { Center } from '@/lib/types';
import { getCenterByCode } from '@/lib/serverCenterData';
import { formatCenterName } from '@/lib/formatPlaceName';
import { phoneToTel, splitPhoneField } from '@/lib/phone';

/**
 * Campus center data, shared by each campus's home and contact routes so both
 * pages (and their JSON-LD) show one name, address and phone set. Server-side:
 * client components import only the types.
 */

export type CampusPhone = { display: string; tel: string };

export type CampusVisitInfo = {
  addressLines: string[];
  phones: CampusPhone[];
  email: string;
};

type MergeOptions = {
  /** Keep the campus's own name instead of the Strapi one. */
  keepName?: boolean;
  /** Keep the campus's own map pin instead of the Strapi coordinates. */
  keepCoords?: boolean;
};

/** The live Strapi record for the campus, filled in from its fallback where blank. */
export function mergeCampusCenter(
  fallback: Center,
  live: Center | null | undefined,
  { keepName = false, keepCoords = false }: MergeOptions = {}
): Center {
  if (!live) return fallback;
  return {
    ...fallback,
    ...live,
    name: keepName ? fallback.name : live.name || fallback.name,
    address: {
      line1: live.address?.line1 || fallback.address.line1,
      line2: live.address?.line2 || fallback.address.line2,
      line3: live.address?.line3 || fallback.address.line3,
      city: live.address?.city || fallback.address.city,
      pincode: live.address?.pincode || fallback.address.pincode,
    },
    email: live.email || fallback.email,
    contact: live.contact || fallback.contact,
    mobile: live.mobile || fallback.mobile,
    coords:
      !keepCoords && live.coords?.[0] && live.coords?.[1] ? live.coords : fallback.coords,
  };
}

/** Looks the campus up in Strapi by branch code; the fallback alone if that fails. */
export async function loadCampusCenter(fallback: Center, options?: MergeOptions): Promise<Center> {
  const live = await getCenterByCode(fallback.branch_code).catch(() => undefined);
  return mergeCampusCenter(fallback, live, options);
}

/**
 * Every number in the contact and mobile fields, each with its own tel: link.
 * "040- 23001234, 23005983" gives 040-23001234 and 040-23005983, and
 * "9396503335, 8087411206" gives two numbers rather than one broken link.
 */
export function campusPhones(center: Center): CampusPhone[] {
  const seen = new Set<string>();
  const phones: CampusPhone[] = [];
  for (const raw of [
    ...splitPhoneField(center.contact, center.region),
    ...splitPhoneField(center.mobile, center.region),
  ]) {
    const display = raw.replace(/\s*-\s*/g, '-');
    const tel = phoneToTel(display, center.region);
    if (seen.has(tel)) continue;
    seen.add(tel);
    phones.push({ display, tel });
  }
  return phones;
}

/** Street lines, then "City, State – PIN", in the same casing as center pages. */
export function campusAddressLines(center: Center): string[] {
  const { line1, line2, line3, city, pincode } = center.address || {};
  const clean = (s?: string) => formatCenterName((s || '').replace(/\s+/g, ' ').trim());
  const place = [clean(city), clean(center.state)].filter(Boolean).join(', ');
  return [clean(line1), clean(line2), clean(line3), [place, (pincode || '').trim()].filter(Boolean).join(' – ')]
    .filter(Boolean);
}

export function campusVisitInfo(center: Center): CampusVisitInfo {
  return {
    addressLines: campusAddressLines(center),
    phones: campusPhones(center),
    email: center.email || '',
  };
}
