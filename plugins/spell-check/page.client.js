export default ({ post }) => {
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.("a[data-spell-original]");
    if (!link) return;
    event.preventDefault();
    post("skip", { q: link.dataset.spellOriginal })
      .catch(console.warn)
      .finally(() => location.assign(link.href));
  });
};
