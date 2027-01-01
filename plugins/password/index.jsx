import { randomInt } from "node:crypto";
import { Card, extension } from "degoog";

const CHARACTERS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()-_=+[]{}|;:,.<>?";
const DEFAULT_LENGTH = 16;
const MIN_LENGTH = 8;
const MAX_LENGTH = 128;

const _length = (args) => {
  const asked = parseInt(args, 10) || DEFAULT_LENGTH;
  return Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, asked));
};

const _password = (length) =>
  Array.from({ length }, () => CHARACTERS[randomInt(CHARACTERS.length)]).join(
    "",
  );

export default extension({
  name: "Password",
  description: "Generate a random password.",
  isClientExposed: false,
  command: {
    trigger: "password",
    aliases: ["pw", "pass", "genpass"],
    naturalLanguagePhrases: [
      "generate password",
      "random password",
      "new password",
    ],
    execute: (args, { t }) => {
      const length = _length(args);
      return (
        <Card title={t("label", { length })}>
          <p>
            <code class="secret" dir="ltr">
              {_password(length)}
            </code>
          </p>
          <small>{t("hint")}</small>
        </Card>
      );
    },
  },
});
