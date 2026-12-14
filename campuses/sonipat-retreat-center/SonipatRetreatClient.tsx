'use client';

import React, { useRef } from 'react';
import Link from '@/components/app-link'
import {
  motion,
  useScroll,
  useTransform,
  useReducedMotion,
} from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  Navigation,
  TreePine,
} from 'lucide-react';
import { SP_CENTER, SP_CONTENT, type MediaSlot } from './content';
import { CampusVisitDetails } from '../_components/CampusVisitDetails';
import type { CampusVisitInfo } from '../_components/campus-center';
import { SP_ABOUT_HREF, SP_CONTACT_HREF } from './nav';
import type { SpHomePageData } from './sp-home-data';
import { HomeHeroSlideshow } from './HomeHeroSlideshow';
import { HomeHeroParticles } from './HomeHeroParticles';
import { HomeCoursesCarousel } from './HomeCoursesCarousel';
import { HomeAmbientVideo } from './HomeAmbientVideo';

const c = SP_CONTENT;

/** Home photo glimpse stays wired to Strapi. Turn this on when the images are ready. */
const SHOW_HOME_PHOTO_GALLERY = false;

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function MediaPlaceholder({
  media,
  className = '',
  aspect = 'aspect-[4/5]',
}: {
  media: MediaSlot;
  className?: string;
  aspect?: string;
}) {
  if (media.src) {
    return (
      <div className={`sp-media ${aspect} ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={media.src} alt={media.alt} loading="lazy" decoding="async" />
      </div>
    );
  }

  return (
    <div className={`sp-media ${aspect} ${className}`} role="img" aria-label={media.alt}>
      <div className="absolute inset-0 sp-placeholder-bg" />
      <div className="absolute inset-0 sp-placeholder-sheen" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center">
        <TreePine className="w-6 h-6 text-[var(--sp-gold)]/80" aria-hidden />
        <p className="text-sm md:text-base font-semibold text-[var(--sp-ink)]/85">
          {media.label || 'Campus view'}
        </p>
      </div>
    </div>
  );
}

function Reveal({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-10% 0px' }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

export default function SonipatRetreatClient({
  eventsTeaser,
  newsTeaser,
  home,
  visitInfo,
}: {
  eventsTeaser?: React.ReactNode;
  newsTeaser?: React.ReactNode;
  home?: SpHomePageData | null;
  /** Street address, phones and email for the Visit section. */
  visitInfo?: CampusVisitInfo;
}) {
  const reduce = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroOpacity = useTransform(scrollYProgress, [0, 0.9], [1, reduce ? 1 : 0.35]);

  const mapsUrl = `https://www.google.com/maps?q=${SP_CENTER.coords[0]},${SP_CENTER.coords[1]}`;
  const heroSlides = home?.heroSlides ?? [];
  const heroSlidesMobile = home?.heroSlidesMobile ?? [];
  const aboutImage = home?.aboutImage ?? null;
  const courses: ReadonlyArray<{
    id: string;
    title: string;
    blurb: string;
    media?: { src?: string | null; alt?: string };
    image?: { thumbSrc?: string; src?: string; alt?: string };
  }> = home?.courses?.length ? home.courses : c.courses.items;
  const galleryThumbs = home?.galleryThumbs?.length
    ? home.galleryThumbs
    : c.galleryGlimpse.thumbs;
  const cinematic = heroSlides.length > 0 || heroSlidesMobile.length > 0;

  return (
    <div>
      <section
        ref={heroRef}
        className={`sp-hero${cinematic ? ' sp-hero--cinema' : ''}`}
      >
        <motion.div style={{ opacity: heroOpacity }} className="sp-hero__media">
          {cinematic ? (
            <HomeHeroSlideshow slides={heroSlides} mobileSlides={heroSlidesMobile} />
          ) : (
            <div className="absolute inset-0">
              <MediaPlaceholder
                media={c.hero.media}
                aspect="aspect-auto h-full min-h-[100svh]"
                className="!rounded-none !border-0 !shadow-none"
              />
            </div>
          )}
        </motion.div>
        <div className="sp-hero__wash" />
        {cinematic ? <HomeHeroParticles /> : null}

        <div className="sp-container sp-hero__content">
          <motion.p
            className="sp-hero__brand"
            initial={reduce ? false : { opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          >
            {c.brand}
          </motion.p>
          <motion.p
            className="sp-hero__tag"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.7 }}
          >
            {c.tagline}
          </motion.p>
          <motion.h1
            className="sp-hero__headline"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.7 }}
          >
            {c.hero.headline}
          </motion.h1>
          <motion.p
            className="sp-hero__support"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.7 }}
          >
            {c.hero.support}
          </motion.p>
          <motion.div
            className="sp-hero__actions"
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6 }}
          >
            <Link href={SP_CONTACT_HREF} className="sp-btn sp-btn--primary">
              Contact us
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => scrollToId('visit')}
              className="sp-btn sp-btn--ghost"
            >
              {c.hero.ctaSecondary}
            </button>
          </motion.div>
        </div>

        <button
          type="button"
          onClick={() => scrollToId('about')}
          className="sp-hero__scroll"
          aria-label="Scroll to about"
        >
          <motion.span
            animate={reduce ? undefined : { y: [0, 6, 0] }}
            transition={{ repeat: Infinity, duration: 2.2 }}
            className="inline-flex"
          >
            <ArrowDown className="w-5 h-5" />
          </motion.span>
        </button>
      </section>

      <section id="about" className="sp-section sp-section--campus sp-home-about">
        <div className="sp-container">
          <div className="sp-campus">
            <Reveal className="sp-campus__visual">
              <div className="sp-campus__sticky">
                <MediaPlaceholder
                  media={
                    aboutImage
                      ? {
                          id: aboutImage.id,
                          src: aboutImage.srcDesktop || aboutImage.src,
                          alt: aboutImage.alt,
                          label: aboutImage.label,
                        }
                      : c.about.media
                  }
                  aspect=""
                  className="sp-campus__photo"
                />
              </div>
            </Reveal>

            <div className="sp-campus__story">
              <Reveal>
                <p className="sp-eyebrow">{c.about.eyebrow || 'The campus'}</p>
                <h2 className="sp-heading sp-campus__title">{c.about.title}</h2>
                <span className="sp-rule" />
              </Reveal>

              <Reveal delay={0.04}>
                <ul className="sp-campus__metrics" aria-label="Campus at a glance">
                  {c.about.stats.map((stat) => (
                    <li key={stat.label}>
                      <strong>{stat.value}</strong>
                      <span>{stat.label}</span>
                    </li>
                  ))}
                </ul>
              </Reveal>

              <Reveal delay={0.08}>
                <article className="sp-campus__chapter">
                  <header className="sp-campus__chapter-head">
                    <span className="sp-campus__chapter-n" aria-hidden>
                      01
                    </span>
                    <h3>The place</h3>
                  </header>
                  <p>{c.about.body}</p>
                </article>
              </Reveal>

              {c.about.body2 ? (
                <Reveal delay={0.12}>
                  <article className="sp-campus__chapter">
                    <header className="sp-campus__chapter-head">
                      <span className="sp-campus__chapter-n" aria-hidden>
                        02
                      </span>
                      <h3>The spirit</h3>
                    </header>
                    <p>{c.about.body2}</p>
                    <Link href={SP_ABOUT_HREF} className="sp-home-story-link">
                      Our story
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </article>
                </Reveal>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {eventsTeaser}

      {home?.videoEmbedUrl ? <HomeAmbientVideo embedUrl={home.videoEmbedUrl} /> : null}

      <section id="courses" className="sp-section sp-section--alt sp-home-courses">
        <div className="sp-container">
          <Reveal>
            <div className="sp-home-courses__head">
              <div>
                <p className="sp-eyebrow">Learning</p>
                <h2 className="sp-heading">{c.courses.title}</h2>
                <span className="sp-rule" />
              </div>
              <Link href={SP_CONTACT_HREF} className="sp-home-courses__all">
                Enquire about a course
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Reveal>

          <HomeCoursesCarousel
            items={courses.map((item) => ({
              id: item.id,
              title: item.title,
              blurb: item.blurb,
              src: item.image?.thumbSrc || item.image?.src || item.media?.src || null,
              alt: item.image?.alt || item.media?.alt || item.title,
            }))}
          />
        </div>
      </section>

      {newsTeaser}

      {SHOW_HOME_PHOTO_GALLERY ? (
      <section id="gallery" className="sp-section sp-section--alt sp-home-gallery">
        <div className="sp-container">
          <Reveal>
            <div className="sp-home-gallery__head">
              <div>
                <p className="sp-eyebrow">Glimpse</p>
                <h2 className="sp-heading">{c.galleryGlimpse.title}</h2>
                <span className="sp-rule" />
              </div>
              <Link href={c.galleryGlimpse.href} className="sp-home-gallery__all">
                {c.galleryGlimpse.cta}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Reveal>

          <HomeCoursesCarousel
            ariaLabel="Photo gallery"
            peek="roomy"
            items={galleryThumbs.map((thumb) => ({
              id: thumb.id,
              title: thumb.label || 'Gallery',
              src: thumb.src,
              alt: thumb.alt,
              href:
                'href' in thumb && typeof thumb.href === 'string'
                  ? thumb.href
                  : c.galleryGlimpse.href,
            }))}
          />
        </div>
      </section>
      ) : null}

      <section id="visit" className="sp-section sp-home-visit">
        <div className="sp-container">
          <Reveal>
            <div className="sp-home-visit__layout">
              <div className="sp-home-visit__copy">
                <p className="sp-eyebrow">Visit</p>
                <h2 className="sp-heading !mb-0">{c.visit.title}</h2>
                <span className="sp-rule" />
                <p className="sp-lede !max-w-md mt-3">{c.visit.support}</p>
                {visitInfo ? (
                  <CampusVisitDetails info={visitInfo} accent="var(--sp-gold)" className="mt-4" />
                ) : null}
                <div className="sp-home-visit__actions">
                  <Link href={SP_CONTACT_HREF} className="sp-btn sp-btn--primary !min-h-10 !text-sm">
                    {c.visit.cta}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sp-btn sp-btn--ink !min-h-10 !text-sm"
                  >
                    <Navigation className="w-4 h-4" />
                    Open in Maps
                  </a>
                </div>
              </div>
              <div className="sp-home-visit__map sp-media">
                <iframe
                  title="Sonipat Retreat Center map"
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(
                    'Sonipat Retreat Centre Bahalgarh Sonipat'
                  )}&t=m&z=15&output=embed&iwloc=near`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
