import Link from "next/link";
import {
  DEFAULT_HOMEPAGE_CONTENT,
  destinationHref,
  type HomepageContent,
} from "@/features/homepage/content";
import { HomepageHeading } from "./homepage-heading";
import { HomepageHeader, PortfolioModal } from "./homepage-interactions";

function CampusPhotoPlaceholder({ alt }: { alt: string }) {
  return (
    <figure className="border border-neutral-300 bg-neutral-100 p-4">
      <div role="img" aria-label={alt} className="overflow-hidden bg-neutral-200">
        <svg viewBox="0 0 540 300" aria-hidden="true" className="block h-auto w-full">
          <defs>
            <pattern id="campus-windows" width="32" height="44" patternUnits="userSpaceOnUse">
              <rect x="5" y="7" width="17" height="27" fill="#999999" />
            </pattern>
          </defs>
          <circle cx="420" cy="76" r="40" fill="#fafafa" />
          <path fill="#cccccc" d="M0 175L90 141L232 188L360 119L540 168V300H0Z" />
          <path fill="#b1b1b1" d="M35 125H489V268H35Z" />
          <path fill="url(#campus-windows)" d="M48 134H479V255H48Z" />
          <path d="M135 117L270 50L405 117Z" fill="#fafafa" stroke="#888888" strokeWidth="2" />
          <path d="M159 110L270 62L381 110Z" fill="#d6d6d6" />
          <rect x="148" y="120" width="244" height="140" fill="#777777" />
          {[153, 195, 237, 279, 321, 363].map(x => (
            <rect key={x} x={x} y="124" width="22" height="134" fill="#eeeeee" />
          ))}
          <path fill="#fafafa" d="M140 260H400V270H140ZM128 273H412V283H128ZM116 286H424V296H116Z" />
          <path fill="#aaaaaa" d="M0 268H118L94 300H0ZM420 268H540V300H444Z" />
        </svg>
      </div>
      <figcaption className="mt-2 text-xs text-neutral-600">Campus seminar · Photo placeholder</figcaption>
    </figure>
  );
}

export function Homepage({
  name,
  headline,
  content: providedContent,
  isPreview = false,
}: {
  name: string;
  headline: string;
  content?: HomepageContent;
  isPreview?: boolean;
}) {
  const content: HomepageContent = providedContent
    ? { ...providedContent, headline }
    : { ...DEFAULT_HOMEPAGE_CONTENT, headline };

  const programs = [
    { title: "Computer Science", question: content.programCs },
    { title: "Psychology", question: content.programPsych },
    { title: "Business", question: content.programBusiness },
  ];

  const faqItems = [
    { question: content.faqQ1, answer: content.faqA1 },
    { question: content.faqQ2, answer: content.faqA2 },
    { question: content.faqQ3, answer: content.faqA3 },
  ];

  return (
    <div id="top" className="min-h-dvh bg-white text-neutral-950">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-white focus:p-4">
        Skip to content
      </a>
      <HomepageHeader />

      <main id="main-content" tabIndex={-1}>
        <section className="border-b border-neutral-300 bg-neutral-50">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 sm:px-10 sm:py-20 lg:grid-cols-2 lg:items-center">
            <div className="min-w-0">
              <HomepageHeading name={name} headline={content.headline} />
              <p className="mt-5 whitespace-pre-wrap wrap-anywhere text-lg font-medium text-neutral-800">
                {content.tagline}
              </p>
              <p className="mt-4 whitespace-pre-wrap wrap-anywhere text-base text-neutral-700">
                {content.intro}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href={destinationHref(content.welcomeButtonDestination)}
                  className="bg-neutral-900 px-5 py-3 text-sm font-semibold text-white"
                >
                  {content.welcomeButtonLabel}
                </a>
                <a
                  href="#class"
                  className="border border-neutral-500 bg-white px-5 py-3 text-sm font-semibold"
                >
                  See a class in action
                </a>
              </div>
            </div>
            <CampusPhotoPlaceholder alt={content.campusPhotoAlt} />
          </div>
        </section>

        <section id="class" aria-labelledby="class-heading" className="mx-auto max-w-6xl px-6 py-14 sm:px-10 sm:py-16">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Learning in practice</p>
          <h2 id="class-heading" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Does campus need more buses?
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {[
              { step: "01", title: "Observation", body: content.observation },
              { step: "02", title: "Assumption", body: content.assumption },
              { step: "03", title: "Revised decision", body: content.decision },
            ].map(card => (
              <article key={card.step} className="border border-neutral-300 bg-neutral-50 p-5">
                <p className="text-xs font-semibold text-neutral-600">{card.step}</p>
                <h3 className="mt-2 text-base font-semibold">{card.title}</h3>
                <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-700">{card.body}</p>
              </article>
            ))}
          </div>
          <details className="mt-6 border border-neutral-300 bg-white p-4">
            <summary className="cursor-pointer text-sm font-semibold">What evidence did the class use?</summary>
            <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-700">{content.evidence}</p>
          </details>
        </section>

        <section id="programs" aria-labelledby="programs-heading" className="border-y border-neutral-300 bg-neutral-50">
          <div className="mx-auto max-w-6xl px-6 py-14 sm:px-10 sm:py-16">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Curriculum</p>
            <h2 id="programs-heading" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Explore programs
            </h2>
            <p className="mt-3 max-w-3xl whitespace-pre-wrap wrap-anywhere text-base text-neutral-700">
              {content.curriculum}
            </p>
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {programs.map(program => (
                <article key={program.title} className="flex flex-col justify-between border border-neutral-300 bg-white p-5">
                  <div>
                    <h3 className="text-lg font-semibold">{program.title}</h3>
                    <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-700">{program.question}</p>
                  </div>
                  <a href="#admissions" className="mt-6 inline-block text-sm font-semibold underline">
                    Ask about this program
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="campus" aria-labelledby="campus-heading" className="mx-auto grid max-w-6xl gap-10 px-6 py-14 sm:px-10 sm:py-16 lg:grid-cols-2 lg:items-center">
          <CampusPhotoPlaceholder alt={content.campusPhotoAlt} />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-600">Campus life</p>
            <h2 id="campus-heading" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Learning together
            </h2>
            <p className="mt-4 whitespace-pre-wrap wrap-anywhere text-base text-neutral-700">{content.campus}</p>
            <PortfolioModal
              first={content.portfolioFirst}
              peer={content.portfolioPeer}
              revision={content.portfolioRevision}
            />
          </div>
        </section>

        <section id="admissions" aria-labelledby="admissions-heading" className="border-y border-neutral-300 bg-neutral-100">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-12 sm:px-10">
            <div className="min-w-0 max-w-2xl">
              <h2 id="admissions-heading" className="text-2xl font-semibold tracking-tight">Admissions</h2>
              <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-base text-neutral-700">{content.admissionsSteps}</p>
            </div>
            <a
              href={destinationHref(content.admissionsButtonDestination)}
              className="bg-neutral-900 px-5 py-3 text-sm font-semibold text-white"
            >
              {content.admissionsButtonLabel}
            </a>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="mx-auto max-w-6xl px-6 py-14 sm:px-10 sm:py-16">
          <h2 id="faq-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">Family FAQ</h2>
          <div className="mt-6 max-w-3xl space-y-3">
            {faqItems.map((item, index) => (
              <details key={index} className="border border-neutral-300 p-4">
                <summary className="cursor-pointer font-semibold">{item.question}</summary>
                <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-sm text-neutral-700">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-300 bg-neutral-50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-sm sm:px-10">
          <p className="font-medium text-neutral-700">Mindspire University · Critical thinking curriculum</p>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#top" className="underline">Back to top</a>
            {!isPreview && <Link href="/staff/sign-in" className="underline">Staff sign-in</Link>}
          </div>
        </div>
      </footer>
    </div>
  );
}
