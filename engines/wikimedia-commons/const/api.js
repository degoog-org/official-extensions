export const API_URL = "https://commons.wikimedia.org/w/api.php";
export const PAGE_SIZE = 20;

export const WM_TYPE_QUERY = {
  photo: "-filemime:image/svg+xml -filemime:image/gif",
  clipart: "filemime:image/svg+xml",
  lineart: "filemime:image/svg+xml",
  animated: "filemime:image/gif",
};

export const ERROR_CODE_RE = /^[a-z][a-z0-9_-]{0,63}$/i;

export const ERROR_TEXTS = [
  ["too-long", "the search is too long"],
  ["too-busy", "the search is too busy right now, try again later"],
];
