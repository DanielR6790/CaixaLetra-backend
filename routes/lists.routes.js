import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { limitArrays } from '../middleware/limitArrays.js';
import {
  addItem,
  create,
  get,
  overview,
  remove,
  removeItem,
  reorderItems,
  update,
} from '../controllers/listController.js';

const router = Router();
const uuid = z.string().uuid('ID inválido.');
const listName = z
  .string({ invalid_type_error: 'Nome da lista inválido.' })
  .trim()
  .min(1, 'Informe o nome da lista.')
  .max(120, 'O nome da lista pode ter no máximo 120 caracteres.');

const idParams = z.object({ id: uuid });
const itemParams = z.object({ id: uuid, contentId: uuid });
const createBody = z.object({ name: listName });
const updateBody = z.object({ name: listName });
const addItemBody = z.object({ contentId: uuid });
const reorderBody = z.object({
  contentIds: z.array(uuid).max(500, 'Alterações demais de uma vez.'),
});

router.get('/', overview);
router.post('/', validate({ body: createBody }), create);
router.get('/:id', validate({ params: idParams }), get);
router.patch('/:id', validate({ params: idParams, body: updateBody }), update);
router.delete('/:id', validate({ params: idParams }), remove);
router.post('/:id/items', validate({ params: idParams, body: addItemBody }), addItem);
router.delete('/:id/items/:contentId', validate({ params: itemParams }), removeItem);
router.put(
  '/:id/items/order',
  limitArrays({ contentIds: 500 }),
  validate({ params: idParams, body: reorderBody }),
  reorderItems
);

export default router;
