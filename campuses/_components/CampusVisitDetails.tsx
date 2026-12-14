import type { CSSProperties } from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import type { CampusVisitInfo } from './campus-center';

/**
 * Street address, phones and email for a campus home page's Visit section, so
 * the address people search for is on the page itself, not only on /contact.
 * `accent` is the campus's own gold, e.g. "var(--ss-gold)".
 */
export function CampusVisitDetails({
  info,
  accent,
  className = '',
}: {
  info: CampusVisitInfo;
  accent: string;
  className?: string;
}) {
  const { addressLines, phones, email } = info;
  if (!addressLines.length && !phones.length && !email) return null;

  return (
    <address
      className={`not-italic max-w-md space-y-2.5 text-sm leading-relaxed ${className}`}
      style={{ '--campus-accent': accent } as CSSProperties}
    >
      {addressLines.length ? (
        <div className="flex gap-2.5">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--campus-accent)]" aria-hidden />
          <p>
            {addressLines.map((line, i) => (
              <span key={i} className="block">
                {line}
              </span>
            ))}
          </p>
        </div>
      ) : null}
      {phones.length ? (
        <div className="flex gap-2.5">
          <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[var(--campus-accent)]" aria-hidden />
          <p className="flex flex-wrap gap-x-3 gap-y-1">
            {phones.map((phone) => (
              <a
                key={phone.tel}
                href={phone.tel}
                className="underline-offset-2 hover:text-[var(--campus-accent)] hover:underline"
              >
                {phone.display}
              </a>
            ))}
          </p>
        </div>
      ) : null}
      {email ? (
        <div className="flex gap-2.5">
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[var(--campus-accent)]" aria-hidden />
          <a
            href={`mailto:${email}`}
            className="break-all underline-offset-2 hover:text-[var(--campus-accent)] hover:underline"
          >
            {email}
          </a>
        </div>
      ) : null}
    </address>
  );
}
