const LIST_LIMIT = 10;
const COMMAND = "!history";
const DROPDOWNS = {
  "search-input": "ac-dropdown-home",
  "results-search-input": "ac-dropdown-results",
};

const _element = (tag, attributes, ...children) => {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes))
    element.setAttribute(name, value);
  element.append(...children);
  return element;
};

const _icon = (name) =>
  _element("i", { class: `fa-regular fa-${name}`, "aria-hidden": "true" });

export default function ({ routeUrl, t }) {
  let locked = false;

  const readList = async () => {
    const res = await fetch(`${routeUrl("list")}?limit=${LIST_LIMIT}`);
    if (res.status === 401) locked = true;
    return res.ok ? res.json() : [];
  };

  const search = (entry, input, dropdown) => {
    input.value = entry;
    dropdown.style.display = "none";
    dropdown.parentElement.classList.remove("ac-open");
    const form = input.closest("form");
    if (form) form.requestSubmit();
    else document.getElementById("results-search-btn")?.click();
  };

  const remove = (id, input, dropdown) => {
    fetch(`${routeUrl("delete")}?id=${encodeURIComponent(id)}`)
      .then(readList)
      .then((entries) => show(entries, input, dropdown))
      .catch(() => {});
  };

  const row = ({ id, entry }, input, dropdown) => {
    const text = _element(
      "span",
      { class: "ac-item-text" },
      String(entry ?? ""),
    );
    const trash = _element(
      "button",
      {
        type: "button",
        class: "ac-item-delete",
        "data-id": id,
        "aria-label": t("search-history-command.delete"),
      },
      _icon("trash-can"),
    );
    text.addEventListener("mousedown", (event) => {
      event.preventDefault();
      search(entry, input, dropdown);
    });
    trash.addEventListener("mousedown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      remove(id, input, dropdown);
    });
    return _element(
      "div",
      {
        class: "ac-item ac-item--history",
        "data-entry": entry,
        "data-id": id,
        role: "button",
        tabindex: "0",
      },
      _element(
        "span",
        { class: "ac-item-icon ac-item-icon--clock", "aria-hidden": "true" },
        _icon("clock"),
      ),
      text,
      trash,
    );
  };

  const show = (entries, input, dropdown) => {
    dropdown.replaceChildren(
      ...entries.map((each) => row(each, input, dropdown)),
    );
    dropdown.style.display = entries.length ? "block" : "none";
    if (entries.length) dropdown.parentElement.classList.add("ac-open");
  };

  const record = (value) => {
    const entry = (value || "").trim();
    if (
      locked ||
      !entry ||
      entry === COMMAND ||
      entry.startsWith(`${COMMAND} `)
    )
      return;
    fetch(routeUrl("append"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entry }),
      keepalive: true,
    })
      .then((res) => {
        if (res.status === 401) locked = true;
      })
      .catch(() => {});
  };

  document.addEventListener("mousedown", (event) => {
    if (event.button !== 0) return;
    const input = event.target.closest?.(
      "#search-input, #results-search-input",
    );
    const dropdown = input && document.getElementById(DROPDOWNS[input.id]);
    if (!dropdown || locked || input.value.trim() !== "") return;
    readList()
      .then((entries) => {
        if (input.value.trim() === "") show(entries, input, dropdown);
      })
      .catch(() => {});
  });

  document.addEventListener(
    "submit",
    (event) => {
      if (event.target.id === "search-form-home")
        record(document.getElementById("search-input")?.value);
    },
    true,
  );

  document.addEventListener("click", (event) => {
    if (event.target.closest?.("#results-search-btn"))
      record(document.getElementById("results-search-input")?.value);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.id === "results-search-input")
      record(event.target.value);
  });
}
