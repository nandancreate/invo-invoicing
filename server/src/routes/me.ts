import { Router } from 'express';
import { ApiError } from '../lib/api-error.js';
import { toPublicUser } from '../lib/user.js';
import { requireAuth } from '../middleware/auth.js';
import { UserModel } from '../models/user.js';
import { updateMeSchema } from '../schemas/me.js';

export const meRouter = Router();

meRouter.use(requireAuth);

meRouter.get('/', async (request, response) => {
  const user = await UserModel.findById(request.userId);
  if (!user) throw new ApiError(401, 'Account not found', 'UNAUTHORIZED');
  response.json({ user: toPublicUser(user) });
});

meRouter.patch('/', async (request, response) => {
  const input = updateMeSchema.parse(request.body);
  const updates: Record<string, unknown> = {};

  if (input.name !== undefined) updates.name = input.name;
  if (input.business) {
    for (const [key, value] of Object.entries(input.business)) {
      if (value !== undefined) updates[`business.${key}`] = value;
    }
  }
  if (input.bank) {
    for (const [key, value] of Object.entries(input.bank)) {
      if (value !== undefined) updates[`bank.${key}`] = value;
    }
  }
  if (input.defaults) {
    for (const [key, value] of Object.entries(input.defaults)) {
      if (value !== undefined) updates[`defaults.${key}`] = value;
    }
  }

  const user =
    Object.keys(updates).length > 0
      ? await UserModel.findOneAndUpdate(
          { _id: request.userId },
          { $set: updates },
          { returnDocument: 'after', runValidators: true },
        )
      : await UserModel.findById(request.userId);

  if (!user) throw new ApiError(401, 'Account not found', 'UNAUTHORIZED');
  response.json({ user: toPublicUser(user) });
});
