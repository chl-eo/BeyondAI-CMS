type HomepageHeadingProps = {
  name: string;
  headline: string;
};

export function HomepageHeading({ name, headline }: HomepageHeadingProps) {
  return (
    <>
      <p className="mb-6 text-sm font-medium text-neutral-600">{name}</p>
      <h1 className="wrap-anywhere text-3xl font-semibold tracking-tight sm:text-4xl">
        {headline}
      </h1>
    </>
  );
}
