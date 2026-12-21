/** Parses req[source] with a zod schema and replaces it with the parsed value. */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.safeParse(req[source] || {});
    if (!parsed.success) return next(parsed.error);
    if (source === 'query') req.validQuery = parsed.data;
    else req[source] = parsed.data;
    return next();
  };
}

module.exports = { validate };
