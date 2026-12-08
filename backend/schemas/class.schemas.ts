import { z } from 'zod';

// Accepts a string or number id and normalizes it to a non-empty string. Unlike z.coerce.string(),
// this rejects null (which would become "null") and blank strings.
export const classIdSchema = z
    .union([z.string(), z.number()], { error: 'class_id is required' })
    .transform(String)
    .pipe(z.string().trim().min(1, 'class_id is required'));

export const createClassSchema = z.object({
    name: z.string().trim().min(1, 'Class name is required'),
});


export const addUserByEmailSchema = z.object({
    class_id: classIdSchema,
    email: z.string().min(1, 'Email is required'),
    role: z.enum(['supervisor', 'student']).default('student'),
});

export const removeUserSchema = z.object({
    class_id: classIdSchema,
    user_id: z.string().min(1, 'user_id is required'),
});

export const deleteClassSchema = z.object({
    class_id: classIdSchema,
});

export const renameClassSchema = z.object({
    class_id: classIdSchema,
    new_name: z.string().min(1, 'new_name is required'),
});

export type CreateClassDTO = z.infer<typeof createClassSchema>;
export type AddUserByEmailDTO = z.infer<typeof addUserByEmailSchema>;
export type RemoveUserDTO = z.infer<typeof removeUserSchema>;
export type DeleteClassDTO = z.infer<typeof deleteClassSchema>;
export type RenameClassDTO = z.infer<typeof renameClassSchema>;
