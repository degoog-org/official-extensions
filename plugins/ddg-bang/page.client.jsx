export default ({ onSearch, routeUrl }) => {
  onSearch(({ query, redirect }) => {
    if (query.startsWith("!!"))
      redirect(routeUrl(`go?q=${encodeURIComponent(query)}`));
  });
};
