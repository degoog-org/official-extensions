import { searchFor, writeAsked } from "./asked.client.js";

const _keepsTab = (event) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.button > 0;

const _pressed = (run) =>
  run &&
  ((event) => {
    if (_keepsTab(event)) return;
    event.preventDefault();
    run();
  });

export const opens = (item, on) => ({
  href: searchFor(item.id),
  onClick: _pressed(on && (() => on.open(item))),
});

export const asks = (asked, on) => ({
  href: searchFor(writeAsked(asked)),
  onClick: _pressed(on && (() => on.ask(asked))),
});

export const KIND_ICONS = {
  plugin: "puzzle-piece",
  theme: "palette",
  engine: "bolt",
  transport: "network-wired",
  autocomplete: "keyboard",
  favicon: "icons",
  shortcut: "arrow-down-a-z",
};

export const typeName = (type, t) => {
  const key = `types.${type}`;
  const name = t(key);
  return name === key ? type : name;
};
