"use client";

import { useEffect, useRef, useState } from "react";
import {
  isInternalNavigationTarget,
  NAVIGATION_START_EVENT,
  navigateWithLoading,
} from "./navigation";

const NAVIGATION_DELAY_MS = 180;

type NavigationStartDetail = { href?: string };

export default function NavigationLoading() {
  const [visible, setVisible] = useState(false);
  const started = useRef(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    function startNavigation(href: string) {
      if (
        started.current ||
        !isInternalNavigationTarget(href, window.location.href)
      ) {
        return;
      }

      started.current = true;
      setVisible(true);
      timer.current = window.setTimeout(() => {
        window.location.assign(href);
      }, NAVIGATION_DELAY_MS);
    }

    function handleNavigationEvent(event: Event) {
      const detail = (event as CustomEvent<NavigationStartDetail>).detail;
      if (detail?.href) startNavigation(detail.href);
    }

    function handleDocumentClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (
        !anchor ||
        anchor.hasAttribute("download") ||
        (anchor.target && anchor.target !== "_self") ||
        anchor.relList.contains("external") ||
        anchor.closest("[data-no-navigation-loader]")
      ) {
        return;
      }

      if (!isInternalNavigationTarget(anchor.href, window.location.href)) return;

      event.preventDefault();
      navigateWithLoading(anchor.href);
    }

    function resetNavigation() {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
        timer.current = null;
      }
      started.current = false;
      setVisible(false);
    }

    document.addEventListener("click", handleDocumentClick);
    window.addEventListener(NAVIGATION_START_EVENT, handleNavigationEvent);
    window.addEventListener("pageshow", resetNavigation);

    return () => {
      document.removeEventListener("click", handleDocumentClick);
      window.removeEventListener(NAVIGATION_START_EVENT, handleNavigationEvent);
      window.removeEventListener("pageshow", resetNavigation);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="navigation-loading" role="status" aria-label="Загрузка">
      <span className="spinner" />
    </div>
  );
}
