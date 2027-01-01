export const HAS_DIGIT = /\d/;

export const askFor = async (api, expr) => {
  try {
    const data = await api("eval", { expr });
    return data.ok ? data.result : null;
  } catch {
    return null;
  }
};
