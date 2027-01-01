export default function () {
  document.addEventListener(
    "error",
    (event) => {
      if (event.target.matches?.(".tm-result img")) event.target.hidden = true;
    },
    true,
  );
}
