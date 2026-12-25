"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { usePortal } from "./PortalContext";
import type { DeliveryActor } from "@/lib/delivery";
import {
  advanceSupport,
  canReadSupport,
  createSupportCase,
  validateSupportInput,
  type SupportCommand,
  type SupportInput,
  type SupportCase,
} from "@/lib/support";
import { useDelivery } from "./DeliveryContext";
import { ProductInputError } from "@/lib/product-validation";
import { getBrowserSupabase } from "@/lib/supabase/client";
import {
  insertSupportCase,
  readSupportCases,
  updateSupportCase,
} from "@/lib/supabase/support";

type SupportValue = {
  cases: SupportCase[];
  ready: boolean;
  busy: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  create: (input: SupportInput) => Promise<SupportCase | null>;
  advance: (
    id: string,
    revision: number,
    command: SupportCommand,
  ) => Promise<SupportCase | null>;
};
const Context = createContext<SupportValue | null>(null);
const STORAGE_KEY = "fgm-demo-support-cases";
function readDemo(): SupportCase[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  const value = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(value)) throw new Error("Invalid demo support cases.");
  return value;
}

export function SupportProvider({ children }: { children: ReactNode }) {
  const { mode, identity, account, hydrated } = usePortal();
  const { requests: deliveries } = useDelivery();
  const pathname = usePathname();
  const scope = mode + ":" + (identity?.id ?? "guest");
  const owner = useRef(scope);
  const mounted = useRef(false);
  const version = useRef(0);
  const writing = useRef(false);
  const [snapshot, setSnapshot] = useState<{
    scope: string;
    cases: SupportCase[];
    ready: boolean;
    busy: boolean;
    error: string | null;
  }>({ scope: "", cases: [], ready: false, busy: false, error: null });
  const actor: DeliveryActor | null = identity
    ? { id: identity.id, role: account?.role, brandId: account?.brandId }
    : null;

  const refresh = useCallback(async () => {
    const current = ++version.current;
    if (!identity) {
      if (mounted.current)
        setSnapshot({
          scope,
          cases: [],
          ready: true,
          busy: false,
          error: null,
        });
      return;
    }
    try {
      const cases =
        mode === "demo"
          ? readDemo()
          : await readSupportCases(getBrowserSupabase());
      if (
        mounted.current &&
        current === version.current &&
        owner.current === scope
      )
        setSnapshot({ scope, cases, ready: true, busy: false, error: null });
    } catch {
      if (
        mounted.current &&
        current === version.current &&
        owner.current === scope
      )
        setSnapshot({
          scope,
          cases: [],
          ready: true,
          busy: false,
          error:
            "Could not load support cases. Refresh and check the connection before continuing.",
        });
    }
  }, [mode, scope, identity]);

  useEffect(() => {
    mounted.current = true;
    owner.current = scope;
    void refresh();
    const reload = () => void refresh();
    const storage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && mode === "demo") void refresh();
    };
    window.addEventListener("focus", reload);
    window.addEventListener("storage", storage);
    return () => {
      mounted.current = false;
      window.removeEventListener("focus", reload);
      window.removeEventListener("storage", storage);
    };
  }, [refresh, scope, mode]);
  useEffect(() => {
    if (hydrated) void refresh();
  }, [pathname, hydrated, refresh]);

  async function mutate(
    operation: (all: SupportCase[]) => SupportCase | Promise<SupportCase>,
  ) {
    if (!actor || writing.current) return null;
    writing.current = true;
    const currentScope = scope;
    setSnapshot((previous) => ({
      ...previous,
      scope,
      busy: true,
      error: null,
    }));
    try {
      let result: SupportCase;
      if (mode === "demo") {
        const perform = async () => {
          if (owner.current !== currentScope)
            throw new Error("Account changed.");
          const all = readDemo();
          const item = await operation(all);
          if (owner.current !== currentScope)
            throw new Error("Account changed.");
          const next = [item, ...all.filter((entry) => entry.id !== item.id)];
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          return { item, next };
        };
        const stored = navigator.locks
          ? await navigator.locks.request(STORAGE_KEY, perform)
          : await perform();
        result = stored.item;
        if (mounted.current && owner.current === currentScope) {
          ++version.current;
          setSnapshot({
            scope,
            cases: stored.next,
            ready: true,
            busy: false,
            error: null,
          });
        }
      } else {
        result = await operation([]);
        if (mounted.current && owner.current === currentScope) {
          ++version.current;
          setSnapshot((previous) => ({
            scope,
            cases: [
              result,
              ...(previous.scope === scope
                ? previous.cases.filter((entry) => entry.id !== result.id)
                : []),
            ],
            ready: true,
            busy: false,
            error: null,
          }));
        }
      }
      return owner.current === currentScope ? result : null;
    } catch (error) {
      if (mounted.current && owner.current === currentScope)
        setSnapshot((previous) => ({
          ...previous,
          scope,
          busy: false,
          error:
            error instanceof ProductInputError
              ? error.message
              : "This change could not be confirmed. Refresh My support cases before retrying.",
        }));
      return null;
    } finally {
      writing.current = false;
    }
  }

  const cases = useMemo(
    () =>
      snapshot.scope === scope
        ? snapshot.cases
            .filter((request) =>
              canReadSupport(
                request,
                identity
                  ? {
                      id: identity.id,
                      role: account?.role,
                      brandId: account?.brandId,
                    }
                  : null,
              ),
            )
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : [],
    [snapshot, scope, identity, account],
  );
  const value: SupportValue = {
    cases,
    ready: hydrated && snapshot.scope === scope && snapshot.ready,
    busy: snapshot.scope === scope && snapshot.busy,
    error: snapshot.scope === scope ? snapshot.error : null,
    refresh,
    create: (input) =>
      mutate((all) => {
        validateSupportInput(input);
        if (mode === "supabase")
          return insertSupportCase(getBrowserSupabase(), input);
        if (all.some((request) => request.id === input.id))
          throw new ProductInputError(
            "A case may already exist. Check My support cases before trying again.",
          );
        const delivery = deliveries.find((row) => row.id === input.deliveryId);
        if (!delivery)
          throw new ProductInputError(
            "Demo order unavailable. Refresh My requests before starting a case.",
          );
        return createSupportCase(input, actor!, delivery, all);
      }),
    advance: (id, revision, command) =>
      mutate((all) => {
        if (mode === "supabase")
          return updateSupportCase(getBrowserSupabase(), id, revision, command);
        const current = all.find((request) => request.id === id);
        if (!current) throw new ProductInputError("Support case unavailable.");
        return advanceSupport(current, actor!, revision, command);
      }),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useSupport() {
  const context = useContext(Context);
  if (!context) throw new Error("useSupport needs SupportProvider");
  return context;
}
