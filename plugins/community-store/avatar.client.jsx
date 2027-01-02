const TURN = 360;
const SHOW = "this.hidden = false";
const HIDE = "this.hidden = true";

const _hue = (name) =>
  [...name].reduce((hash, sign) => (hash * 31 + sign.codePointAt(0)) % TURN, 0);

export const Avatar = ({ name, image }) => (
  <span
    class="store-repo-img store-avatar"
    style={`--repo-hue: ${_hue(name)}`}
    aria-hidden="true"
  >
    <span class="store-repo-img-initial">{[...name][0]?.toUpperCase()}</span>
    {image && (
      <img loading="lazy" src={image} alt="" onload={SHOW} onerror={HIDE} />
    )}
  </span>
);
