// The roles an admin gives a user from the users list (the admin plugin
// stores one as the user's role): a member reads, an admin also edits and
// manages users.
export const userRoles = ['user', 'admin'] as const;

export type UserRole = (typeof userRoles)[number];
