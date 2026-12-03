export function readFilters(url, allowedTopics) {
  const params = new URL(url).searchParams;
  const topic = params.get('tema');
  return {query: params.get('q') ?? '', topic: allowedTopics.includes(topic) ? topic : ''};
}

export function writeFilters(url, {query, topic}, allowedTopics) {
  const next = new URL(url);
  if (query.trim()) next.searchParams.set('q', query.trim());
  else next.searchParams.delete('q');
  if (allowedTopics.includes(topic)) next.searchParams.set('tema', topic);
  else next.searchParams.delete('tema');
  return next.href;
}
