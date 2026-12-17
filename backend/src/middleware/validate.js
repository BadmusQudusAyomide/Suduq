export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        message: result.error.issues[0]?.message || 'Invalid request.',
        issues: result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
      });
    }

    req.body = result.data;
    return next();
  };
}

export function validateQuery(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({ message: result.error.issues[0]?.message || 'Invalid query.' });
    }

    req.validatedQuery = result.data;
    return next();
  };
}
