import { HUB_ULB } from './config.js';

// Who may do what. ulb is null for things that belong to the whole project.
const inScope = (user, ulb) => (ulb ? user.ulb === ulb : user.ulb === HUB_ULB);

export const canRecord = (user, ulb) =>
  user.role === 'admin' || user.role === 'contractor' || (user.role === 'piu' && inScope(user, ulb));
export const canCheck = (user, ulb) => user.role === 'piu' && inScope(user, ulb);
export const canApprove = (user) => user.role === 'pdmc';
export const canApprovePlace = (user) => user.role === 'pdmc' || user.role === 'admin';
export const canManageLayers = (user) => user.role === 'pdmc' || user.role === 'admin';
export const canAddReport = (user) => user.role === 'pdmc' || canRecord(user, null);
