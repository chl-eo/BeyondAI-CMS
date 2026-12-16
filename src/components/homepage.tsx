import Link from "next/link";
import {
  DEFAULT_HOMEPAGE_CONTENT,
  destinationHref,
  type HomepageContent,
} from "@/features/homepage/content";
import type { InquiryTopic } from "@/features/inquiries/rules";
import { publicMediaPath, staffMediaPath } from "@/features/media/photo";
import type { PublicAnnouncement } from "@/server/announcements/service";
import { HomepageHeading } from "./homepage-heading";
import { AdmissionsContactModal, HomepageHeader, PortfolioModal } from "./homepage-interactions";
import { InquiryDialogProvider, InquiryTriggerButton } from "./inquiry-dialog";

function WelcomeVisual({
  alt,
  photoAssetId,
  isPreview,
}: {
  alt: string;
  photoAssetId?: string | null;
  isPreview: boolean;
}) {
  if (photoAssetId) {
    const src = isPreview ? staffMediaPath(photoAssetId) : publicMediaPath(photoAssetId);
    return (
      <figure className="rounded-[20px] border border-white/25 bg-white/10 p-2.5 shadow-[0_20px_48px_-8px_rgba(11,30,56,0.38)] backdrop-blur-sm">
        <div className="aspect-[16/9] overflow-hidden rounded-[14px] bg-[#0B2242]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className="h-full w-full object-cover" />
        </div>
        <figcaption className="mt-2.5 px-1 text-xs font-medium text-sky-100/80">
          Welcome photo
        </figcaption>
      </figure>
    );
  }

  return (
    <figure className="rounded-[20px] border border-white/25 bg-white/10 p-2.5 shadow-[0_20px_48px_-8px_rgba(11,30,56,0.38)] backdrop-blur-sm">
      <div role="img" aria-label={alt} className="overflow-hidden rounded-[14px] bg-[#081529]">
        <svg viewBox="0 0 520 304" fill="none" aria-hidden="true" className="block h-auto w-full">
          <defs>
            <linearGradient id="ms-thought-bg" x1="0" y1="0" x2="520" y2="304" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#081529" />
              <stop offset="55%" stopColor="#0E3460" />
              <stop offset="100%" stopColor="#1A5F9E" />
            </linearGradient>
            <radialGradient id="ms-clarity-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.55" />
              <stop offset="60%" stopColor="#38BDF8" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#1A5F9E" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="ms-fracture-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="ms-revised-path" x1="255" y1="185" x2="470" y2="92" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>
          </defs>
          <rect width="520" height="304" rx="14" fill="url(#ms-thought-bg)" />
          <g opacity="0.14" stroke="#93C5FD" strokeWidth="1">
            <line x1="0" y1="76" x2="520" y2="76" strokeDasharray="3 7" />
            <line x1="0" y1="152" x2="520" y2="152" strokeDasharray="3 7" />
            <line x1="0" y1="228" x2="520" y2="228" strokeDasharray="3 7" />
            <line x1="130" y1="0" x2="130" y2="304" strokeDasharray="3 7" />
            <line x1="260" y1="0" x2="260" y2="304" strokeDasharray="3 7" />
            <line x1="390" y1="0" x2="390" y2="304" strokeDasharray="3 7" />
          </g>
          <circle cx="256" cy="180" r="68" fill="url(#ms-fracture-glow)" />
          <circle cx="436" cy="96" r="88" fill="url(#ms-clarity-glow)" />
          <circle cx="52" cy="48" r="1.5" fill="#E0F2FE" fillOpacity="0.65" />
          <circle cx="154" cy="40" r="1.8" fill="#E0F2FE" fillOpacity="0.5" />
          <circle cx="310" cy="44" r="1.5" fill="#E0F2FE" fillOpacity="0.6" />
          <circle cx="478" cy="52" r="2" fill="#FFFFFF" fillOpacity="0.8" />
          <path d="M36 184 L230 184" stroke="#60A5FA" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M286 184 L392 184" stroke="#93C5FD" strokeOpacity="0.28" strokeWidth="1.8" strokeDasharray="6 7" strokeLinecap="round" />
          <circle cx="398" cy="184" r="5" stroke="#93C5FD" strokeOpacity="0.3" strokeWidth="1.5" strokeDasharray="2 2" />
          <rect x="46" y="170" width="44" height="28" rx="8" fill="#133B6E" stroke="#60A5FA" strokeWidth="1.5" />
          <circle cx="68" cy="184" r="4" fill="#93C5FD" />
          <rect x="118" y="170" width="44" height="28" rx="8" fill="#133B6E" stroke="#60A5FA" strokeWidth="1.5" />
          <circle cx="140" cy="184" r="4.5" fill="#BAE6FD" />
          <rect x="190" y="170" width="38" height="28" rx="8" fill="#15447D" stroke="#7DD3FC" strokeWidth="1.5" />
          <circle cx="209" cy="184" r="4.5" fill="#E0F2FE" />
          <path d="M242 162 L254 176 L246 186 L259 204" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <polygon points="240,166 250,174 244,185 234,179" fill="#F59E0B" fillOpacity="0.28" stroke="#FDE68A" strokeWidth="1.4" />
          <polygon points="262,172 276,178 269,192 257,184" fill="#F59E0B" fillOpacity="0.22" stroke="#FDE68A" strokeWidth="1.4" />
          <polygon points="252,216 261,221 255,229" fill="#FDE68A" fillOpacity="0.7" />
          <rect x="272" y="206" width="8" height="8" rx="2" transform="rotate(24 272 206)" fill="#93C5FD" fillOpacity="0.45" />
          <rect x="232" y="208" width="6" height="6" rx="1.5" transform="rotate(-18 232 208)" fill="#FDE68A" fillOpacity="0.55" />
          <path d="M266 172 C292 140, 326 112, 368 104 C394 99, 414 96, 436 96" stroke="url(#ms-revised-path)" strokeWidth="3" strokeLinecap="round" />
          <path d="M168 96 C224 96, 268 118, 328 112" stroke="#7DD3FC" strokeOpacity="0.58" strokeWidth="1.8" strokeDasharray="4 4" strokeLinecap="round" />
          <circle cx="168" cy="96" r="6" fill="#0F2E59" stroke="#7DD3FC" strokeWidth="1.6" />
          <circle cx="168" cy="96" r="2.5" fill="#E0F2FE" />
          <rect x="330" y="92" width="44" height="28" rx="14" fill="#184F8C" stroke="#BAE6FD" strokeWidth="1.8" />
          <circle cx="352" cy="106" r="5" fill="#FFFFFF" />
          <circle cx="436" cy="96" r="22" fill="#FFFFFF" fillOpacity="0.14" stroke="#E0F2FE" strokeWidth="1.6" />
          <circle cx="436" cy="96" r="11" fill="#FFFFFF" />
          <circle cx="436" cy="96" r="4.5" fill="#124E89" />
          <rect x="24" y="256" width="136" height="26" rx="13" fill="#081529" fillOpacity="0.62" stroke="#60A5FA" strokeOpacity="0.3" />
          <circle cx="38" cy="269" r="3.5" fill="#FDE68A" />
          <line x1="48" y1="269" x2="72" y2="269" stroke="#93C5FD" strokeWidth="1.5" strokeDasharray="3 3" />
          <line x1="78" y1="269" x2="108" y2="269" stroke="#FFFFFF" strokeWidth="1.8" />
          <circle cx="116" cy="269" r="3.5" fill="#FFFFFF" />
          <circle cx="144" cy="269" r="3" fill="#38BDF8" />
        </svg>
      </div>
      <figcaption className="mt-2.5 px-1 text-xs font-medium text-sky-100/80">
        Welcome visual · Broken assumption to revised clarity
      </figcaption>
    </figure>
  );
}

function CampusVisual({
  alt,
  photoAssetId,
  isPreview,
}: {
  alt: string;
  photoAssetId?: string | null;
  isPreview: boolean;
}) {
  if (photoAssetId) {
    const src = isPreview ? staffMediaPath(photoAssetId) : publicMediaPath(photoAssetId);
    return (
      <figure className="overflow-hidden rounded-[20px] border border-[#E4EAF2] bg-[#EEF5FC] shadow-[0_10px_28px_-6px_rgba(15,34,61,0.10)]">
        <div className="aspect-[16/9] overflow-hidden bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className="h-full w-full object-cover" />
        </div>
      </figure>
    );
  }

  return (
    <figure className="overflow-hidden rounded-[20px] shadow-[0_10px_28px_-6px_rgba(15,34,61,0.10)]">
      <div role="img" aria-label={alt} className="overflow-hidden bg-[#DCEBFB]">
        <svg viewBox="0 0 520 310" fill="none" aria-hidden="true" className="block h-auto w-full">
          <defs>
            <linearGradient id="ms-campus-bg" x1="0" y1="0" x2="520" y2="310" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E6F1FC" />
              <stop offset="100%" stopColor="#CFE4FA" />
            </linearGradient>
          </defs>
          <rect width="520" height="310" fill="url(#ms-campus-bg)" />
          <rect x="44" y="54" width="210" height="140" rx="14" fill="#FFFFFF" stroke="#B8D4F2" strokeWidth="1.5" />
          <rect x="64" y="76" width="120" height="12" rx="6" fill="#124E89" fillOpacity="0.22" />
          <rect x="64" y="100" width="166" height="8" rx="4" fill="#124E89" fillOpacity="0.12" />
          <rect x="64" y="118" width="142" height="8" rx="4" fill="#124E89" fillOpacity="0.12" />
          <circle cx="90" cy="158" r="14" fill="#2B95D6" fillOpacity="0.28" />
          <circle cx="122" cy="158" r="14" fill="#124E89" fillOpacity="0.24" />
          <circle cx="154" cy="158" r="14" fill="#0B1E38" fillOpacity="0.18" />
          <rect x="278" y="84" width="198" height="164" rx="14" fill="#124E89" />
          <circle cx="332" cy="144" r="24" fill="#2B95D6" fillOpacity="0.65" />
          <circle cx="394" cy="166" r="32" fill="#E0F2FE" fillOpacity="0.25" />
          <path d="M306 210 H448" stroke="#BAE6FD" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
          <path d="M306 224 H408" stroke="#BAE6FD" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    </figure>
  );
}

export function Homepage({
  name,
  headline,
  content: providedContent,
  welcomePhotoAssetId = null,
  photoAssetId = null,
  announcements = [],
  isPreview = false,
}: {
  name: string;
  headline: string;
  content?: HomepageContent;
  welcomePhotoAssetId?: string | null;
  photoAssetId?: string | null;
  announcements?: PublicAnnouncement[];
  isPreview?: boolean;
}) {
  const content: HomepageContent = providedContent
    ? { ...providedContent, headline }
    : { ...DEFAULT_HOMEPAGE_CONTENT, headline };

  const programs: { title: InquiryTopic; tag: string; question: string }[] = [
    { title: "Computer Science", tag: "B.S. · Systems & logic", question: content.programCs },
    { title: "Psychology", tag: "B.A. · Cognition & research", question: content.programPsych },
    { title: "Business", tag: "B.S. · Strategy & ethics", question: content.programBusiness },
    ...(content.extraPrograms ?? []).map(course => ({
      title: course.title,
      tag: course.degree,
      question: course.description,
    })),
  ];

  const inquiryTopics = ["Admissions", ...programs.map(program => program.title)];

  const faqItems = [
    { question: content.faqQ1, answer: content.faqA1 },
    { question: content.faqQ2, answer: content.faqA2 },
    { question: content.faqQ3, answer: content.faqA3 },
  ];

  return (
    <InquiryDialogProvider isPreview={isPreview} topics={inquiryTopics}>
      <div id="top" className="min-h-dvh bg-white text-[#0F223D]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-30 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#0F223D] focus:shadow-lg"
        >
          Skip to content
        </a>
        <HomepageHeader isPreview={isPreview} />

        <main id="main-content" tabIndex={-1}>
          {/* 1. Atmospheric Twilight Welcome Hero */}
          <section className="ms-twilight-hero relative overflow-hidden">
            <svg
              viewBox="0 0 1280 584"
              preserveAspectRatio="xMidYMax slice"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <defs>
                <radialGradient id="ms-hero-moon" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.85" />
                  <stop offset="65%" stopColor="#7DD3FC" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#2B95D6" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="1140" cy="96" r="96" fill="url(#ms-hero-moon)" />
              <circle cx="1140" cy="96" r="34" fill="#E0F2FE" fillOpacity="0.78" />
              <circle cx="150" cy="84" r="2" fill="#FFFFFF" fillOpacity="0.7" />
              <circle cx="340" cy="64" r="1.5" fill="#FFFFFF" fillOpacity="0.5" />
              <circle cx="560" cy="96" r="2" fill="#FFFFFF" fillOpacity="0.6" />
              <circle cx="810" cy="72" r="1.8" fill="#FFFFFF" fillOpacity="0.65" />
              <line x1="215" y1="114" x2="318" y2="74" stroke="#BAE6FD" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
              <path
                d="M0 468 C180 418, 340 448, 540 432 C740 416, 940 376, 1280 424 L1280 584 L0 584 Z"
                fill="#0F3A6B"
                fillOpacity="0.52"
              />
              <path
                d="M0 512 C240 470, 480 506, 760 478 C990 454, 1140 482, 1280 466 L1280 584 L0 584 Z"
                fill="#0B1E38"
                fillOpacity="0.82"
              />
            </svg>

            <div className="relative mx-auto grid max-w-6xl gap-10 px-6 py-14 sm:px-10 sm:py-20 lg:grid-cols-2 lg:items-center lg:gap-12">
              <div className="min-w-0">
                <HomepageHeading name={name} headline={content.headline} />
                <p className="mt-5 whitespace-pre-wrap wrap-anywhere text-lg font-medium leading-relaxed text-sky-50">
                  {content.tagline}
                </p>
                <p className="mt-4 whitespace-pre-wrap wrap-anywhere text-base leading-relaxed text-sky-100/90">
                  {content.intro}
                </p>
                <div className="mt-8 flex flex-wrap gap-3.5">
                  <a
                    href={destinationHref(content.welcomeButtonDestination)}
                    className="inline-flex items-center justify-center rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#0F223D] shadow-[0_10px_28px_-4px_rgba(11,30,56,0.35)] transition hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {content.welcomeButtonLabel}
                  </a>
                  <a
                    href="#class"
                    className="inline-flex items-center justify-center rounded-full border border-white/80 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    See a class in action
                  </a>
                </div>
              </div>
              <WelcomeVisual
                alt={content.welcomePhotoAlt}
                photoAssetId={welcomePhotoAssetId}
                isPreview={isPreview}
              />
            </div>
          </section>

          {/* 2. Classroom (#class — kept before #programs) */}
          <section
            id="class"
            aria-labelledby="class-heading"
            className="mx-auto max-w-6xl px-6 py-16 sm:px-10 sm:py-20"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1D6CE0]">
              Learning in practice
            </p>
            <h2
              id="class-heading"
              className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F223D] sm:text-3xl"
            >
              Does campus need more buses?
            </h2>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {[
                { step: "01", title: "Observation", body: content.observation },
                { step: "02", title: "Assumption", body: content.assumption },
                { step: "03", title: "Revised decision", body: content.decision },
              ].map(card => (
                <article
                  key={card.step}
                  className="rounded-2xl border border-[#E4EAF2] bg-white p-6 shadow-[0_2px_12px_rgba(15,34,61,0.06)]"
                >
                  <span className="inline-flex rounded-full bg-[#EEF5FC] px-3 py-1 text-xs font-semibold text-[#1D6CE0]">
                    {card.step}
                  </span>
                  <h3 className="mt-3.5 font-display text-lg font-semibold text-[#0F223D]">
                    {card.title}
                  </h3>
                  <p className="mt-2.5 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#4E627A]">
                    {card.body}
                  </p>
                </article>
              ))}
            </div>
            <details className="group mt-6 rounded-2xl border border-[#E4EAF2] bg-[#EEF5FC] px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#1D6CE0] [&::-webkit-details-marker]:hidden">
                <span>What evidence did the class use?</span>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0 transition-transform group-open:rotate-180"
                >
                  <path
                    d="m6 9 6 6 6-6"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </summary>
              <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#0F223D]">
                {content.evidence}
              </p>
            </details>
          </section>

          {/* 3. Academic Programs (#programs) */}
          <section
            id="programs"
            aria-labelledby="programs-heading"
            className="border-y border-[#E4EAF2] bg-[#EEF5FC]"
          >
            <div className="mx-auto max-w-6xl px-6 py-16 sm:px-10 sm:py-20">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1D6CE0]">
                Academic programs · #programs
              </p>
              <h2
                id="programs-heading"
                className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F223D] sm:text-3xl"
              >
                {programs.length === 3
                  ? "Three focused degrees, one shared seminar method"
                  : `${programs.length} focused degrees, one shared seminar method`}
              </h2>
              <p className="mt-3 max-w-3xl whitespace-pre-wrap wrap-anywhere text-base leading-relaxed text-[#4E627A]">
                {content.curriculum}
              </p>
              <div className="mt-8 grid gap-5 md:grid-cols-3">
                {programs.map(program => (
                  <article
                    key={program.title}
                    className="flex flex-col justify-between rounded-2xl border border-[#E4EAF2] bg-white p-6 shadow-[0_2px_12px_rgba(15,34,61,0.06)]"
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#1D6CE0]">
                        {program.tag}
                      </p>
                      <h3 className="mt-2 font-display text-xl font-semibold text-[#0F223D]">
                        {program.title}
                      </h3>
                      <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#4E627A]">
                        {program.question}
                      </p>
                    </div>
                    <InquiryTriggerButton
                      topic={program.title}
                      label={`Ask about ${program.title}`}
                      showArrow
                      className="mt-6 inline-flex items-center self-start rounded-full bg-[#EEF5FC] px-4 py-2 text-left text-sm font-semibold text-[#1D6CE0] transition hover:bg-[#dcebfa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D6CE0]"
                    />
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* 4. Campus Life & Student Portfolio (#campus) */}
          <section
            id="campus"
            aria-labelledby="campus-heading"
            className="mx-auto grid max-w-6xl gap-10 px-6 py-16 sm:px-10 sm:py-20 lg:grid-cols-2 lg:items-center lg:gap-12"
          >
            <CampusVisual
              alt={content.campusPhotoAlt}
              photoAssetId={photoAssetId}
              isPreview={isPreview}
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1D6CE0]">
                Campus life &amp; portfolio · #campus
              </p>
              <h2
                id="campus-heading"
                className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F223D] sm:text-3xl"
              >
                Learning together in open studio tables
              </h2>
              <p className="mt-4 whitespace-pre-wrap wrap-anywhere text-base leading-relaxed text-[#4E627A]">
                {content.campus}
              </p>
              <PortfolioModal
                first={content.portfolioFirst}
                peer={content.portfolioPeer}
                revision={content.portfolioRevision}
              />
            </div>
          </section>

          {/* 5. Deep Twilight Admissions Banner (#admissions) */}
          <section id="admissions" aria-labelledby="admissions-heading" className="ms-twilight-banner">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-14 sm:px-10 sm:py-16">
              <div className="min-w-0 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
                  Admissions · #admissions
                </p>
                <h2
                  id="admissions-heading"
                  className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl"
                >
                  Curious whether Mindspire fits your path?
                </h2>
                <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-base leading-relaxed text-sky-100/90">
                  {content.admissionsSteps}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <InquiryTriggerButton
                  topic="Admissions"
                  label="Ask a question"
                  className="inline-flex items-center justify-center rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#0F223D] shadow-[0_10px_28px_-4px_rgba(11,30,56,0.32)] transition hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                />
                {content.admissionsButtonDestination === "Admissions" ? (
                  <AdmissionsContactModal
                    label={content.admissionsButtonLabel}
                    className="inline-flex items-center justify-center rounded-full border border-white/80 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  />
                ) : (
                  <a
                    href={destinationHref(content.admissionsButtonDestination)}
                    className="inline-flex items-center justify-center rounded-full border border-white/80 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {content.admissionsButtonLabel}
                  </a>
                )}
              </div>
            </div>
          </section>

          {/* 6. Family FAQ & Live Announcements (#faq) */}
          <section
            id="faq"
            aria-labelledby="faq-heading"
            className="border-t border-[#E4EAF2] bg-[#EEF5FC]"
          >
            <div
              className={`mx-auto grid max-w-6xl gap-10 px-6 py-16 sm:px-10 sm:py-20 ${
                announcements.length > 0 ? "lg:grid-cols-2" : ""
              }`}
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1D6CE0]">
                  Family FAQ · #faq
                </p>
                <h2
                  id="faq-heading"
                  className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F223D] sm:text-3xl"
                >
                  Common questions
                </h2>
                <div className="mt-6 max-w-3xl space-y-4">
                  {faqItems.map((item, index) => (
                    <details
                      key={index}
                      open
                      className="rounded-2xl border border-[#E4EAF2] bg-white px-6 py-5 shadow-[0_2px_12px_rgba(15,34,61,0.05)]"
                    >
                      <summary className="cursor-pointer list-none font-semibold text-[#0F223D] [&::-webkit-details-marker]:hidden">
                        {item.question}
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#4E627A]">
                        {item.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </div>

              {announcements.length > 0 && (
                <div aria-labelledby="announcements-heading">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#1D6CE0]">
                    Announcements · up to 5 live
                  </p>
                  <h2
                    id="announcements-heading"
                    className="mt-2 font-display text-2xl font-bold tracking-tight text-[#0F223D] sm:text-3xl"
                  >
                    Latest campus notices
                  </h2>
                  <ul className="mt-6 space-y-4">
                    {announcements.map(notice => (
                      <li
                        key={notice.id}
                        className="rounded-2xl border border-[#E4EAF2] bg-white px-6 py-5 shadow-[0_2px_12px_rgba(15,34,61,0.05)]"
                      >
                        <p className="text-xs font-semibold text-[#1D6CE0]">
                          <time dateTime={notice.publishedAt}>
                            {new Date(notice.publishedAt).toLocaleDateString("en-SG", {
                              timeZone: "Asia/Singapore",
                              month: "short",
                              day: "2-digit",
                              year: "numeric",
                            })}
                          </time>
                        </p>
                        <h3 className="mt-1.5 font-display text-lg font-semibold text-[#0F223D]">
                          {isPreview ? (
                            notice.title
                          ) : (
                            <Link
                              href={`/announcements/${notice.id}`}
                              className="transition hover:text-[#1D6CE0] hover:underline"
                            >
                              {notice.title}
                            </Link>
                          )}
                        </h3>
                        <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-[#4E627A]">
                          {notice.summary}
                        </p>
                        {!isPreview && (
                          <Link
                            href={`/announcements/${notice.id}`}
                            aria-label={`Read notice: ${notice.title}`}
                            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D6CE0] transition hover:underline"
                          >
                            <span>Read notice</span>
                            <span aria-hidden="true">→</span>
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </main>

        {/* 7. Deep Night Navy Footer */}
        <footer className="bg-[#0B1E38] text-sky-100/80">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-7 text-xs sm:px-10 sm:text-[13px] lg:flex-nowrap">
            <p className="font-medium text-sky-100">
              Mindspire University · Public learning grounded in honest inquiry.
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sky-200 lg:shrink-0">
              <a href="#class" className="transition hover:text-white hover:underline">Class</a>
              <span aria-hidden="true" className="text-sky-200/40">·</span>
              <a href="#programs" className="transition hover:text-white hover:underline">Programs</a>
              <span aria-hidden="true" className="text-sky-200/40">·</span>
              <a href="#campus" className="transition hover:text-white hover:underline">Campus life</a>
              <span aria-hidden="true" className="text-sky-200/40">·</span>
              <a href="#admissions" className="transition hover:text-white hover:underline">Admissions</a>
              <span aria-hidden="true" className="text-sky-200/40">·</span>
              <a href="#faq" className="transition hover:text-white hover:underline">FAQ</a>
              <span aria-hidden="true" className="text-sky-200/40">·</span>
              <a href="#top" className="transition hover:text-white hover:underline">Back to top</a>
              {!isPreview && (
                <>
                  <span aria-hidden="true" className="text-sky-200/40">·</span>
                  <Link href="/staff/sign-in" className="transition hover:text-white hover:underline">
                    Staff sign-in
                  </Link>
                </>
              )}
            </div>
          </div>
        </footer>
      </div>
    </InquiryDialogProvider>
  );
}
