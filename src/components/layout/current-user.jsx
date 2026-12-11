"use client";

import { createContext, useContext } from "react";

const CurrentUserContext = createContext(null);

/** Makes the signed-in user (id, name, email, role) available to client components. */
export function CurrentUserProvider({ user, children }) {
  return <CurrentUserContext.Provider value={user}>{children}</CurrentUserContext.Provider>;
}

export function useCurrentUser() {
  return useContext(CurrentUserContext);
}
