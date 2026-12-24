export const SEARCH_URL = "https://www.google.com/search";

export const TBS_MAP = {
  hour: "qdr:h",
  day: "qdr:d",
  week: "qdr:w",
  month: "qdr:m",
  year: "qdr:y",
};

export const GOOGLE_SIZE_MAP = {
  small: "imgsz:small",
  medium: "imgsz:medium",
  large: "imgsz:large",
  wallpaper: "imgsz:xlarge",
};

export const GOOGLE_COLOR_MAP = {
  monochrome: "ic:gray",
  red: "ic:specific,isc:red",
  orange: "ic:specific,isc:orange",
  yellow: "ic:specific,isc:yellow",
  green: "ic:specific,isc:green",
  teal: "ic:specific,isc:teal",
  blue: "ic:specific,isc:blue",
  purple: "ic:specific,isc:purple",
  pink: "ic:specific,isc:pink",
  white: "ic:specific,isc:white",
  gray: "ic:specific,isc:gray",
  brown: "ic:specific,isc:brown",
  black: "ic:specific,isc:black",
  transparent: "ic:trans",
};

export const GOOGLE_TYPE_MAP = {
  photo: "itp:photo",
  clipart: "itp:clipart",
  lineart: "itp:lineart",
  animated: "itp:animated",
};

export const GOOGLE_LAYOUT_MAP = {
  square: "iar:s",
  wide: "iar:w",
  tall: "iar:t",
};

export const MUTANT_SIGNATURES = [
  "/httpservice/retry/enablejs",
  'Please click <a href="/httpservice',
];

export const SORRY_SIGNATURES = [
  'id="captcha-form"',
  "unusual traffic from your computer network",
  "/sorry/index?continue=",
];

export const SERP_READY_SELECTOR = "[data-lpage][data-docid], #botstuff, #captcha-form";
export const SERP_SORRY_PATH = "/sorry/";
