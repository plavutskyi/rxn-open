'use client';

import { createContext, useContext } from 'react';

/**
 * Blocks kept but unseen — the desk's blocks while the Markets page stands in their place. Their live reads pause until
 * they are seen again; a block out on another monitor is seen there and never pauses.
 */
export const Away = createContext(false);

export const useAway = () => useContext(Away);
