export function profileFor(user) {
  const role = user.app_metadata?.app_role;
  return {
    id: user.id,
    email: user.email,
    role: role === 'coach' ? 'fitness_coach' : role || 'client'
  };
}
