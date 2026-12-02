'use client';

import { PlanKeeper as Keeper } from '../plan/KeeperMount';

/** The person's own rules for every order sent from outside the ticket, through the door. */
export default function PlanKeeper() {
  return <Keeper />;
}
