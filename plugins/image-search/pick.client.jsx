import { Button } from "degoog";

export default (_props, { t }) => (
  <Button
    class="image-search-command-pick"
    onClick={() => window.degoog?.pickImage?.()}
  >
    {t("command.pick")}
  </Button>
);
