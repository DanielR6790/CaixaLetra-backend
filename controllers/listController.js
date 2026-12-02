import { asyncHandler } from '../utils/asyncHandler.js';
import {
  addListItem,
  createList,
  deleteList,
  getList,
  listOverview,
  removeListItem,
  reorderListItems,
  updateList,
} from '../services/listService.js';

export const overview = asyncHandler(async (req, res) => {
  res.json({ lists: await listOverview(req.supabase) });
});

export const get = asyncHandler(async (req, res) => {
  res.json({ list: await getList(req.supabase, req.params.id) });
});

export const create = asyncHandler(async (req, res) => {
  const list = await createList(req.supabase, req.user.id, req.body);
  res.status(201).json({ list });
});

export const update = asyncHandler(async (req, res) => {
  res.json({ list: await updateList(req.supabase, req.params.id, req.body) });
});

export const remove = asyncHandler(async (req, res) => {
  await deleteList(req.supabase, req.params.id);
  res.status(204).end();
});

export const addItem = asyncHandler(async (req, res) => {
  res.status(201).json({
    list: await addListItem(req.supabase, req.user.id, req.params.id, req.body.contentId),
  });
});

export const removeItem = asyncHandler(async (req, res) => {
  await removeListItem(req.supabase, req.params.id, req.params.contentId);
  res.status(204).end();
});

export const reorderItems = asyncHandler(async (req, res) => {
  await reorderListItems(req.supabase, req.params.id, req.body.contentIds);
  res.status(204).end();
});
