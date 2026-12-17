import { getPool } from '../db/pool.js';

/** Loads the project by :projectId and ensures the current user owns it. */
export async function loadOwnedProject(req, res, next) {
  const { projectId } = req.params;

  const { rows } = await getPool().query(
    `SELECT * FROM projects WHERE id = $1 AND status != 'deleted'`,
    [projectId]
  );

  const project = rows[0];

  if (!project) {
    return res.status(404).json({ message: 'Project not found.' });
  }

  if (project.owner_id !== req.user.id) {
    return res.status(403).json({ message: 'You do not have access to this project.' });
  }

  req.project = project;
  return next();
}
