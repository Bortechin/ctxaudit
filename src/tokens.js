export function estimateTokens(text) {
  if (!text) return 0;

  let tokens = 0;

  const chunks = text.match(/[A-Za-z]+|[0-9]+|[^\sA-Za-z0-9]+|\s+/g);
  if (!chunks) return 0;

  for (const chunk of chunks) {
    if (/^\s+$/.test(chunk)) {

      const newlines = (chunk.match(/\n/g) || []).length;
      if (newlines > 0) tokens += Math.ceil(newlines * 0.5);
      continue;
    }
    if (/^[A-Za-z]+$/.test(chunk)) {

      tokens += chunk.length <= 5 ? 1 : Math.ceil(chunk.length / 4.2);
    } else if (/^[0-9]+$/.test(chunk)) {
      tokens += Math.ceil(chunk.length / 3);
    } else {

      tokens += Math.ceil(chunk.length / 2);
    }
  }

  return Math.max(1, Math.round(tokens));
}

export function formatContextShare(tokens, windowSize = 128000) {
  const pct = (tokens / windowSize) * 100;
  return pct < 0.01 && tokens > 0 ? "<0.01%" : `${pct.toFixed(2)}%`;
}
