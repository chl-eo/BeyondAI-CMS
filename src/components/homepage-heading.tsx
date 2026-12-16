type HomepageHeadingProps = {
  name: string;
  headline: string;
};

export function HomepageHeading({ name, headline }: HomepageHeadingProps) {
  return (
    <>
      <p className="mb-5 inline-flex items-center rounded-full border border-sky-200/35 bg-white/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-sky-100">
        {name}
      </p>
      <h1 className="wrap-anywhere font-display text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
        {headline}
      </h1>
    </>
  );
}
