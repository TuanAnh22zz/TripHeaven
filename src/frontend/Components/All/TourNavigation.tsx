import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  faAngleDown,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

export function TourNavigation() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const menu = useRef<HTMLLIElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const active =
    /^(\/destination(?:s\/|$)|\/ai-tours(?:\/|$)|\/my-ai-tours(?:\/|$)|\/trip\/)/.test(
      pathname,
    );
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <li
      ref={menu}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="tour-navigation-links"
        onClick={() => setOpen((value) => !value)}
        className={
          "flex items-center gap-1 rounded-md text-base font-bold transition hover:text-secondary focus-visible:outline-main lg:text-[20px] " +
          (active ? "text-main" : "text-slate-950")
        }
      >
        Tour{" "}
        <FontAwesomeIcon
          icon={faAngleDown}
          className={"transition " + (open ? "rotate-180" : "")}
        />
      </button>
      {open && (
        <ul
          id="tour-navigation-links"
          className="absolute right-0 top-full z-50 mt-3 min-w-[190px] space-y-1 rounded-xl border border-slate-200 bg-white p-2 text-sm shadow-lg"
        >
          <li>
            <NavLink
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                "block rounded-lg px-3 py-2.5 font-medium hover:bg-main/10 " +
                (isActive ? "bg-main/15" : "")
              }
              to="/destination"
            >
              Tour có sẵn
            </NavLink>
          </li>
          <li>
            <NavLink
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                "flex items-center gap-2 rounded-lg px-3 py-2.5 font-medium hover:bg-main/10 " +
                (isActive ? "bg-main/15" : "")
              }
              to="/ai-tours"
            >
              <FontAwesomeIcon
                icon={faWandMagicSparkles}
                className="text-main"
              />{" "}
              Tạo tour với AI
            </NavLink>
          </li>
        </ul>
      )}
    </li>
  );
}
