import { Button, Dialog, Icon, Image, Notice, Tabs } from "degoog";
import Career from "./career.client.jsx";
import Episodes from "./episodes.client.jsx";
import Ratings from "./ratings.client.jsx";
import { Tiles, words } from "./tiles.client.jsx";

const CARD = "results-slot-panel degoog-panel degoog-card";
const NEEDS_SCRIPTS = ["best", "career"];
const LONG_TEXT = 280;
const LONG_NAME = 26;
const SAMPLE = 48;
const DARK = 60;
const BRIGHT = 200;
const COLOURLESS = 30;
const TEXTURED = 55;
const SEE_THROUGH = 0.97;

const Credits = ({ items }) =>
  items.length ? (
    <p class="screen-credits">
      {items.map(([label, value]) => (
        <span key={label}>
          {label} <b>{value}</b>
        </span>
      ))}
    </p>
  ) : null;

const Paragraphs = ({ text }) =>
  text
    .split(/\n+/)
    .filter((line) => line.trim())
    .map((line, i) => <p key={i}>{line}</p>);

const Story = ({ part, isWhole }, { t }) => {
  const isLong = !isWhole && part.text.length > LONG_TEXT;
  return (
    <div class="screen-story">
      {part.tagline ? <p class="screen-tagline">{part.tagline}</p> : null}
      {part.text ? (
        <div class={isWhole ? "screen-text" : "screen-text screen-text-short"}>
          <Paragraphs text={part.text} />
        </div>
      ) : null}
      <Credits items={part.credits} />
      {part.actions.length || isLong ? (
        <div class="screen-actions">
          {part.actions.map(({ href, label, icon, isMain }) => (
            <Button
              key={href}
              variant={isMain ? "primary" : "secondary"}
              href={href}
              target="_blank"
              rel="noopener"
            >
              {icon ? <Icon name={icon} /> : null} {label}
            </Button>
          ))}
          {isLong ? (
            <Button variant="secondary" data-read={part.id}>
              {words(t)("readMore")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

const Part = ({ part, screen }) => {
  if (part.id === "episodes") return <Episodes key={screen.key} part={part} />;
  if (part.id === "best") return <Ratings key={screen.key} show={part.show} />;
  if (part.id === "career") return <Career key={screen.key} part={part} />;
  if (part.text !== undefined) return <Story part={part} />;
  return (
    <>
      <Tiles tiles={part.tiles} label={part.label} shape={part.shape} />
      {part.note ? <p class="screen-note">{part.note}</p> : null}
    </>
  );
};

const Name = ({ screen }) => {
  const isLong = screen.name.length > LONG_NAME;
  return (
    <div class="screen-name">
      {screen.face ? <Image class="screen-face" src={screen.face} /> : null}
      <h2 class={isLong ? "screen-name-long" : undefined} tabindex="-1">
        <a href={screen.href} target="_blank" rel="noopener">
          {screen.logo ? (
            <span
              key={screen.logo}
              class="screen-logo"
              data-name={screen.name}
              style={`--logo: url("${screen.logo}")`}
            >
              <img src={screen.logo} alt={screen.name} />
            </span>
          ) : (
            screen.name
          )}
        </a>
      </h2>
    </div>
  );
};

const Facts = ({ screen }) =>
  screen.facts.length ? (
    <p class="screen-facts">
      {screen.score ? (
        <b>
          <Icon name="star" /> {screen.score}
        </b>
      ) : null}
      {screen.facts.map((fact) => (
        <bdi key={fact}>{fact}</bdi>
      ))}
    </p>
  ) : null;

const Backdrop = ({ screen }) => {
  const src = screen.wide || screen.side;
  if (!src) return null;
  return <img key={src} class="screen-backdrop" src={src} alt="" />;
};

const Screen = ({ screen, top, children }) => (
  <section
    class={[CARD, "screen", !screen.wide && !screen.side && "screen-lettered"]
      .filter(Boolean)
      .join(" ")}
  >
    <Backdrop screen={screen} />
    <div class="screen-inside">
      {top}
      <Name screen={screen} />
      <Facts screen={screen} />
      {children}
    </div>
  </section>
);

export const Plain = ({ screens: [screen, ...others], start }, { t }) => {
  const say = words(t);
  const story = screen.parts.find((part) => part.text !== undefined);
  const rest = screen.parts
    .filter((part) => part !== story && !NEEDS_SCRIPTS.includes(part.id))
    .toSorted((a, b) => Number(b.id === start) - Number(a.id === start));
  return (
    <>
      <Screen screen={{ ...screen, logo: "" }}>
        {story ? <Story part={story} isWhole /> : null}
      </Screen>
      {rest.map((part) => (
        <section class="screen-plain">
          <h3>{part.label}</h3>
          {part.seasons ? (
            <Tiles tiles={part.seasons} label={part.label} />
          ) : (
            <Part part={part} screen={screen} />
          )}
        </section>
      ))}
      {others.length ? (
        <section class="screen-plain">
          <h3>{say("others")}</h3>
          <Tiles
            tiles={others.map((each) => ({
              href: each.href,
              image: each.tall,
              name: each.name,
              line: each.facts.slice(0, 2).join(", "),
            }))}
            label={say("others")}
          />
        </section>
      ) : null}
    </>
  );
};

const _isPlainClick = (event) =>
  event.button === 0 &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.shiftKey &&
  !event.altKey;

const _openTab = (el, parts) => {
  const tabs = [
    ...el.querySelectorAll(
      '.screen-inside > div > [role="tablist"] > [role="tab"]',
    ),
  ];
  return parts[tabs.findIndex((tab) => tab.ariaSelected === "true")]?.id;
};

export default function Screens({ screens, start }, { state, api, t, el }) {
  const say = words(t);
  const trail = state.trail ?? [];
  const picked = state.picked ?? 0;
  const screen = trail.at(-1)?.screen ?? screens[picked];
  const before = trail.at(-2)?.screen ?? screens[picked];
  const opened = state.opened ?? start;
  const reading = screen.parts.find((part) => part.id === state.reading);

  const show = (changes) => {
    Object.assign(state, { hasFailed: false, reading: undefined, ...changes });
    requestAnimationFrame(() =>
      el.querySelector(".screen-name h2")?.focus({ preventScroll: true }),
    );
  };

  const wander = async (link) => {
    const [kind, id] = link.dataset.open.split("/");
    if (link.dataset.open === screen.key) return;
    const cameFrom = _openTab(el, screen.parts);
    const isStill = () =>
      screen.key === el.querySelector(".screens")?.dataset.on;
    link.setAttribute("aria-busy", "true");
    try {
      const found = await api("screen", { kind, id });
      if (isStill())
        show({
          trail: [...trail, { screen: found, cameFrom }],
          opened: undefined,
        });
    } catch {
      if (isStill()) state.hasFailed = true;
    }
    link.removeAttribute("aria-busy");
  };

  const back = () =>
    show({ trail: trail.slice(0, -1), opened: trail.at(-1).cameFrom });

  const press = (event) => {
    const reader = event.target.closest("[data-read]");
    if (reader) state.reading = reader.dataset.read;
    const link = event.target.closest("a[data-open]");
    if (!link || !_isPlainClick(event)) return;
    event.preventDefault();
    wander(link);
  };

  const top = trail.length ? (
    <div class="screen-picks">
      <button type="button" onClick={back}>
        <Icon name="arrow-left" /> {say("back", { name: before.name })}
      </button>
    </div>
  ) : screens.length > 1 ? (
    <div
      class="screen-picks"
      role="group"
      aria-label={t("tmdb-slot.template.matches")}
    >
      {screens.map((each, i) => (
        <button
          key={each.key}
          type="button"
          aria-pressed={String(i === picked)}
          onClick={() =>
            Object.assign(state, {
              picked: i,
              opened: undefined,
              hasFailed: false,
            })
          }
        >
          {each.tab}
        </button>
      ))}
    </div>
  ) : null;

  return (
    <>
      <div class="screens" data-on={screen.key} onClick={press}>
        <Screen screen={screen} top={top}>
          {screen.parts.length ? (
            <Tabs
              key={screen.key}
              label={screen.name}
              value={opened}
              tabs={screen.parts.map((part) => ({
                value: part.id,
                label: part.label,
                content: <Part part={part} screen={screen} />,
              }))}
            />
          ) : null}
        </Screen>
        {state.hasFailed ? (
          <Notice variant="error">{say("failed")}</Notice>
        ) : null}
      </div>
      <Dialog
        open={Boolean(reading)}
        title={screen.name}
        onClose={() => (state.reading = undefined)}
      >
        {reading ? <Paragraphs text={reading.text} /> : null}
      </Dialog>
    </>
  );
}

const _lookOf = (logo) => {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const pen = canvas.getContext("2d");
  pen.drawImage(logo, 0, 0, SAMPLE, SAMPLE);
  const { data } = pen.getImageData(0, 0, SAMPLE, SAMPLE);
  let weight = 0;
  let light = 0;
  let squares = 0;
  let colour = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [red, green, blue] = data.subarray(i, i + 3);
    const alpha = data[i + 3] / 255;
    const shine = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    weight += alpha;
    light += alpha * shine;
    squares += alpha * shine * shine;
    colour += alpha * (Math.max(red, green, blue) - Math.min(red, green, blue));
  }
  const brightness = light / weight;
  const isCutOut = weight < SAMPLE * SAMPLE * SEE_THROUGH;
  const isColourless = colour / weight < COLOURLESS;
  if (!isCutOut) return "";
  if (!isColourless && brightness > DARK && brightness < BRIGHT) return "";
  const spread = Math.sqrt(Math.max(0, squares / weight - brightness ** 2));
  return spread > TEXTURED ? "screen-logo-textured" : "screen-logo-plain";
};

export const mount = (_props, { el }) => {
  const check = (image) => {
    if (!image.matches?.(".screen-logo > img") || !image.naturalWidth) return;
    const look = _lookOf(image);
    if (look) image.parentElement.classList.add(look);
  };
  const onLoad = (event) => check(event.target);
  el.addEventListener("load", onLoad, true);
  el.querySelectorAll(".screen-logo > img").forEach(check);
  return () => el.removeEventListener("load", onLoad, true);
};
