import { asyncHandler } from '../utils/asyncHandler.js';
import {
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
} from '../services/projectService.js';
import { duplicateProject } from '../services/duplicateService.js';
import { setProjectSharing } from '../services/projectService.js';
import { randomUUID } from 'node:crypto';
import { createAnonClient } from '../config/supabase.js';
import { AppError } from '../utils/AppError.js';

export const list = asyncHandler(async (req, res) => {
  res.json({ projects: await listProjects(req.supabase) });
});

export const get = asyncHandler(async (req, res) => {
  res.json({ project: await getProject(req.supabase, req.params.id) });
});

export const create = asyncHandler(async (req, res) => {
  const project = await createProject(req.supabase, req.user.id, req.body);
  res.status(201).json({ project });
});

export const update = asyncHandler(async (req, res) => {
  res.json({ project: await updateProject(req.supabase, req.params.id, req.body) });
});

export const remove = asyncHandler(async (req, res) => {
  await deleteProject(req.supabase, req.params.id);
  res.status(204).end();
});

export const duplicate = asyncHandler(async (req, res) => {
  const project = await duplicateProject(req.supabase, req.user.id, req.params.id);
  res.status(201).json({ project });
});

export const enableSharing = asyncHandler(async (req, res) => {
  const shareToken = await setProjectSharing(req.supabase, req.params.id, true, randomUUID());
  res.json({ shareToken });
});

export const disableSharing = asyncHandler(async (req, res) => {
  await setProjectSharing(req.supabase, req.params.id, false);
  res.status(204).end();
});

export const getSharedBoard = asyncHandler(async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.token)) {
    throw new AppError('Link inválido ou desativado.', 404, 'NOT_FOUND');
  }
  const { data, error } = await createAnonClient().rpc('get_shared_board', { p_token: req.params.token });
  if (error) throw new AppError('Não foi possível abrir o quadro compartilhado.', 503, 'SHARE_UNAVAILABLE');
  if (!data) throw new AppError('Link inválido ou desativado.', 404, 'NOT_FOUND');
  res.set('Cache-Control', 'no-store');
  res.json(data);
});
