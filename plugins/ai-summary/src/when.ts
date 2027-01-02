import { adapterRequirements } from "../providers/index.ts";
import { currentSettings } from "./settings.ts";

const _isQuestion = (query) => query.trim().endsWith("?");

const _isReady = ({
  provider,
  openAICompatProvider,
  model,
  baseUrl,
  apiKey,
}) => {
  const needs = adapterRequirements(provider, openAICompatProvider);
  return Boolean(
    model && (baseUrl || !needs.baseUrl) && (apiKey || !needs.apiKey),
  );
};

export const canSummarize = (query) => {
  const { questionMarkOnly, askFirst } = currentSettings();
  return !questionMarkOnly || askFirst || _isQuestion(query);
};

export const waitsForClick = (query) => {
  const { questionMarkOnly, askFirst } = currentSettings();
  return askFirst && !(questionMarkOnly && _isQuestion(query));
};

export const wantsPanel = (query) =>
  _isReady(currentSettings()) && canSummarize(query);
