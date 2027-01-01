import { Badge, Notice, Result, extension } from "degoog";

const PER_PAGE = 20;
const CROP_LENGTH = 200;
const SNIPPET_LENGTH = 300;
const TEXT_FIELDS = ["description", "summary", "body", "text"];
const LOGO =
  "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons@refs/heads/main/svg/meilisearch.svg";

let _ready = false;

const _config = ({
  url,
  apiKey,
  indexes,
  titleField,
  urlField,
  contentField,
  thumbnailField,
}) => ({
  url: url || "",
  apiKey,
  indexes: String(indexes || "")
    .split(",")
    .map((index) => index.trim())
    .filter(Boolean),
  titleField: titleField || "title",
  urlField: urlField || "url",
  contentField: contentField || "content",
  thumbnailField: thumbnailField || "thumbnail",
});

const _isReady = ({ url, indexes }) => !!url && indexes.length > 0;

const _searchIndex = async (index, body, { url, apiKey }, fetch) => {
  const response = await fetch(`${url}/indexes/${index}/search`, {
    proxy: false,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey && { Authorization: `Bearer ${apiKey}` }),
    },
    body,
  });
  if (!response.ok) throw new Error(`Meilisearch answered ${response.status}`);
  const { hits = [], estimatedTotalHits } = await response.json();
  return { index, hits, total: estimatedTotalHits ?? hits.length };
};

const _snippet = (hit, fields) => {
  const found = [
    ...fields.map((field) => hit._formatted?.[field]),
    ...fields.map((field) => hit[field]),
    hit.metadata_summary,
  ].find(Boolean);
  return String(found || "").slice(0, SNIPPET_LENGTH);
};

const NotConfigured = (_props, { t, apiBase }) => (
  <p>
    {t("messages.notConfiguredBefore")}{" "}
    <a href={`${apiBase.split("/api/plugin/")[0]}/settings`}>
      {t("messages.settingsLink")}
    </a>{" "}
    {t("messages.notConfiguredAfter")}
  </p>
);

const Usage = ({ indexes }, { t }) => (
  <>
    <p>
      {t("messages.usage")} <code>!meili &lt;search term&gt;</code>
    </p>
    <p>
      {t("messages.indexes")}{" "}
      {indexes.map((index, i) => (
        <>
          {i > 0 && ", "}
          <code>{index}</code>
        </>
      ))}
    </p>
  </>
);

const NoResults = ({ term }, { t }) => (
  <Notice>{t("messages.noResults", { term })}</Notice>
);

const Failed = (_props, { t }) => (
  <Notice variant="error">{t("messages.failed")}</Notice>
);

const Hit = ({ hit, index, config }) => {
  const labels = [index.replace(/_content$/, ""), hit.type, hit.source].map(
    (label) => String(label || "").trim(),
  );
  return (
    <Result
      title={String(hit[config.titleField])}
      url={String(hit[config.urlField])}
      snippet={_snippet(hit, [config.contentField, ...TEXT_FIELDS])}
      image={String(hit[config.thumbnailField] || "").trim()}
      favicon={LOGO}
    >
      {labels.filter(Boolean).map((label) => (
        <Badge>{label}</Badge>
      ))}
    </Result>
  );
};

const _search = async (term, config, { t, page, fetch }) => {
  const body = JSON.stringify({
    q: term,
    limit: PER_PAGE,
    offset: (page - 1) * PER_PAGE,
    attributesToCrop: [config.contentField, ...TEXT_FIELDS],
    cropLength: CROP_LENGTH,
  });
  const settled = await Promise.allSettled(
    config.indexes.map((index) => _searchIndex(index, body, config, fetch)),
  );
  const answered = settled
    .filter((each) => each.status === "fulfilled")
    .map((each) => each.value);
  if (!answered.length) return <Failed />;

  const found = answered.flatMap(({ index, hits }) =>
    hits
      .filter((hit) => hit[config.titleField] && hit[config.urlField])
      .map((hit) => ({ hit, index })),
  );
  if (!found.length) return <NoResults term={term} />;

  const count = answered.reduce((sum, { total }) => sum + total, 0);
  const pages = Math.ceil(count / PER_PAGE);
  const where = pages > 1 ? t("messages.page", { page, pages }) : "";
  return {
    title: `${t("messages.results", { term, count })}${where}`,
    html: found.map((each) => <Hit {...each} config={config} />),
    totalPages: pages,
  };
};

export default extension({
  name: "Meilisearch",
  description: "Search across your Meilisearch indexes",
  isClientExposed: false,
  settingsSchema: [
    {
      key: "url",
      label: "Meilisearch URL",
      type: "url",
      required: true,
      placeholder: "http://localhost:7700",
      description: "Base URL of your Meilisearch instance",
    },
    {
      key: "apiKey",
      label: "API Key",
      type: "password",
      secret: true,
      placeholder: "Leave blank if no key is set",
      description: "Optional master or search API key",
    },
    {
      key: "indexes",
      label: "Indexes",
      type: "text",
      required: true,
      placeholder: "my_index,another_index",
      description: "Comma-separated list of indexes to search",
    },
    {
      key: "titleField",
      label: "Title Field",
      type: "text",
      placeholder: "title",
      description: "Document field to use as the result title",
    },
    {
      key: "urlField",
      label: "URL Field",
      type: "text",
      placeholder: "url",
      description: "Document field to use as the result link",
    },
    {
      key: "contentField",
      label: "Content Field",
      type: "text",
      placeholder: "content",
      description: "Document field to use as the result snippet",
    },
    {
      key: "thumbnailField",
      label: "Thumbnail Field",
      type: "text",
      placeholder: "thumbnail",
      description: "Document field for the result thumbnail image (optional)",
    },
  ],
  configure: (settings) => {
    _ready = _isReady(_config(settings));
  },
  command: {
    trigger: "meili",
    aliases: ["ms"],
    isConfigured: () => _ready,
    execute: async (args, ctx) => {
      const config = _config(ctx.settings);
      if (!_isReady(config)) return <NotConfigured />;
      const term = args.trim();
      if (!term) return <Usage indexes={config.indexes} />;
      try {
        return await _search(term, config, ctx);
      } catch {
        return <Failed />;
      }
    },
  },
});
