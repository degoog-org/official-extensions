export const SITE = "https://www.themoviedb.org";

const IMAGES = "https://image.tmdb.org/t/p";
const FALLBACK_REGION = "US";
const DATES = /^[a-z]{2}(-[a-z]{2})?$/i;
const LOGO_RATIOS = [2, 1];

export const yearOf = (item: any): string =>
  (item?.release_date || item?.first_air_date || "").slice(0, 4);

export const nameOf = (item: any): string => item?.title || item?.name || "";

export const openPictures =
  (sign: (url: string) => string) =>
  (path: unknown, size: string): string => {
    const clean = typeof path === "string" ? path.trim() : "";
    if (!clean) return "";
    const file = clean.replace(/^\/?/, "/").replace(/\.svg$/, ".png");
    return sign(`${IMAGES}/${size}${file}`);
  };

export const openDates = (locale?: string) => {
  const language = DATES.test(locale || "") ? locale : "en-US";
  return (date: string, dateStyle: "long" | "medium" = "long"): string =>
    date
      ? new Intl.DateTimeFormat(language, {
          dateStyle,
          timeZone: "UTC",
        }).format(new Date(date))
      : "";
};

export const localized = (
  details: any,
  field: string,
  { lang, region }: { lang: string | null; region: string },
): string => {
  const matches = (details?.translations?.translations || []).filter(
    (each: any) => lang && each.iso_639_1 === lang && each.data?.[field],
  );
  const match =
    matches.find((each: any) => each.iso_3166_1 === region) || matches[0];
  return match?.data[field] || details?.[field] || "";
};

export const certified = (entry: any): string =>
  entry?.release_dates?.find((date: any) => date.certification)
    ?.certification || "";

export const certification = (
  details: any,
  mediaType: string,
  region: string,
): string => {
  const results =
    (mediaType === "tv" ? details?.content_ratings : details?.release_dates)
      ?.results || [];
  const certOf = (place: string) => {
    const entry = results.find((each: any) => each.iso_3166_1 === place);
    return mediaType === "tv" ? entry?.rating : certified(entry);
  };
  return certOf(region) || certOf(FALLBACK_REGION) || "";
};

export const logoIn = (images: any): any =>
  LOGO_RATIOS.map((ratio) =>
    images?.logos?.find((logo: any) => logo.aspect_ratio > ratio),
  ).find(Boolean);

export const backdropIn = (images: any): any =>
  images?.backdrops?.find((each: any) => !each.iso_639_1);

export const logoOf = (details: any): string =>
  logoIn(details?.images)?.file_path || "";

export const backdropOf = (details: any): string =>
  backdropIn(details?.images)?.file_path || details?.backdrop_path || "";

export const isTrailer = (video: any): boolean =>
  video.site === "YouTube" && video.type === "Trailer";

export const trailerOf = (details: any): string => {
  const videos = (details?.videos?.results || []).filter(isTrailer);
  const best = videos.find((video: any) => video.official) || videos[0];
  return best
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(best.key)}`
    : "";
};
