import { getTeamsList } from '@/lib/db';
import { MaintenanceWorker } from '@/types';

export function validateWorker(body: Record<string, unknown>):
  | Omit<MaintenanceWorker, 'id' | 'teamName'>
  | { error: string } {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const role = typeof body.role === 'string' ? body.role.trim() : '';
  const contact = typeof body.contact === 'string' ? body.contact.trim() : '';
  const availability = body.availability;
  const teamId = typeof body.teamId === 'string' && body.teamId ? body.teamId : undefined;
  const allowedAvailability = ['Available', 'Unavailable', 'On Leave', 'Assigned'];

  if (!name || !role || !contact) {
    return { error: 'Name, role, and contact details are required.' };
  }
  if (typeof availability !== 'string' || !allowedAvailability.includes(availability)) {
    return { error: 'Choose a valid worker availability.' };
  }
  if (teamId && !getTeamsList().some((team) => team.id === teamId)) {
    return { error: 'Choose an existing maintenance team.' };
  }

  return {
    name,
    role,
    contact,
    availability: availability as MaintenanceWorker['availability'],
    teamId,
  };
}
