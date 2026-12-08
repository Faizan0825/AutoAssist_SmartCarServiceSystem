/** JSON shape shared by the models: both `_id` and `id`, without internal fields. */
export const jsonOptions = (...hidden: string[]) => ({
  virtuals: true,
  transform: (_: any, ret: Record<string, any>) => {
    ret.id = ret._id;
    delete ret.__v;
    for (const field of hidden) delete ret[field];
    return ret;
  },
});
