export function problem({type = 'about:blank', title, status, detail, fieldErrors}) {
  return Response.json({type, title, status, detail, errors: fieldErrors}, {
    status,
    headers: {'Content-Type': 'application/problem+json'},
  });
}
