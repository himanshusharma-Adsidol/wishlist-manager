"use client";
import { createContext, useContext } from "react";

export interface ShellCtx {
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  /** Which upload sheet is open: a publisher wishlist or an advertiser offer list. */
  uploadOpen: false | "wishlist" | "offers";
  setUploadOpen: (v: false | "wishlist" | "offers") => void;
}
export const ShellContext = createContext<ShellCtx>({
  drawerOpen: false,
  setDrawerOpen: () => {},
  uploadOpen: false,
  setUploadOpen: () => {},
});
export const useShell = () => useContext(ShellContext);
