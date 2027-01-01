import { bangFinder } from "./finder.client.js";

export default async ({ onSearch, api }) => {
  let find;
  let waiting;

  const open = ({ query, redirect }) => {
    const address = find(query);
    if (address) redirect(address);
  };

  onSearch((search) => {
    if (find) open(search);
    else waiting = search;
  });

  const { bangs } = await api("bangs");
  find = bangFinder(bangs);
  if (waiting) open(waiting);
};
