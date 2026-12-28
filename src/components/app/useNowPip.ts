"use client";

import { useCallback, useEffect, useState } from "react";

interface DocumentPictureInPicture {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
}

const getPip = (): DocumentPictureInPicture | null => {
  if (typeof window === "undefined") return null;
  const api = (window as unknown as { documentPictureInPicture?: DocumentPictureInPicture }).documentPictureInPicture;
  return api ?? null;
};

const MOBILE_QUERY = "(max-width: 639px), (pointer: coarse), (hover: none)";

const syncRoot = (targetDoc: Document) => {
  const src = document.documentElement;
  const dst = targetDoc.documentElement;
  dst.className = src.className;
  dst.style.cssText = src.style.cssText;
  for (const attr of ["data-theme", "data-accent"]) {
    const val = src.getAttribute(attr);
    if (val === null) dst.removeAttribute(attr);
    else dst.setAttribute(attr, val);
  }
};

const copyHeadStyles = (targetDoc: Document) => {
  document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    targetDoc.head.appendChild(node.cloneNode(true));
  });
};

/**
 * Opens a small always-on-top Document Picture-in-Picture window on desktop browsers
 * so students can keep the current period countdown visible while working.
 */
export const useNowPip = () => {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [isMobile, setIsMobile] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const canPopout = getPip() !== null && !isMobile;

  const closePip = useCallback(() => {
    setPipWindow((prev) => {
      if (prev && !prev.closed) prev.close();
      return null;
    });
  }, []);

  const openPip = useCallback(async () => {
    const pip = getPip();
    if (!pip || isMobile || pipWindow) return;
    try {
      const win = await pip.requestWindow({ width: 280, height: 156 });
      win.document.title = "Synchron — Now";
      copyHeadStyles(win.document);
      syncRoot(win.document);

      win.document.body.style.margin = "0";
      win.document.body.style.minHeight = "100vh";
      win.document.body.style.display = "flex";
      win.document.body.style.alignItems = "center";
      win.document.body.style.justifyContent = "center";
      win.document.body.style.padding = "12px";
      win.document.body.style.background = "var(--ground)";
      win.document.body.style.color = "var(--fg)";
      win.document.body.style.overflow = "hidden";
      win.document.body.style.userSelect = "none";

      const observer = new MutationObserver(() => syncRoot(win.document));
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme", "data-accent"],
      });

      win.addEventListener(
        "pagehide",
        () => {
          observer.disconnect();
          setPipWindow(null);
        },
        { once: true },
      );

      setPipWindow(win);
    } catch {
      // User dismissed or browser blocked PiP.
    }
  }, [isMobile, pipWindow]);

  useEffect(() => {
    if (!pipWindow) return;
    const onUnload = () => {
      if (!pipWindow.closed) pipWindow.close();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [pipWindow]);

  return { pipWindow, isPipOpen: Boolean(pipWindow), canPopout, openPip, closePip };
};
